import { createHash, randomBytes } from 'node:crypto'
import { sql } from './db'
import type { Role, SessionUser } from './types'

const COOKIE = 'edilo_session'
const MAX_AGE = 60 * 60 * 24 * 14

type UserRow = {
  id: string
  email: string
  name: string
  phone: string
  role: Role
  company_id: string | null
  building_id: string | null
  apartment: string | null
  resident_status: string | null
  is_demo: boolean
  company_status: string | null
  company_name: string | null
  password_hash: string
}

export function json(data: unknown, status = 200, headers?: HeadersInit): Response {
  return Response.json(data, {
    status,
    headers: { 'cache-control': 'private, no-store', ...headers },
  })
}

export function fail(message: string, status = 400): Response {
  return json({ error: message }, status)
}

export function assertMutationOrigin(request: Request): Response | null {
  if (request.method === 'GET' || request.method === 'HEAD') return null
  const site = request.headers.get('sec-fetch-site')
  if (site === 'same-origin' || site === 'none') return null
  if (!site) {
    const origin = request.headers.get('origin')
    if (!origin || origin === 'null') return fail('Origen no permitido', 403)
    return null
  }
  return fail('Origen no permitido', 403)
}

export async function readUser(request: Request): Promise<SessionUser | null> {
  const token = readCookie(request, COOKIE)
  if (!token) return null
  const tokenHash = hashToken(token)
  const rows = await sql<UserRow>(
    `select u.id, u.email, u.name, u.phone, u.role, u.company_id, u.building_id, u.apartment,
            u.resident_status, u.is_demo, u.password_hash, c.status as company_status, c.name as company_name
     from sessions s
     join users u on u.id = s.user_id
     left join companies c on c.id = u.company_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [tokenHash],
  )
  const row = rows[0]
  if (!row) return null
  return toSession(row)
}

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString('hex')
  await sql(
    `insert into sessions (id, user_id, token_hash, expires_at)
     values ($1, $2, $3, now() + interval '14 days')`,
    [newSessionId(), userId, hashToken(token)],
  )
  return token
}

export async function destroySession(request: Request): Promise<void> {
  const token = readCookie(request, COOKIE)
  if (!token) return
  await sql('delete from sessions where token_hash = $1', [hashToken(token)])
}

export function sessionCookie(token: string, request: Request): string {
  const secure = isSecure(request) ? '; Secure' : ''
  return `${COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${MAX_AGE}${secure}`
}

export function clearCookie(request: Request): string {
  const secure = isSecure(request) ? '; Secure' : ''
  return `${COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`
}

export async function findUserByEmail(email: string, isDemo = false): Promise<UserRow | null> {
  const rows = await sql<UserRow>(
    `select u.id, u.email, u.name, u.phone, u.role, u.company_id, u.building_id, u.apartment,
            u.resident_status, u.is_demo, u.password_hash, c.status as company_status, c.name as company_name
     from users u
     left join companies c on c.id = u.company_id
     where u.email = $1 and u.is_demo = $2`,
    [email, isDemo],
  )
  return rows[0] ?? null
}

export function publicUser(user: SessionUser) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    role: user.role,
    companyId: user.companyId,
    buildingId: user.buildingId,
    apartment: user.apartment,
    residentStatus: user.residentStatus,
    isDemo: user.isDemo,
    companyStatus: user.companyStatus,
    companyName: user.companyName,
  }
}

function toSession(row: UserRow): SessionUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    phone: row.phone,
    role: row.role,
    companyId: row.company_id,
    buildingId: row.building_id,
    apartment: row.apartment,
    residentStatus: row.resident_status,
    isDemo: row.is_demo,
    companyStatus: row.company_status,
    companyName: row.company_name,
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

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

function newSessionId(): string {
  return randomBytes(12).toString('hex')
}

function isSecure(request: Request): boolean {
  const forwarded = request.headers.get('x-forwarded-proto')
  if (forwarded) return forwarded.split(',')[0]?.trim() === 'https'
  return new URL(request.url).protocol === 'https:'
}
