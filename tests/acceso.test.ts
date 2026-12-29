import { beforeAll, describe, expect, it } from 'vitest'
import { hashPassword } from '../server/password'
import { sql } from '../server/db'
import { call, resetTestDb } from './helpers'

describe('acceso y permisos', () => {
  beforeAll(async () => {
    await resetTestDb()
  })

  it('crea el superadministrador una sola vez y permite ingresar', async () => {
    const created = await call('POST', 'auth/setup-superadmin', {
      body: { nombre: 'Sergio', email: 'super@edilo.test', password: 'clave-segura' },
    })
    expect(created.status).toBe(200)
    const again = await call('POST', 'auth/setup-superadmin', {
      body: { nombre: 'Otro', email: 'otro@edilo.test', password: 'clave-segura' },
    })
    expect(again.status).toBe(409)

    const bad = await call('POST', 'auth/login', {
      body: { email: 'super@edilo.test', password: 'incorrecta' },
      ip: '203.0.113.10',
    })
    expect(bad.status).toBe(401)

    const ok = await call('POST', 'auth/login', {
      body: { email: 'super@edilo.test', password: 'clave-segura' },
      ip: '203.0.113.11',
    })
    expect(ok.status).toBe(200)
    expect(ok.cookie).toBeTruthy()
  })

  it('bloquea el ingreso después de 5 intentos fallidos', async () => {
    for (let i = 0; i < 5; i += 1) {
      const attempt = await call('POST', 'auth/login', {
        body: { email: 'bloqueado@edilo.test', password: 'mala' },
        ip: '203.0.113.20',
      })
      expect(attempt.status).toBe(401)
    }
    const blocked = await call('POST', 'auth/login', {
      body: { email: 'bloqueado@edilo.test', password: 'mala' },
      ip: '203.0.113.20',
    })
    expect(blocked.status).toBe(429)
    expect(String(blocked.data.error)).toContain('Demasiados intentos')
  })

  it('recupera la contraseña con un token válido y rechaza uno usado', async () => {
    const forgot = await call('POST', 'auth/recuperar', {
      body: { email: 'super@edilo.test' },
      ip: '203.0.113.30',
    })
    expect(forgot.status).toBe(200)
    const unknown = await call('POST', 'auth/recuperar', {
      body: { email: 'nadie@edilo.test' },
      ip: '203.0.113.31',
    })
    expect(unknown.data.mensaje).toBe(forgot.data.mensaje)

    const tokens = await sql<{ token_hash: string }>('select token_hash from token_recuperacion order by creado_en desc limit 1')
    expect(tokens[0]).toBeTruthy()

    const { createHash, randomBytes } = await import('node:crypto')
    const raw = randomBytes(32).toString('hex')
    const user = await sql<{ id: string }>("select id from usuario where email = 'super@edilo.test'")
    await sql(
      `insert into token_recuperacion (usuario_id, token_hash, expira_en)
       values ($1, $2, now() + interval '1 hour')`,
      [user[0].id, createHash('sha256').update(raw).digest('hex')],
    )
    const reset = await call('POST', 'auth/restablecer', { body: { token: raw, password: 'nueva-clave' } })
    expect(reset.status).toBe(200)
    const reused = await call('POST', 'auth/restablecer', { body: { token: raw, password: 'otra-clave' } })
    expect(reused.status).toBe(400)

    const login = await call('POST', 'auth/login', {
      body: { email: 'super@edilo.test', password: 'nueva-clave' },
      ip: '203.0.113.32',
    })
    expect(login.status).toBe(200)
  })

  it('impide que un rol haga una acción ajena y que una empresa lea otra', async () => {
    const plan = await sql<{ id: string }>("select id from plan where codigo = 'estandar'")
    const empresaA = await sql<{ id: string }>(
      `insert into empresa (nombre, email, telefono, plan_id, estado)
       values ('Empresa A', 'a@edilo.test', '099', $1, 'activa') returning id`,
      [plan[0].id],
    )
    const empresaB = await sql<{ id: string }>(
      `insert into empresa (nombre, email, telefono, plan_id, estado)
       values ('Empresa B', 'b@edilo.test', '099', $1, 'activa') returning id`,
      [plan[0].id],
    )
    await sql(
      `insert into usuario (email, password_hash, nombre, rol, empresa_id)
       values ('admin-a@edilo.test', $1, 'Admin A', 'admin_empresa', $2)`,
      [await hashPassword('clave-segura'), empresaA[0].id],
    )
    const login = await call('POST', 'auth/login', {
      body: { email: 'admin-a@edilo.test', password: 'clave-segura' },
      ip: '203.0.113.40',
    })
    expect(login.status).toBe(200)
    const forbidden = await call('GET', 'auth/permiso-prueba', { cookie: login.cookie ?? '' })
    expect(forbidden.status).toBe(403)
    const own = await call('GET', `empresas/${empresaA[0].id}/datos`, { cookie: login.cookie ?? '' })
    expect(own.status).toBe(200)
    const other = await call('GET', `empresas/${empresaB[0].id}/datos`, { cookie: login.cookie ?? '' })
    expect(other.status).toBe(404)
  })
})
