import { sql, type QueryFn } from './db'
import { HttpError } from './http'
import { addDays, formatInZone, hhmmOf, minutesOf, todayInZone, weekdayOf, zonedLocalToUtc } from './tiempo'

export type Condiciones = {
  servicioId: string
  empresaId: string
  edificioId: string
  nombre: string
  duracionMinutos: number
  intervaloMinutos: number
  capacidad: number
  capacidadEdificio: number
  tipoPrecio: 'fijo' | 'presupuesto'
  precio: string | null
  formaCobro: string
  requiereAprobacion: boolean
  moneda: string
  zonaHoraria: string
  anticipacionHoras: number
  horizonteDias: number
  horasReserva: number
  horasPropuesta: number
  horasCancelacion: number
}

type Ocupacion = {
  edificio_id: string
  inicio_en: Date
  fin_en: Date
}

export async function condicionesDe(servicioId: string, edificioId: string, query: QueryFn = sql): Promise<Condiciones> {
  const rows = await query<{
    servicio_id: string
    empresa_id: string
    nombre: string
    duracion_minutos: number
    intervalo_minutos: number | null
    capacidad: number
    tipo_precio: 'fijo' | 'presupuesto'
    precio_base: string | null
    forma_cobro: string
    requiere_aprobacion: boolean
    servicio_activo: boolean
    habilitado: boolean | null
    tipo_precio_ed: 'fijo' | 'presupuesto' | null
    precio_ed: string | null
    forma_cobro_ed: string | null
    requiere_ed: boolean | null
    capacidad_edificio: number | null
    edificio_activo: boolean
    moneda: string
    zona_horaria: string
    anticipacion_minima_horas: number
    horizonte_reserva_dias: number
    horas_reserva_pendiente: number
    horas_reserva_propuesta: number
    horas_cancelacion_sin_cargo: number
  }>(
    `select s.id as servicio_id, s.empresa_id, s.nombre, s.duracion_minutos, s.intervalo_minutos, s.capacidad,
            s.tipo_precio, s.precio_base, s.forma_cobro, s.requiere_aprobacion, s.activo as servicio_activo,
            se.habilitado, se.tipo_precio as tipo_precio_ed, se.precio as precio_ed, se.forma_cobro as forma_cobro_ed,
            se.requiere_aprobacion as requiere_ed, se.capacidad_edificio,
            e.activo as edificio_activo, c.moneda, c.zona_horaria, c.anticipacion_minima_horas, c.horizonte_reserva_dias,
            c.horas_reserva_pendiente, c.horas_reserva_propuesta, c.horas_cancelacion_sin_cargo
     from servicio s
     join edificio e on e.id = $2 and e.empresa_id = s.empresa_id
     join configuracion_empresa c on c.empresa_id = s.empresa_id
     left join servicio_edificio se on se.servicio_id = s.id and se.edificio_id = e.id
     where s.id = $1`,
    [servicioId, edificioId],
  )
  const row = rows[0]
  if (!row || !row.servicio_activo || !row.edificio_activo || row.habilitado === false) {
    throw new HttpError('Ese servicio no está disponible en este edificio', 404)
  }
  const tipoPrecio = row.tipo_precio_ed ?? row.tipo_precio
  return {
    servicioId: row.servicio_id,
    empresaId: row.empresa_id,
    edificioId,
    nombre: row.nombre,
    duracionMinutos: row.duracion_minutos,
    intervaloMinutos: row.intervalo_minutos ?? row.duracion_minutos,
    capacidad: row.capacidad,
    capacidadEdificio: row.capacidad_edificio ?? 1,
    tipoPrecio,
    precio: tipoPrecio === 'presupuesto' ? null : (row.precio_ed ?? row.precio_base),
    formaCobro: row.forma_cobro_ed ?? row.forma_cobro,
    requiereAprobacion: row.requiere_ed ?? row.requiere_aprobacion,
    moneda: row.moneda,
    zonaHoraria: row.zona_horaria,
    anticipacionHoras: row.anticipacion_minima_horas,
    horizonteDias: row.horizonte_reserva_dias,
    horasReserva: row.horas_reserva_pendiente,
    horasPropuesta: row.horas_reserva_propuesta,
    horasCancelacion: row.horas_cancelacion_sin_cargo,
  }
}

