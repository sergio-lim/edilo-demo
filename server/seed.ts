import { sql } from './db'
import { hashPassword } from './password'
import { addDays, todayInZone, zonedLocalToUtc } from './tiempo'

const ZONE = 'America/Montevideo'

export async function seedIfNeeded(): Promise<void> {
  const existing = await sql<{ id: string }>('select id from empresa where es_demo = true limit 1')
  if (existing.length > 0) return
  await seedDemo()
}

export async function resetDemo(): Promise<void> {
  await sql(`delete from exportacion where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from ajuste where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`update cargo set cierre_id = null where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from cargo where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from cierre_mensual where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from asignacion where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from propuesta_cambio where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from presupuesto where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from historial_solicitud where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from notificacion where empresa_id in (select id from empresa where es_demo = true) or usuario_id in (select id from usuario where es_demo = true)`)
  await sql(`delete from solicitud where es_demo = true`)
  await sql(`delete from trabajador_servicio where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from trabajador where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from bloqueo where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from horario_servicio where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from servicio_edificio where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from servicio where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from invitacion_edificio where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from membresia_residente where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from admin_edificio_asignacion where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from apartamento where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from edificio where es_demo = true`)
  await sql(`delete from sesion where usuario_id in (select id from usuario where es_demo = true)`)
  await sql(`delete from token_recuperacion where usuario_id in (select id from usuario where es_demo = true)`)
  await sql(`delete from auditoria where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from usuario where es_demo = true`)
  await sql(`delete from marca_empresa where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from configuracion_empresa where empresa_id in (select id from empresa where es_demo = true)`)
  await sql(`delete from empresa where es_demo = true`)
  await seedDemo()
}

async function seedDemo(): Promise<void> {
  const password = await hashPassword(`demo-${Date.now()}`)
  const plans = await sql<{ id: string; codigo: string }>('select id, codigo from plan')
  const premium = plans.find((plan) => plan.codigo === 'premium')!.id
  const estandar = plans.find((plan) => plan.codigo === 'estandar')!.id
  const hoy = todayInZone(ZONE)

  const este = await insertEmpresa('Limpieza del Este', 'empresa.demo@edilo.test', '099 000 101', premium, 'activa')
  const sur = await insertEmpresa('Limpieza del Sur', 'empresa.sur@edilo.test', '099 000 202', estandar, 'activa')
  await sql(
    `update marca_empresa set nombre_comercial = 'Limpieza del Este', color_primario = '#0B1F3A', bienvenida_titulo = 'Pedí tu limpieza'
     where empresa_id = $1`,
    [este],
  )

  const pocitos = await insertEdificio(este, 'Rambla Pocitos', 'Rambla Rep. del Perú 1245')
  const rodo = await insertEdificio(este, 'Torre Parque Rodó', 'Bv. Artigas 412')
  const edificioSur = await insertEdificio(sur, 'Edificio del Sur', 'Av. Rivera 900')
  await sql(`update edificio set modalidad = 'solicitud', quien_pide = 'residentes' where id = $1`, [rodo])
  await sql(`update edificio set modalidad = 'calendario', quien_pide = 'administracion' where id = $1`, [edificioSur])
  await sql(`update servicio set dias_trabajo = '{1,2,3,4,5,6}' where empresa_id = $1 and nombre = 'Jardinería'`, [este])

  const apt = {
    p502: await insertApto(este, pocitos, '502'),
    p210: await insertApto(este, pocitos, '210'),
    p101: await insertApto(este, pocitos, '101'),
    r304: await insertApto(este, rodo, '304'),
    r301: await insertApto(este, rodo, '301'),
    r801: await insertApto(este, rodo, '801'),
    s1102: await insertApto(sur, edificioSur, '1102'),
    s401: await insertApto(sur, edificioSur, '401'),
  }

  const users = {
    super: await insertUser('dueno.demo@edilo.test', 'Dueño Demo', 'superadmin', null, password),
    este: await insertUser('empresa.demo@edilo.test', 'Admin Este', 'admin_empresa', este, password),
    sur: await insertUser('empresa.sur@edilo.test', 'Admin Sur', 'admin_empresa', sur, password),
    admin: await insertUser('admin.pocitos@edilo.test', 'Admin Pocitos', 'admin_edificio', este, password),
    martin: await insertUser('vecino.pocitos@edilo.test', 'Martín Demo', 'residente', null, password),
    lucia: await insertUser('vecino.pendiente@edilo.test', 'Lucía Pendiente', 'residente', null, password),
    valentina: await insertUser('vecino.rodo@edilo.test', 'Valentina Demo', 'residente', null, password),
    jorge: await insertUser('vecino.jorge@edilo.test', 'Jorge Demo', 'residente', null, password),
  }

  await sql(`insert into admin_edificio_asignacion (usuario_id, empresa_id, edificio_id) values ($1,$2,$3)`, [
    users.admin,
    este,
    pocitos,
  ])
  await membresia(users.martin, este, pocitos, apt.p502, 'aprobada')
  await membresia(users.lucia, este, pocitos, apt.p210, 'pendiente')
  await membresia(users.valentina, este, rodo, apt.r304, 'aprobada')
  await membresia(users.jorge, este, rodo, apt.r801, 'aprobada')
  await membresia(users.martin, este, rodo, apt.r301, 'aprobada')

  const barbacoaEste = await insertServicio(este, 'Limpieza de barbacoa', 120, '1800', false)
  const salonEste = await insertServicio(este, 'Limpieza de salón', 120, '2500', false)
  const jardin = await insertServicio(este, 'Jardinería', 90, '3200', false)
  const pileta = await insertServicio(sur, 'Mantenimiento de piscina', 90, '2800', false)
  const reparacion = await insertServicio(sur, 'Reparación de bomba de agua', 60, null, false, 'presupuesto')
  const barbacoaSur = await insertServicio(sur, 'Limpieza de barbacoa', 120, '1600', false)

  await condicion(este, barbacoaEste, pocitos, '1800', true)
  await condicion(este, barbacoaEste, rodo, '1500', false)
  await condicion(este, salonEste, pocitos, '2500', false)
  await condicion(este, salonEste, rodo, '2200', false)
  await condicion(sur, barbacoaSur, edificioSur, '1600', false)
  await condicion(sur, reparacion, edificioSur, null, false, 'presupuesto')
  await condicion(sur, pileta, edificioSur, '2800', false)
  await condicion(este, jardin, pocitos, '3200', false)

  for (const servicioId of [barbacoaEste, salonEste, jardin, pileta, reparacion, barbacoaSur]) {
    const empresaId = [pileta, reparacion, barbacoaSur].includes(servicioId) ? sur : este
    for (let dia = 0; dia <= 6; dia += 1) {
      await sql(
        `insert into horario_servicio (empresa_id, servicio_id, dia_semana, hora_desde, hora_hasta)
         values ($1,$2,$3,'08:00','22:00')`,
        [empresaId, servicioId, dia],
      )
    }
  }

  const maria = await insertTrabajador(este, 'María Gómez', '099 000 121', true)
  const carlos = await insertTrabajador(este, 'Carlos Méndez', '099 000 122', true)
  const inactivo = await insertTrabajador(este, 'Pedro Silva', '099 000 123', false)
  const luciaSur = await insertTrabajador(sur, 'Lucía Pereira', '099 000 221', true)
  for (const servicioId of [barbacoaEste, salonEste, jardin]) {
    await sql(`insert into trabajador_servicio (trabajador_id, servicio_id, empresa_id) values ($1,$2,$3), ($4,$2,$3)`, [
      maria,
      servicioId,
      este,
      carlos,
    ])
  }
  await sql(`insert into trabajador_servicio (trabajador_id, servicio_id, empresa_id) values ($1,$2,$3)`, [inactivo, barbacoaEste, este])
  await sql(`insert into trabajador_servicio (trabajador_id, servicio_id, empresa_id) values ($1,$2,$3), ($1,$4,$3)`, [
    luciaSur,
    barbacoaSur,
    sur,
    reparacion,
  ])

  const manana = addDays(hoy, 2)
  const pasado = addDays(hoy, 3)
  const ayer = addDays(hoy, -2)

  await crearPedido({
    empresaId: este,
    edificioId: pocitos,
    servicioId: barbacoaEste,
    apartamentoId: apt.p502,
    usuarioId: users.martin,
    adminId: users.este,
    nombre: 'Martín Demo',
    fecha: manana,
    hora: '20:00',
    estado: 'pendiente_aprobacion',
    precio: '1800',
    aprobacion: true,
  })
  const confirmada = await crearPedido({
    empresaId: este,
    edificioId: rodo,
    servicioId: barbacoaEste,
    apartamentoId: apt.r304,
    usuarioId: users.valentina,
    adminId: users.este,
    nombre: 'Valentina Demo',
    fecha: pasado,
    hora: '12:00',
    estado: 'confirmada',
    precio: '1500',
  })
  await sql(
    `insert into asignacion (empresa_id, solicitud_id, trabajador_id, asignado_por) values ($1,$2,$3,$4)`,
    [este, confirmada, maria, users.este],
  )
  await crearPedido({
    empresaId: este,
    edificioId: rodo,
    servicioId: salonEste,
    apartamentoId: apt.r801,
    usuarioId: users.jorge,
    adminId: users.este,
    nombre: 'Jorge Demo',
    fecha: addDays(hoy, 4),
    hora: '18:00',
    estado: 'pendiente_confirmacion',
    precio: '2200',
  })
  const propuesta = await crearPedido({
    empresaId: este,
    edificioId: rodo,
    servicioId: salonEste,
    apartamentoId: apt.r304,
    usuarioId: users.valentina,
    adminId: users.este,
    nombre: 'Valentina Demo',
    fecha: addDays(hoy, 5),
    hora: '20:00',
    estado: 'cambio_propuesto',
    precio: '2200',
  })
  const propuesto = zonedLocalToUtc(addDays(hoy, 6), '10:00', ZONE)
  await sql(
    `insert into propuesta_cambio (empresa_id, solicitud_id, inicio_propuesto_en, fin_propuesto_en, mensaje, estado, vence_en, propuesta_por)
     values ($1,$2,$3,$4,'Ese día el equipo está completo','pendiente', now() + interval '20 hours', $5)`,
    [este, propuesta, propuesto.toISOString(), new Date(propuesto.getTime() + 2 * 3600_000).toISOString(), users.este],
  )
  await sql(`update solicitud set estado_antes_propuesta = 'pendiente_confirmacion' where id = $1`, [propuesta])

  const presupuesto = await crearPedido({
    empresaId: sur,
    edificioId: edificioSur,
    servicioId: reparacion,
    apartamentoId: apt.s1102,
    usuarioId: null,
    adminId: users.sur,
    nombre: 'Administración del Sur',
    fecha: addDays(hoy, 3),
    hora: '09:00',
    estado: 'pendiente_presupuesto',
    precio: null,
    tipo: 'presupuesto',
    origen: 'administracion',
  })
  await sql(
    `insert into presupuesto (empresa_id, solicitud_id, importe, detalle, estado, enviado_por)
     values ($1,$2,6400,'Cambio de sello mecánico y mano de obra','enviado',$3)`,
    [sur, presupuesto, users.sur],
  )

  await crearPedido({
    empresaId: este,
    edificioId: pocitos,
    servicioId: jardin,
    apartamentoId: apt.p101,
    usuarioId: users.martin,
    adminId: users.este,
    nombre: 'Martín Demo',
    fecha: addDays(hoy, 1),
    hora: '10:00',
    estado: 'en_ejecucion',
    precio: '3200',
  })
  const finalizada = await crearPedido({
    empresaId: este,
    edificioId: rodo,
    servicioId: barbacoaEste,
    apartamentoId: apt.r304,
    usuarioId: users.valentina,
    adminId: users.este,
    nombre: 'Valentina Demo',
    fecha: ayer,
    hora: '12:00',
    estado: 'finalizada',
    precio: '1500',
  })
  await sql(`update solicitud set realizado_en = inicio_en + interval '90 minutes', hora_definida = false, franja = 'manana' where id = $1`, [finalizada])
  await sql(`insert into asignacion (empresa_id, solicitud_id, trabajador_id, asignado_por) values ($1,$2,$3,$4)`, [este, finalizada, maria, users.este])
  await sql(
    `insert into notificacion (empresa_id, usuario_id, solicitud_id, evento, titulo, mensaje, correo_estado)
     values ($1,$2,$3,'solicitud_enviada','Solicitud nueva','Hay una solicitud nueva de Valentina Demo.','omitido'),
            ($1,$4,$3,'solicitud_enviada','Solicitud para aprobar','Hay una solicitud que espera aprobación.','omitido')`,
    [este, users.este, finalizada, users.admin],
  )
  await crearPedido({
    empresaId: este,
    edificioId: pocitos,
    servicioId: barbacoaEste,
    apartamentoId: apt.p502,
    usuarioId: users.martin,
    adminId: users.este,
    nombre: 'Martín Demo',
    fecha: addDays(hoy, 7),
    hora: '16:00',
    estado: 'rechazada',
    precio: '1800',
    motivo: 'Sin disponibilidad de acceso',
  })
  const cancelada = await crearPedido({
    empresaId: este,
    edificioId: rodo,
    servicioId: barbacoaEste,
    apartamentoId: apt.r801,
    usuarioId: users.jorge,
    adminId: users.este,
    nombre: 'Jorge Demo',
    fecha: ayer,
    hora: '18:00',
    estado: 'cancelada',
    precio: '1500',
    motivo: 'Canceló el mismo día',
    tardia: true,
  })
  await crearPedido({
    empresaId: sur,
    edificioId: edificioSur,
    servicioId: barbacoaSur,
    apartamentoId: apt.s401,
    usuarioId: null,
    adminId: users.sur,
    nombre: 'Vecino por teléfono',
    fecha: addDays(hoy, -5),
    hora: '10:00',
    estado: 'vencida',
    precio: '1600',
    origen: 'telefono',
  })
  await crearPedido({
    empresaId: sur,
    edificioId: edificioSur,
    servicioId: pileta,
    apartamentoId: apt.s1102,
    usuarioId: null,
    adminId: users.sur,
    nombre: 'Administración del Sur',
    fecha: addDays(hoy, -3),
    hora: '08:00',
    estado: 'no_realizada',
    precio: '2800',
    motivo: 'falta_acceso',
    origen: 'administracion',
  })
  await crearPedido({
    empresaId: sur,
    edificioId: edificioSur,
    servicioId: barbacoaSur,
    apartamentoId: apt.s401,
    usuarioId: null,
    adminId: users.sur,
    nombre: 'Ana Teléfono',
    fecha: addDays(hoy, 2),
    hora: '14:00',
    estado: 'confirmada',
    precio: '1600',
    origen: 'telefono',
  })

  const periodo = hoy.slice(0, 7)
  const cargoFinal = await insertCargo(este, rodo, apt.r304, finalizada, barbacoaEste, users.valentina, 'Valentina Demo', '1500', periodo, 'aprobado')
  await insertCargo(este, rodo, apt.r801, cancelada, barbacoaEste, users.jorge, 'Jorge Demo', '1500', periodo, 'pendiente', 'cancelacion_tardia')

  const mesAnterior = previousMonth(periodo)
  const viejo = await crearPedido({
    empresaId: este,
    edificioId: pocitos,
    servicioId: salonEste,
    apartamentoId: apt.p502,
    usuarioId: users.martin,
    adminId: users.este,
    nombre: 'Martín Demo',
    fecha: `${mesAnterior}-10`,
    hora: '10:00',
    estado: 'finalizada',
    precio: '2500',
  })
  const cargoViejo = await insertCargo(este, pocitos, apt.p502, viejo, salonEste, users.martin, 'Martín Demo', '2500', mesAnterior, 'pagado')
  const cierre = await sql<{ id: string }>(
    `insert into cierre_mensual (empresa_id, edificio_id, periodo, cerrado_por, total_cargos, cantidad_cargos)
     values ($1,$2,$3,$4,2500,1) returning id`,
    [este, pocitos, mesAnterior, users.este],
  )
  await sql('update cargo set cierre_id = $1, estado = $2 where id = $3', [cierre[0].id, 'pagado', cargoViejo])
  await sql(
    `insert into ajuste (empresa_id, edificio_id, apartamento_id, cargo_id, cierre_id, periodo_aplicacion, importe, motivo, estado, creado_por)
     values ($1,$2,$3,$4,$5,$6,-200,'Diferencia de tarifa','aprobado',$7)`,
    [este, pocitos, apt.p502, cargoViejo, cierre[0].id, periodo, users.este],
  )
  void cargoFinal
  void users.super
}

async function insertEmpresa(nombre: string, email: string, telefono: string, planId: string, estado: string) {
  const rows = await sql<{ id: string }>(
    `insert into empresa (nombre, email, telefono, plan_id, estado, es_demo) values ($1,$2,$3,$4,$5,true) returning id`,
    [nombre, email, telefono, planId, estado],
  )
  await sql('insert into configuracion_empresa (empresa_id) values ($1)', [rows[0].id])
  await sql('insert into marca_empresa (empresa_id) values ($1)', [rows[0].id])
  return rows[0].id
}

async function insertEdificio(empresaId: string, nombre: string, direccion: string) {
  const rows = await sql<{ id: string }>(
    `insert into edificio (empresa_id, nombre, direccion, es_demo) values ($1,$2,$3,true) returning id`,
    [empresaId, nombre, direccion],
  )
  await sql(
    `insert into invitacion_edificio (empresa_id, edificio_id, codigo, token) values ($1,$2,$3,$4)`,
    [empresaId, rows[0].id, `EDI-${nombre.slice(0, 3).toUpperCase()}${rows[0].id.slice(0, 2).toUpperCase()}`, rows[0].id.replace(/-/g, '')],
  )
  return rows[0].id
}

async function insertApto(empresaId: string, edificioId: string, numero: string) {
  const rows = await sql<{ id: string }>(
    `insert into apartamento (empresa_id, edificio_id, numero) values ($1,$2,$3) returning id`,
    [empresaId, edificioId, numero],
  )
  return rows[0].id
}

async function insertUser(email: string, nombre: string, rol: string, empresaId: string | null, password: string) {
  const rows = await sql<{ id: string }>(
    `insert into usuario (email, password_hash, nombre, telefono, rol, empresa_id, es_demo)
     values ($1,$2,$3,'099 000 000',$4,$5,true) returning id`,
    [email, password, nombre, rol, empresaId],
  )
  return rows[0].id
}

async function membresia(usuarioId: string, empresaId: string, edificioId: string, apartamentoId: string, estado: string) {
  await sql(
    `insert into membresia_residente (usuario_id, empresa_id, edificio_id, apartamento_id, estado)
     values ($1,$2,$3,$4,$5)`,
    [usuarioId, empresaId, edificioId, apartamentoId, estado],
  )
}

async function insertServicio(
  empresaId: string,
  nombre: string,
  duracion: number,
  precio: string | null,
  aprobacion: boolean,
  tipo = 'fijo',
) {
  const rows = await sql<{ id: string }>(
    `insert into servicio (empresa_id, nombre, duracion_minutos, capacidad, tipo_precio, precio_base, forma_cobro, requiere_aprobacion)
     values ($1,$2,$3,2,$4,$5,'apartamento',$6) returning id`,
    [empresaId, nombre, duracion, tipo, precio, aprobacion],
  )
  return rows[0].id
}

async function condicion(
  empresaId: string,
  servicioId: string,
  edificioId: string,
  precio: string | null,
  aprobacion: boolean,
  tipo: string | null = null,
) {
  await sql(
    `insert into servicio_edificio (empresa_id, servicio_id, edificio_id, precio, requiere_aprobacion, tipo_precio, capacidad_edificio)
     values ($1,$2,$3,$4,$5,$6,1)`,
    [empresaId, servicioId, edificioId, precio, aprobacion, tipo],
  )
}

async function insertTrabajador(empresaId: string, nombre: string, telefono: string, activo: boolean) {
  const rows = await sql<{ id: string }>(
    `insert into trabajador (empresa_id, nombre, telefono, activo) values ($1,$2,$3,$4) returning id`,
    [empresaId, nombre, telefono, activo],
  )
  return rows[0].id
}

async function crearPedido(input: {
  empresaId: string
  edificioId: string
  servicioId: string
  apartamentoId: string
  usuarioId: string | null
  adminId: string
  nombre: string
  fecha: string
  hora: string
  estado: string
  precio: string | null
  aprobacion?: boolean
  tipo?: string
  origen?: string
  motivo?: string
  tardia?: boolean
}) {
  const inicio = zonedLocalToUtc(input.fecha, input.hora, ZONE)
  const fin = new Date(inicio.getTime() + 2 * 3600_000)
  const numero = await sql<{ numero: number }>(
    'select coalesce(max(numero),0)+1 as numero from solicitud where empresa_id = $1',
    [input.empresaId],
  )
  const rows = await sql<{ id: string }>(
    `insert into solicitud (
       numero, empresa_id, edificio_id, servicio_id, apartamento_id, solicitante_usuario_id,
       contacto_nombre, contacto_telefono, origen, creado_por_usuario_id, inicio_en, fin_en, estado,
       tipo_precio, precio, moneda, forma_cobro, requiere_aprobacion, reserva_vence_en, motivo_rechazo,
       motivo_cancelacion, cancelacion_tardia, motivo_no_realizada, es_demo
     ) values ($1,$2,$3,$4,$5,$6,$7,'099 000 000',$8,$9,$10,$11,$12,$13,$14,'UYU','apartamento',$15,$16,$17,$18,$19,$20,true)
     returning id`,
    [
      numero[0].numero,
      input.empresaId,
      input.edificioId,
      input.servicioId,
      input.apartamentoId,
      input.usuarioId,
      input.nombre,
      input.origen ?? 'app',
      input.adminId,
      inicio.toISOString(),
      fin.toISOString(),
      input.estado,
      input.tipo ?? 'fijo',
      input.precio,
      input.aprobacion ?? false,
      ['pendiente_aprobacion', 'pendiente_confirmacion', 'pendiente_presupuesto', 'cambio_propuesto'].includes(input.estado)
        ? new Date(Date.now() + 20 * 3600_000).toISOString()
        : null,
      input.estado === 'rechazada' ? input.motivo ?? 'Rechazada' : null,
      input.estado === 'cancelada' ? input.motivo ?? 'Cancelada' : null,
      input.tardia ?? false,
      input.estado === 'no_realizada' ? input.motivo ?? 'otro' : null,
    ],
  )
  await sql(
    `insert into historial_solicitud (empresa_id, solicitud_id, tipo, estado_nuevo, accion, usuario_id, detalle)
     values ($1,$2,'estado',$3,'crear',$4,'Dato de demostración')`,
    [input.empresaId, rows[0].id, input.estado, input.adminId],
  )
  return rows[0].id
}

async function insertCargo(
  empresaId: string,
  edificioId: string,
  apartamentoId: string,
  solicitudId: string,
  servicioId: string,
  usuarioId: string | null,
  nombre: string,
  importe: string,
  periodo: string,
  estado: string,
  concepto = 'servicio',
) {
  const rows = await sql<{ id: string }>(
    `insert into cargo (empresa_id, edificio_id, apartamento_id, solicitud_id, servicio_id, solicitante_usuario_id,
       solicitante_nombre, concepto, importe, moneda, forma_cobro, fecha_realizacion, periodo, estado)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'UYU','apartamento',$10,$11,$12) returning id`,
    [empresaId, edificioId, apartamentoId, solicitudId, servicioId, usuarioId, nombre, concepto, importe, `${periodo}-10`, periodo, estado],
  )
  return rows[0].id
}

function previousMonth(periodo: string): string {
  const [year, month] = periodo.split('-').map(Number)
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`
}
