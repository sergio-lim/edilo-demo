import { readdir, readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import pg from 'pg'

pg.types.setTypeParser(1082, (value) => value)

const databaseUrl = process.env.DATABASE_URL?.trim() ?? ''
const published = (process.env.CURSOR_APP_ID?.trim() ?? '') !== ''

const cache = globalThis as unknown as {
  dbPool?: pg.Pool
  dbLocal?: Promise<PGlite>
  dbOpen?: Promise<void>
  dbReady?: Promise<void>
  dbQueue?: Promise<unknown>
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  await ready()
  return queryOpen<T>(text, params)
}

export async function sqlOpen<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  await ensureOpen()
  return queryOpen<T>(text, params)
}

export async function withTransaction<T>(fn: (query: typeof sql) => Promise<T>): Promise<T> {
  await ready()
  if (databaseUrl !== '') {
    cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 })
    const client = await cache.dbPool.connect()
    const query = (async <R>(text: string, params: unknown[] = []) =>
      (await client.query(text, params)).rows as R[]) as typeof sql
    try {
      await client.query('begin')
      const result = await fn(query)
      await client.query('commit')
      return result
    } catch (error) {
      await client.query('rollback')
      throw error
    } finally {
      client.release()
    }
  }
  return enqueueLocal(async () => {
    const db = await localDb()
    return db.transaction(async (tx) => {
      const query = (async <R>(text: string, params: unknown[] = []) =>
        (await tx.query<R>(text, params)).rows) as typeof sql
      return fn(query)
    })
  })
}

async function ready(): Promise<void> {
  cache.dbReady ??= init().catch((error: unknown) => {
    cache.dbReady = undefined
    throw error
  })
  await cache.dbReady
}

async function ensureOpen(): Promise<void> {
  cache.dbOpen ??= open().catch((error: unknown) => {
    cache.dbOpen = undefined
    throw error
  })
  await cache.dbOpen
}

async function init(): Promise<void> {
  await ensureOpen()
  const { seedIfNeeded } = await import('./seed')
  await seedIfNeeded()
}

async function open(): Promise<void> {
  if (databaseUrl === '') {
    const building =
      process.env.npm_lifecycle_event === 'build' ||
      process.env.NEXT_PHASE === 'phase-production-build'
    if (published && !building) {
      throw new Error('DATABASE_URL is not set: declare the database in cursor-app.json and publish again')
    }
    cache.dbLocal ??= startLocal()
    await cache.dbLocal
    return
  }
  cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 })
  await cache.dbPool.query(
    'create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())',
  )
}

async function queryOpen<T>(text: string, params: unknown[]): Promise<T[]> {
  if (databaseUrl !== '') {
    cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 })
    return (await cache.dbPool.query(text, params)).rows as T[]
  }
  const building =
    process.env.npm_lifecycle_event === 'build' ||
    process.env.NEXT_PHASE === 'phase-production-build'
  if (published && !building) {
    throw new Error('DATABASE_URL is not set: declare the database in cursor-app.json and publish again')
  }
  return enqueueLocal(async () => {
    const db = await localDb()
    return (await db.query<T>(text, params)).rows
  })
}

async function localDb(): Promise<PGlite> {
  cache.dbLocal ??= startLocal()
  return cache.dbLocal
}

function enqueueLocal<T>(fn: () => Promise<T>): Promise<T> {
  const run = (cache.dbQueue ?? Promise.resolve()).then(fn, fn)
  cache.dbQueue = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

async function startLocal(): Promise<PGlite> {
  const db = new PGlite(process.env.NODE_ENV === 'production' ? undefined : '.pglite')
  try {
    await db.exec('create table if not exists schema_migrations (name text primary key)')
    const done = new Set(
      (await db.query<{ name: string }>('select name from schema_migrations')).rows.map((row) => row.name),
    )
    const files = (await readdir('migrations').catch(() => [])).filter((file) => file.endsWith('.sql')).sort()
    for (const file of files.filter((name) => !done.has(name))) {
      const migration = await readFile(`migrations/${file}`, 'utf8')
      await db.transaction(async (tx) => {
        await tx.exec(migration)
        await tx.query('insert into schema_migrations (name) values ($1)', [file])
      })
    }
    return db
  } catch (error) {
    await db.close().catch(() => undefined)
    throw error
  }
}
