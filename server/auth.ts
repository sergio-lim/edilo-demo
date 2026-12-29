import { createHash, randomBytes } from 'node:crypto'
import { sql } from './db'
import type { Role, SessionUser } from './types'

const COOKIE = 'edilo_session'
const MAX_AGE = 60 * 60 * 24 * 30

type UserRow = {
  id: string
  email: string
  nombre: string
  telefono: string | null
  rol: Role
  empresa_id: string | null
  activo: boolean
  es_demo: boolean
  empresa_estado: string | null
  empresa_nombre: string | null
  password_hash: string
}

export async function readUser(request: Request): Promise<SessionUser | null> {
  const token = readCookie(request, COOKIE)
  if (!token) return null
  const rows = await sql<UserRow>(
    `select u.id, u.email, u.nombre, u.telefono, u.rol, u.empresa_id, u.activo, u.es_demo, u.password_hash,
            e.estado as empresa_estado, e.nombre as empresa_nombre
     from sesion s
     join usuario u on u.id = s.usuario_id
     left join empresa e on e.id = u.empresa_id
     where s.token_hash = $1 and s.expira_en > now()`,
    [hashToken(token)],
  )
  const row = rows[0]
  if (!row || !row.activo) return null
  return toSession(row)
}

export async function createSession(userId: string, esDemo: boolean): Promise<string> {
  const token = randomBytes(32).toString('hex')
  await sql(
    `insert into sesion (usuario_id, token_hash, expira_en, es_demo)
     values ($1, $2, now() + interval '30 days', $3)`,
    [userId, hashToken(token), esDemo],
  )
  await sql('update usuario set ultimo_ingreso_en = now() where id = $1', [userId])
  return token
}

export async function destroySession(request: Request): Promise<void> {
  const token = readCookie(request, COOKIE)
  if (!token) return
  await sql('delete from sesion where token_hash = $1', [hashToken(token)])
}

export async function closeOtherSessions(userId: string): Promise<void> {
  await sql('delete from sesion where usuario_id = $1', [userId])
}

export function sessionCookie(token: string, request: Request): string {
  const secure = isSecure(request) ? '; Secure' : ''
  return `${COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${MAX_AGE}${secure}`
}

export function clearCookie(request: Request): string {
  const secure = isSecure(request) ? '; Secure' : ''
  return `${COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`
}

export async function findUserByEmail(email: string, esDemo = false): Promise<UserRow | null> {
  const rows = await sql<UserRow>(
    `select u.id, u.email, u.nombre, u.telefono, u.rol, u.empresa_id, u.activo, u.es_demo, u.password_hash,
            e.estado as empresa_estado, e.nombre as empresa_nombre
     from usuario u
     left join empresa e on e.id = u.empresa_id
     where lower(u.email) = $1 and u.es_demo = $2`,
    [email, esDemo],
  )
  return rows[0] ?? null
}

export async function findUserById(id: string): Promise<SessionUser | null> {
  const rows = await sql<UserRow>(
    `select u.id, u.email, u.nombre, u.telefono, u.rol, u.empresa_id, u.activo, u.es_demo, u.password_hash,
            e.estado as empresa_estado, e.nombre as empresa_nombre
     from usuario u
     left join empresa e on e.id = u.empresa_id
     where u.id = $1`,
    [id],
  )
  return rows[0] ? toSession(rows[0]) : null
}

export function publicUser(user: SessionUser) {
  return {
    id: user.id,
    email: user.email,
    nombre: user.nombre,
    telefono: user.telefono,
    rol: user.rol,
    empresaId: user.empresaId,
    esDemo: user.esDemo,
    empresaEstado: user.empresaEstado,
    empresaNombre: user.empresaNombre,
  }
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function newToken(): string {
  return randomBytes(32).toString('hex')
}

function toSession(row: UserRow): SessionUser {
  return {
    id: row.id,
    email: row.email,
    nombre: row.nombre,
    telefono: row.telefono,
    rol: row.rol,
    empresaId: row.empresa_id,
    activo: row.activo,
    esDemo: row.es_demo,
    empresaEstado: row.empresa_estado,
    empresaNombre: row.empresa_nombre,
  }
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie') ?? ''
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) return rest.join('=')
  }
  return null
}

function isSecure(request: Request): boolean {
  const forwarded = request.headers.get('x-forwarded-proto')
  if (forwarded) return forwarded.split(',')[0]?.trim() === 'https'
  return new URL(request.url).protocol === 'https:'
}
