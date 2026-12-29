import { sql, type QueryFn } from './db'
import { HttpError } from './http'
import { periodOf } from './tiempo'

export async function crearCargoUnico(
  query: QueryFn,
  input: {
    solicitudId: string
    concepto: 'servicio' | 'cancelacion_tardia' | 'no_realizada'
    importe: string
    fecha: Date
    zonaHoraria: string
  },
): Promise<string | null> {
  const existing = await query<{ id: string }>('select id from cargo where solicitud_id = $1', [input.solicitudId])
  if (existing[0]) return existing[0].id
  const rows = await query<{
    empresa_id: string
    edificio_id: string
    apartamento_id: string | null
    servicio_id: string
    solicitante_usuario_id: string | null
    contacto_nombre: string
    aprobado_por: string | null
    moneda: string
    forma_cobro: string
  }>(
    `select empresa_id, edificio_id, apartamento_id, servicio_id, solicitante_usuario_id, contacto_nombre,
            aprobado_por, moneda, forma_cobro
     from solicitud where id = $1`,
    [input.solicitudId],
  )
  const solicitud = rows[0]
  if (!solicitud) throw new HttpError('No encontrado', 404)
  const fecha = input.fecha.toLocaleDateString('en-CA', { timeZone: input.zonaHoraria })
  const inserted = await query<{ id: string }>(
    `insert into cargo (
       empresa_id, edificio_id, apartamento_id, solicitud_id, servicio_id, solicitante_usuario_id,
       solicitante_nombre, autorizado_por, concepto, importe, moneda, forma_cobro, fecha_realizacion, periodo, estado
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'pendiente')
     on conflict (solicitud_id) do nothing
     returning id`,
    [
      solicitud.empresa_id,
      solicitud.edificio_id,
      solicitud.apartamento_id,
      input.solicitudId,
      solicitud.servicio_id,
      solicitud.solicitante_usuario_id,
      solicitud.contacto_nombre,
      solicitud.aprobado_por,
      input.concepto,
      input.importe,
      solicitud.moneda,
      solicitud.forma_cobro,
      fecha,
      periodOf(input.fecha, input.zonaHoraria),
    ],
  )
  return inserted[0]?.id ?? null
}

export function formaEnGastos(forma: string): boolean {
  return forma !== 'particular'
}

export async function periodoAbierto(edificioId: string, desde: string, query: QueryFn = sql): Promise<string> {
  let periodo = desde
  for (let i = 0; i < 36; i += 1) {
    const closed = await query('select id from cierre_mensual where edificio_id = $1 and periodo = $2', [edificioId, periodo])
    if (closed.length === 0) return periodo
    const [year, month] = periodo.split('-').map(Number)
    const next = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`
    periodo = next
  }
  return periodo
}