export async function turnosDelDia(
  servicioId: string,
  edificioId: string,
  fecha: string,
  query: QueryFn = sql,
  now = new Date(),
): Promise<{ hora: string; inicio: string; fin: string }[]> {
  const cond = await condicionesDe(servicioId, edificioId, query)
  if (await diaBloqueado(cond, fecha, query)) return []
  const hoy = todayInZone(cond.zonaHoraria, now)
  if (fecha < hoy || fecha > addDays(hoy, cond.horizonteDias)) return []
  if (!(await diaDeTrabajo(cond.servicioId, fecha, query))) return []

  const franjas = await franjasDe(cond, fecha, query)
  const ocupacion = await ocupaciones(servicioId, query, now)
  const minimo = new Date(now.getTime() + cond.anticipacionHoras * 60 * 60 * 1000)
  const turnos: { hora: string; inicio: string; fin: string }[] = []

  for (const franja of franjas) {
    const desde = minutesOf(franja.hora_desde)
    const hasta = minutesOf(franja.hora_hasta)
    for (let start = desde; start + cond.duracionMinutos <= hasta; start += cond.intervaloMinutos) {
      const hora = hhmmOf(start)
      const inicio = zonedLocalToUtc(fecha, hora, cond.zonaHoraria)
      const fin = new Date(inicio.getTime() + cond.duracionMinutos * 60 * 1000)
      if (inicio < minimo) continue
      if (!hayLugar(ocupacion, cond, inicio, fin)) continue
      turnos.push({ hora, inicio: inicio.toISOString(), fin: fin.toISOString() })
    }
  }
  return turnos
}

export async function assertVentanaLibre(
  servicioId: string,
  edificioId: string,
  inicio: Date,
  fin: Date,
  query: QueryFn,
  now = new Date(),
): Promise<Condiciones> {
  const cond = await condicionesDe(servicioId, edificioId, query)
  const ocupacion = await ocupaciones(servicioId, query, now)
  if (!hayLugar(ocupacion, cond, inicio, fin)) {
    throw new HttpError('Ese horario se acaba de ocupar. Elegí otro turno.', 409)
  }
  return cond
}

export async function assertTurnoLibre(
  servicioId: string,
  edificioId: string,
  inicio: Date,
  query: QueryFn,
  ignorarSolicitudId?: string,
  now = new Date(),
): Promise<Condiciones> {
  const cond = await condicionesDe(servicioId, edificioId, query)
  const local = formatInZone(inicio, cond.zonaHoraria)
  const turnos = await turnosDelDia(servicioId, edificioId, local.fecha, query, now)
  const match = turnos.find((turno) => turno.hora === local.hora)
  if (match) return cond

  // Si el único conflicto es la propia solicitud, el turno sigue siendo válido para reproponer el mismo horario.
  if (ignorarSolicitudId) {
    const ocupacion = (await ocupaciones(servicioId, query, now, ignorarSolicitudId))
    const fin = new Date(inicio.getTime() + cond.duracionMinutos * 60 * 1000)
    const minimo = new Date(now.getTime() + cond.anticipacionHoras * 60 * 60 * 1000)
    if (inicio >= minimo && hayLugar(ocupacion, cond, inicio, fin) && !(await diaBloqueado(cond, local.fecha, query))) {
      const franjas = await franjasDe(cond, local.fecha, query)
      const startMin = minutesOf(local.hora)
      const cabe = franjas.some((franja) => {
        const desde = minutesOf(franja.hora_desde)
        const hasta = minutesOf(franja.hora_hasta)
        return startMin >= desde && startMin + cond.duracionMinutos <= hasta && (startMin - desde) % cond.intervaloMinutos === 0
      })
      if (cabe) return cond
    }
  }
  throw new HttpError('Ese horario se acaba de ocupar. Elegí otro turno.', 409)
}

export function reservaHasta(inicio: Date, horas: number, now = new Date()): Date {
  const limite = new Date(now.getTime() + horas * 60 * 60 * 1000)
  return limite < inicio ? limite : inicio
}

async function franjasDe(cond: Condiciones, fecha: string, query: QueryFn) {
  const dia = weekdayOf(fecha)
  const propias = await query<{ hora_desde: string; hora_hasta: string }>(
    `select hora_desde::text, hora_hasta::text
     from horario_servicio
     where servicio_id = $1 and edificio_id = $2 and dia_semana = $3 and activo = true
     order by hora_desde`,
    [cond.servicioId, cond.edificioId, dia],
  )
  if (propias.length > 0) return propias
  return query<{ hora_desde: string; hora_hasta: string }>(
    `select hora_desde::text, hora_hasta::text
     from horario_servicio
     where servicio_id = $1 and edificio_id is null and dia_semana = $2 and activo = true
     order by hora_desde`,
    [cond.servicioId, dia],
  )
}

export async function diaDeTrabajo(servicioId: string, fecha: string, query: QueryFn = sql): Promise<boolean> {
  const rows = await query<{ dias_trabajo: number[] }>('select dias_trabajo from servicio where id = $1', [servicioId])
  const dias = rows[0]?.dias_trabajo ?? [0, 1, 2, 3, 4, 5, 6]
  return dias.map(Number).includes(weekdayOf(fecha))
}

