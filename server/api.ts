import { sql, withTransaction } from './db'
import {
  closeOtherSessions,
  createSession,
  destroySession,
  findUserByEmail,
  findUserById,
  hashToken,
  newToken,
  publicUser,
  readUser,
  sessionCookie,
  clearCookie,
} from './auth'
import { enviarCorreo } from './correo'
import { auditar } from './auditoria'
import { assertMutationOrigin, emailOf, fail, HttpError, json, readBody, text } from './http'
import { hashPassword, verifyPassword } from './password'
import { requireRole } from './permisos'
import { clientIp, recordAttempt, tooManyAttempts } from './rate-limit'
import { rutasAutenticadas, rutasPublicas } from './rutas'
import { seedIfNeeded } from './seed'
import type { SessionUser } from './types'

export async function handleApi(request: Request, path: string[]): Promise<Response> {
  const blocked = assertMutationOrigin(request)
  if (blocked) return blocked

  try {
    await seedIfNeeded()
    const route = path.join('/')

    if (request.method === 'GET' && route === 'auth/me') return await me(request)
    if (request.method === 'GET' && route === 'auth/setup-status') return await setupStatus()
    if (request.method === 'POST' && route === 'auth/setup-superadmin') return await setupSuperadmin(request)
    if (request.method === 'POST' && route === 'auth/login') return await login(request)
    if (request.method === 'POST' && route === 'auth/logout') return await logout(request)
    if (request.method === 'POST' && route === 'auth/recuperar') return await recuperar(request)
    if (request.method === 'POST' && route === 'auth/restablecer') return await restablecer(request)

    const publica = await rutasPublicas(request, route)
    if (publica) return publica

    const user = await readUser(request)
    if (!user) return fail('Tenés que iniciar sesión', 401)

    if (request.method === 'GET' && route === 'auth/permiso-prueba') return await permisoPrueba(user)
    if (request.method === 'GET' && route.startsWith('empresas/') && route.endsWith('/datos')) {
      return await datosEmpresa(user, path[1] ?? '')
    }

    return await rutasAutenticadas(request, path, user)
  } catch (error) {
    if (error instanceof HttpError) return fail(error.message, error.status)
    const message = error instanceof Error ? error.message : 'Error'
    console.error('api error', message)
    return fail('No se pudo completar la acción. Probá de nuevo.', 500)
  }
}

async function me(request: Request) {
  const user = await readUser(request)
  return json({ user: user ? publicUser(user) : null })
}

async function setupStatus() {
  const rows = await sql("select id from usuario where rol = 'superadmin' and es_demo = false limit 1")
  return json({ needsSuperadmin: rows.length === 0 })
}

async function setupSuperadmin(request: Request) {
  const ip = clientIp(request)
  if (await tooManyAttempts(`setup:${ip}`, 5, 15)) {
    return fail('Demasiados intentos. Esperá unos minutos.', 429)
  }
  await recordAttempt(`setup:${ip}`)
  const body = await readBody(request)
  const email = emailOf(body.email)
  const password = String(body.password ?? '')
  const nombre = text(body.nombre) || 'Superadministrador'
  if (!email || password.length < 8) return fail('Completá el correo y una contraseña de al menos 8 caracteres')
  const existing = await sql("select id from usuario where rol = 'superadmin' and es_demo = false limit 1")
  if (existing.length > 0) return fail('La cuenta del superadministrador ya existe', 409)
  if (await findUserByEmail(email, false)) return fail('Ese correo ya tiene una cuenta', 409)

  const id = await withTransaction(async (query) => {
    await query(`insert into app_locks (key) values ('superadmin')`)
    const rows = await query<{ id: string }>(
      `insert into usuario (email, password_hash, nombre, rol, es_demo)
       values ($1, $2, $3, 'superadmin', false)
       returning id`,
      [email, await hashPassword(password), nombre],
    )
    return rows[0].id
  }).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : ''
    if (message.includes('duplicate key') || message.includes('app_locks')) {
      throw new HttpError('La cuenta del superadministrador ya existe', 409)
    }
    throw error
  })

  await auditar({ usuarioId: id, accion: 'crear', entidad: 'usuario', entidadId: id, nuevo: { rol: 'superadmin' } })
  return withSession(request, id)
}

