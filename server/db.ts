import pg from 'pg'

pg.types.setTypeParser(1082, (value) => value)
pg.types.setTypeParser(1700, (value) => value)

const databaseUrl = process.env.DATABASE_URL?.trim() ?? ''

const cache = globalThis as unknown as {
  dbPool?: pg.Pool
  dbReady?: Promise<void>
}

export type QueryFn = <T = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<T[]>

export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  await ready()
  const pool = poolOrThrow()
  return (await pool.query(text, params)).rows as T[]
}

export async function withTransaction<T>(fn: (query: QueryFn) => Promise<T>): Promise<T> {
  await ready()
  const client = await poolOrThrow().connect()
  const query = (async <R>(text: string, params: unknown[] = []) =>
    (await client.query(text, params)).rows as R[]) as QueryFn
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

export async function withServiceLock<T>(servicioId: string, fn: (query: QueryFn) => Promise<T>): Promise<T> {
  return withTransaction(async (query) => {
    await query('select pg_advisory_xact_lock(hashtext($1))', [servicioId])
    return fn(query)
  })
}

async function ready(): Promise<void> {
  cache.dbReady ??= init().catch((error: unknown) => {
    cache.dbReady = undefined
    throw error
  })
  await cache.dbReady
}

async function init(): Promise<void> {
  if (databaseUrl === '') {
    throw new Error('Falta DATABASE_URL. Configurá la conexión a PostgreSQL.')
  }
  cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 8 })
  await cache.dbPool.query('select 1')
}

function poolOrThrow(): pg.Pool {
  if (!cache.dbPool) throw new Error('La base de datos no está lista')
  return cache.dbPool
}
