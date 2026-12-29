import { readdir, readFile } from 'node:fs/promises'
import pg from 'pg'
import { handleApi } from '../server/api'

export const TEST_URL = 'postgresql://edilo:edilo@127.0.0.1:5432/edilo_test'

export async function resetTestDb(): Promise<void> {
  process.env.DATABASE_URL = TEST_URL
  const client = new pg.Client({ connectionString: TEST_URL })
  await client.connect()
  try {
    await client.query('drop schema public cascade')
    await client.query('create schema public')
    await client.query(
      'create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())',
    )
    const files = (await readdir('migrations')).filter((file) => file.endsWith('.sql')).sort()
    for (const file of files) {
      await client.query(await readFile(`migrations/${file}`, 'utf8'))
      await client.query('insert into schema_migrations (name) values ($1)', [file])
    }
  } finally {
    await client.end()
  }
}

export async function call(
  method: string,
  path: string,
  options: { body?: unknown; cookie?: string; ip?: string } = {},
): Promise<{ status: number; data: Record<string, unknown>; cookie: string | null }> {
  const headers = new Headers({
    'content-type': 'application/json',
    origin: 'http://127.0.0.1:5173',
  })
  if (options.cookie) headers.set('cookie', options.cookie)
  if (options.ip) headers.set('x-forwarded-for', options.ip)
  const request = new Request(`http://127.0.0.1:5173/api/${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  const response = await handleApi(request, path.split('?')[0].split('/'))
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>
  const setCookie = response.headers.get('set-cookie')
  const cookie = setCookie ? setCookie.split(';')[0] : null
  return { status: response.status, data, cookie }
}