async function login(request: Request) {
  const body = await readBody(request)
  const email = emailOf(body.email)
  const password = String(body.password ?? '')
  const ip = clientIp(request)
  const bucket = `login:${ip}:${email || 'unknown'}`
  if (await tooManyAttempts(bucket, 5, 15)) {
    return fail('Demasiados intentos. Esperá 15 minutos y volvé a probar.', 429)
  }
  const user = email ? await findUserByEmail(email, false) : null
  if (!user || !user.activo || !(await verifyPassword(password, user.password_hash))) {
    await recordAttempt(bucket)
    return fail('Correo o contraseña incorrectos', 401)
  }
  if (user.es_demo) return fail('Esa cuenta es solo para el modo demo', 403)
  if (user.rol !== 'superadmin' && user.empresa_estado === 'suspendida') {
    return fail('La empresa está suspendida. No se puede operar hasta que EDILO la reactive.', 403)
  }
  return withSession(request, user.id)
}

async function logout(request: Request) {
  await destroySession(request)
  return json({ ok: true }, 200, { 'set-cookie': clearCookie(request) })
}

async function recuperar(request: Request) {
  const ip = clientIp(request)
  if (await tooManyAttempts(`recuperar:${ip}`, 5, 15)) {
    return fail('Demasiados intentos. Esperá unos minutos.', 429)
  }
  await recordAttempt(`recuperar:${ip}`)
  const body = await readBody(request)
  const email = emailOf(body.email)
  const user = email ? await findUserByEmail(email, false) : null
  if (user?.activo) {
    const token = newToken()
    await sql(
      `insert into token_recuperacion (usuario_id, token_hash, expira_en)
       values ($1, $2, now() + interval '1 hour')`,
      [user.id, hashToken(token)],
    )
    const appUrl = process.env.APP_URL?.replace(/\/$/, '') || ''
    const link = `${appUrl}/restablecer?token=${token}`
    await enviarCorreo(
      user.email,
      'Recuperar contraseña de EDILO',
      `Para elegir una contraseña nueva, abrí este enlace. Vence en 1 hora.\n\n${link}\n\nSi no pediste este cambio, ignorá este mensaje.`,
    )
  }
  return json({
    ok: true,
    mensaje: 'Si el correo está registrado, te enviamos un enlace para recuperar la contraseña.',
  })
}

async function restablecer(request: Request) {
  const body = await readBody(request)
  const token = text(body.token)
  const password = String(body.password ?? '')
  if (!token || password.length < 8) return fail('El enlace no es válido o la contraseña es demasiado corta')
  const rows = await sql<{ id: string; usuario_id: string; expira_en: string; usado_en: string | null }>(
    `select id, usuario_id, expira_en, usado_en from token_recuperacion where token_hash = $1`,
    [hashToken(token)],
  )
  const row = rows[0]
  if (!row || row.usado_en || new Date(row.expira_en).getTime() <= Date.now()) {
    return fail('El enlace venció o ya se usó. Pedí uno nuevo.', 400)
  }
  await sql('update usuario set password_hash = $1 where id = $2', [await hashPassword(password), row.usuario_id])
  await sql('update token_recuperacion set usado_en = now() where id = $1', [row.id])
  await closeOtherSessions(row.usuario_id)
  return json({ ok: true })
}

async function permisoPrueba(user: SessionUser) {
  requireRole(user, ['superadmin'])
  return json({ ok: true })
}

async function datosEmpresa(user: SessionUser, empresaId: string) {
  const rows = await sql<{ id: string; nombre: string; es_demo: boolean }>(
    'select id, nombre, es_demo from empresa where id = $1',
    [empresaId],
  )
  const empresa = rows[0]
  if (!empresa || empresa.es_demo !== user.esDemo) return fail('No encontrado', 404)
  if (user.rol === 'superadmin') return json({ empresa: { id: empresa.id, nombre: empresa.nombre } })
  if (user.empresaId !== empresa.id) return fail('No encontrado', 404)
  return json({ empresa: { id: empresa.id, nombre: empresa.nombre } })
}

async function withSession(request: Request, userId: string) {
  const current = await findUserById(userId)
  const token = await createSession(userId, current?.esDemo ?? false)
  return json({ user: current ? publicUser(current) : null }, 200, { 'set-cookie': sessionCookie(token, request) })
}