export async function ventanaFranja(
  servicioId: string,
  edificioId: string,
  fecha: string,
  franja: string,
  query: QueryFn,
): Promise<{ inicio: Date; fin: Date }> {
  const cond = await condicionesDe(servicioId, edificioId, query)
  if (!(await diaDeTrabajo(servicioId, fecha, query))) throw new HttpError('Ese día el servicio no se presta. Elegí otro día.')
  if (await diaBloqueado(cond, fecha, query)) throw new HttpError('Ese día está bloqueado. Elegí otro día.')
  const hoy = todayInZone(cond.zonaHoraria)
  if (fecha < hoy || fecha > addDays(hoy, cond.horizonteDias)) throw new HttpError('Elegí un día dentro del plazo de reserva.')
  const rangos: Record<string, [string, string]> = {
    manana: ['08:00', '13:00'],
    tarde: ['13:00', '20:00'],
    dia: ['08:00', '22:00'],
  }
  const rango = rangos[franja] ?? rangos.dia
  return {
    inicio: zonedLocalToUtc(fecha, rango[0], cond.zonaHoraria),
    fin: zonedLocalToUtc(fecha, rango[1], cond.zonaHoraria),
  }
}

async function diaBloqueado(cond: Condiciones, fecha: string, query: QueryFn): Promise<boolean> {
  const rows = await query(
    `select id from bloqueo
     where empresa_id = $1
       and fecha_desde <= $2::date and fecha_hasta >= $2::date
       and (servicio_id is null or servicio_id = $3)
       and (edificio_id is null or edificio_id = $4)
     limit 1`,
    [cond.empresaId, fecha, cond.servicioId, cond.edificioId],
  )
  return rows.length > 0
}

async function ocupaciones(servicioId: string, query: QueryFn, now: Date, ignorar?: string): Promise<Ocupacion[]> {
  const solicitudes = await query<{
    id: string
    edificio_id: string
    inicio_en: Date
    fin_en: Date
    estado: string
    reserva_vence_en: Date | null
  }>(
    `select id, edificio_id, inicio_en, fin_en, estado, reserva_vence_en
     from solicitud
     where servicio_id = $1
       and estado in ('pendiente_presupuesto', 'pendiente_aprobacion', 'pendiente_confirmacion', 'cambio_propuesto', 'confirmada', 'en_ejecucion')
       and ($2::uuid is null or id <> $2)`,
    [servicioId, ignorar ?? null],
  )
  const propuestas = await query<{
    solicitud_id: string
    edificio_id: string
    inicio_propuesto_en: Date
    fin_propuesto_en: Date
    vence_en: Date
  }>(
    `select p.solicitud_id, s.edificio_id, p.inicio_propuesto_en, p.fin_propuesto_en, p.vence_en
     from propuesta_cambio p
     join solicitud s on s.id = p.solicitud_id
     where s.servicio_id = $1 and p.estado = 'pendiente' and s.estado = 'cambio_propuesto'
       and ($2::uuid is null or s.id <> $2)`,
    [servicioId, ignorar ?? null],
  )

  const ocupacion: Ocupacion[] = []
  for (const row of solicitudes) {
    if (row.estado === 'confirmada' || row.estado === 'en_ejecucion' || row.estado === 'cambio_propuesto') {
      if (row.estado === 'cambio_propuesto') {
        const propuesta = propuestas.find((item) => item.solicitud_id === row.id)
        if (!propuesta || new Date(propuesta.vence_en) <= now) continue
      }
      ocupacion.push({ edificio_id: row.edificio_id, inicio_en: new Date(row.inicio_en), fin_en: new Date(row.fin_en) })
      continue
    }
    const vence = row.reserva_vence_en ? new Date(row.reserva_vence_en) : null
    if (vence && vence <= now) continue
    if (new Date(row.inicio_en) <= now) continue
    ocupacion.push({ edificio_id: row.edificio_id, inicio_en: new Date(row.inicio_en), fin_en: new Date(row.fin_en) })
  }
  for (const propuesta of propuestas) {
    if (new Date(propuesta.vence_en) <= now) continue
    ocupacion.push({
      edificio_id: propuesta.edificio_id,
      inicio_en: new Date(propuesta.inicio_propuesto_en),
      fin_en: new Date(propuesta.fin_propuesto_en),
    })
  }
  return ocupacion
}

function hayLugar(ocupacion: Ocupacion[], cond: Condiciones, inicio: Date, fin: Date): boolean {
  const empresa = ocupacion.filter((item) => item.inicio_en < fin && inicio < item.fin_en).length
  const edificio = ocupacion.filter(
    (item) => item.edificio_id === cond.edificioId && item.inicio_en < fin && inicio < item.fin_en,
  ).length
  return empresa < cond.capacidad && edificio < cond.capacidadEdificio
}
