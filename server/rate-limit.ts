import { sql } from './db'
import { randomUUID } from 'node:crypto'

export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  const hops = forwarded?.split(',').map((part) => part.trim()).filter(Boolean) ?? []
  const candidate = hops.at(-1) || request.headers.get('x-real-ip')?.trim() || ''
  if (isIp(candidate)) return candidate
  return 'local'
}

export async function tooManyAttempts(bucket: string, limit: number, windowMinutes: number): Promise<boolean> {
  await sql(`delete from auth_attempts where created_at < now() - interval '1 day'`)
  const rows = await sql<{ count: string }>(
    `select count(*)::text as count
     from auth_attempts
     where bucket = $1 and created_at > now() - ($2::int * interval '1 minute')`,
    [bucket, windowMinutes],
  )
  return Number(rows[0]?.count ?? 0) >= limit
}

export async function recordAttempt(bucket: string): Promise<void> {
  await sql('insert into auth_attempts (id, bucket) values ($1, $2)', [randomUUID(), bucket])
}

function isIp(value: string): boolean {
  if (!value || value.length > 64) return false
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(value)) {
    return value.split('.').every((part) => Number(part) <= 255)
  }
  return /^[0-9a-fA-F:]+$/.test(value) && value.includes(':')
}
