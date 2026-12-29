import { sql } from './db'
import { HttpError } from './http'
import type { Role, SessionUser } from './types'

export function requireRole(user: SessionUser, roles: Role[]): void {
  if (!roles.includes(user.rol)) {
    throw new HttpError('No tenés permiso para esta acción', 403)
  }
}

export function requireEmpresa(user: SessionUser): string {
  if (!user.empresaId) throw new HttpError('La cuenta no tiene empresa', 403)
  return user.empresaId
}

export function assertWritable(user: SessionUser): void {
  if (user.rol === 'superadmin') return
  if (user.empresaEstado === 'suspendida') {
    throw new HttpError('La empresa está suspendida. No se puede operar hasta que EDILO la reactive.', 403)
  }
}

export function assertCanCreate(user: SessionUser): void {
  assertWritable(user)
  if (user.empresaEstado === 'prueba_vencida') {
    throw new HttpError('La prueba terminó. Podés consultar y exportar, pero no crear solicitudes nuevas.', 403)
  }
}

export async function edificiosAsignados(user: SessionUser): Promise<string[]> {
  if (user.rol === 'admin_empresa' && user.empresaId) {
    const rows = await sql<{ id: string }>(
      'select id from edificio where empresa_id = $1 and es_demo = $2',
      [user.empresaId, user.esDemo],
    )
    return rows.map((row) => row.id)
  }
  if (user.rol === 'admin_edificio') {
    const rows = await sql<{ edificio_id: string }>(
      `select a.edificio_id
       from admin_edificio_asignacion a
       join edificio e on e.id = a.edificio_id
       where a.usuario_id = $1 and a.activo = true and e.es_demo = $2`,
      [user.id, user.esDemo],
    )
    return rows.map((row) => row.edificio_id)
  }
  if (user.rol === 'residente') {
    const rows = await sql<{ edificio_id: string }>(
      `select m.edificio_id
       from membresia_residente m
       join edificio e on e.id = m.edificio_id
       where m.usuario_id = $1 and m.estado in ('aprobada', 'pendiente') and e.es_demo = $2 and e.activo = true`,
      [user.id, user.esDemo],
    )
    return rows.map((row) => row.edificio_id)
  }
  return []
}

export async function requireEdificio(user: SessionUser, edificioId: string): Promise<{ id: string; empresa_id: string }> {
  const rows = await sql<{ id: string; empresa_id: string; es_demo: boolean }>(
    'select id, empresa_id, es_demo from edificio where id = $1',
    [edificioId],
  )
  const edificio = rows[0]
  if (!edificio || edificio.es_demo !== user.esDemo) throw new HttpError('No encontrado', 404)
  if (user.rol === 'admin_empresa') {
    if (edificio.empresa_id !== user.empresaId) throw new HttpError('No encontrado', 404)
    return edificio
  }
  const allowed = await edificiosAsignados(user)
  if (!allowed.includes(edificioId)) throw new HttpError('No encontrado', 404)
  return edificio
}

export async function membresiaAprobada(userId: string, edificioId: string) {
  const rows = await sql<{ id: string; apartamento_id: string; empresa_id: string }>(
    `select id, apartamento_id, empresa_id
     from membresia_residente
     where usuario_id = $1 and edificio_id = $2 and estado = 'aprobada'
     order by creado_en
     limit 1`,
    [userId, edificioId],
  )
  return rows[0] ?? null
}
