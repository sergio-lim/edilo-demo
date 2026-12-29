import { sql, type QueryFn } from './db'
import { enviarCorreo } from './correo'

const UNICOS = new Set(['solicitud_proxima', 'solicitud_sin_responder', 'solicitud_vencida'])

export async function avisar(
  input: {
    empresaId?: string | null
    usuarioId: string | null | undefined
    solicitudId?: string | null
    cargoId?: string | null
    evento: string
    titulo: string
    mensaje: string
    correo?: boolean
  },
  query: QueryFn = sql,
): Promise<void> {
  if (!input.usuarioId) return
  if (UNICOS.has(input.evento) && input.solicitudId) {
    const existing = await query(
      `select id from notificacion where usuario_id = $1 and solicitud_id = $2 and evento = $3`,
      [input.usuarioId, input.solicitudId, input.evento],
    )
    if (existing.length > 0) return
  }
  const inserted = await query<{ id: string }>(
    `insert into notificacion (empresa_id, usuario_id, solicitud_id, cargo_id, evento, titulo, mensaje, correo_estado)
     values ($1, $2, $3, $4, $5, $6, $7, 'pendiente')
     returning id`,
    [
      input.empresaId ?? null,
      input.usuarioId,
      input.solicitudId ?? null,
      input.cargoId ?? null,
      input.evento,
      input.titulo,
      input.mensaje,
    ],
  )
  const row = inserted[0]
  if (!row) return
  if (input.correo === false) {
    await query(`update notificacion set correo_estado = 'omitido' where id = $1`, [row.id])
    return
  }
  const users = await query<{ email: string }>('select email from usuario where id = $1', [input.usuarioId])
  const email = users[0]?.email
  if (!email) return
  const result = await enviarCorreo(email, input.titulo, input.mensaje)
  await query(`update notificacion set correo_estado = $1, correo_error = $2 where id = $3`, [
    result.omitido ? 'omitido' : result.ok ? 'enviado' : 'error',
    result.error ?? null,
    row.id,
  ])
}

export async function avisarRol(
  empresaId: string,
  rol: 'admin_empresa' | 'admin_edificio',
  edificioId: string | null,
  payload: Omit<Parameters<typeof avisar>[0], 'usuarioId' | 'empresaId'>,
  query: QueryFn = sql,
): Promise<void> {
  if (rol === 'admin_empresa') {
    const users = await query<{ id: string }>(
      `select id from usuario where empresa_id = $1 and rol = 'admin_empresa' and activo = true`,
      [empresaId],
    )
    for (const user of users) await avisar({ ...payload, empresaId, usuarioId: user.id }, query)
    return
  }
  if (!edificioId) return
  const users = await query<{ id: string }>(
    `select u.id
     from admin_edificio_asignacion a
     join usuario u on u.id = a.usuario_id
     where a.edificio_id = $1 and a.activo = true and u.activo = true`,
    [edificioId],
  )
  for (const user of users) await avisar({ ...payload, empresaId, usuarioId: user.id }, query)
}
