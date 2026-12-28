import { sql, withTransaction } from './db'
import {
  assertMutationOrigin,
  clearCookie,
  createSession,
  destroySession,
  fail,
  findUserByEmail,
  json,
  publicUser,
  readUser,
  sessionCookie,
} from './auth'
import { generatePassword, hashPassword, newId, verifyPassword } from './password'
import { clientIp, recordAttempt, tooManyAttempts } from './rate-limit'
import { resetDemo } from './seed'
import { addDays, montevideoMonth, montevideoToday, TIME_SLOTS } from './time'
import type { Role, SessionUser } from './types'

type Body = Record<string, unknown>

export async function handleApi(request: Request, path: string[]): Promise<Response> {
  const blocked = assertMutationOrigin(request)
  if (blocked) return blocked

  try {
    const route = path.join('/')
    if (request.method === 'GET' && route === 'auth/me') return me(request)
    if (request.method === 'GET' && route === 'auth/setup-status') return setupStatus()
    if (request.method === 'POST' && route === 'auth/setup-owner') return setupOwner(request)
    if (request.method === 'POST' && route === 'auth/login') return login(request)
    if (request.method === 'POST' && route === 'auth/logout') return logout(request)
    if (request.method === 'POST' && route === 'auth/register') return register(request)
    if (request.method === 'POST' && route === 'demo/start') return demoStart(request)
    if (request.method === 'POST' && route === 'demo/reset') return demoReset(request)
    if (request.method === 'GET' && route === 'public/building') return publicBuilding(request)

    const user = await readUser(request)
    if (!user) return fail('Tenés que iniciar sesión', 401)
    if (user.role !== 'owner' && user.companyStatus === 'suspendida') {
      return fail('La empresa está suspendida. No se puede operar hasta que EDILO la reactive.', 403)
    }

    if (request.method === 'GET' && route === 'slots') return slots(request, user)
    if (request.method === 'GET' && route === 'notifications') return listNotifications(user)
    if (request.method === 'POST' && route === 'notifications/read') return readNotifications(user)

    if (user.role === 'owner') return ownerApi(request, route, user)
    if (user.role === 'company') return companyApi(request, route, user)
    if (user.role === 'admin') return adminApi(request, route, user)
    if (user.role === 'resident') return residentApi(request, route, user)
    return fail('No encontrado', 404)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error'
    if (message.includes('orders_active_slot')) {
      return fail('Ese horario ya está ocupado', 409)
    }
    console.error('api error', message)
    return fail('No se pudo completar la acción', 500)
  }
}

async function me(request: Request) {
  const user = await readUser(request)
  return json({ user: user ? publicUser(user) : null, today: montevideoToday() })
}

async function setupStatus() {
  const rows = await sql<{ id: string }>(
    "select id from users where role = 'owner' and is_demo = false limit 1",
  )
  return json({ needsOwner: rows.length === 0 })
}

async function setupOwner(request: Request) {
  const ip = clientIp(request)
  if (await tooManyAttempts(`setup:${ip}`, 5, 15)) {
    return fail('Demasiados intentos. Esperá unos minutos.', 429)
  }
  await recordAttempt(`setup:${ip}`)
  const body = await readBody(request)
  const email = normalizeEmail(body.email)
  const password = String(body.password ?? '')
  const name = String(body.name ?? '').trim() || 'Dueño de EDILO'
  if (!email || password.length < 8) return fail('Email y contraseña de al menos 8 caracteres')
  if (await findUserByEmail(email, false)) return fail('Ese email ya tiene una cuenta', 409)
  const existing = await sql("select id from users where role = 'owner' and is_demo = false limit 1")
  if (existing.length > 0) return fail('La cuenta del dueño ya existe', 409)
  const id = newId('owner')
  try {
    await withTransaction(async (query) => {
      await query(`insert into app_locks (key) values ('owner')`)
      await query(
        `insert into users (id, email, password_hash, name, phone, role, is_demo)
         values ($1, $2, $3, $4, '', 'owner', false)`,
        [id, email, await hashPassword(password), name],
      )
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (message.includes('duplicate key') || message.includes('app_locks')) {
      return fail('La cuenta del dueño ya existe', 409)
    }
    throw error
  }
  return withSession(request, id)
}

async function login(request: Request) {
  const body = await readBody(request)
  const email = normalizeEmail(body.email)
  const password = String(body.password ?? '')
  const ip = clientIp(request)
  const bucket = `login:${ip}:${email || 'unknown'}`
  if (await tooManyAttempts(bucket, 8, 15) || await tooManyAttempts(`login:${ip}`, 20, 15)) {
    return fail('Demasiados intentos. Esperá unos minutos.', 429)
  }
  const user = email ? await findUserByEmail(email) : null
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    await recordAttempt(bucket)
    await recordAttempt(`login:${ip}`)
    return fail('Email o contraseña incorrectos', 401)
  }
  if (user.is_demo) return fail('Esa cuenta es solo para el modo demo', 403)
  if (user.role !== 'owner' && user.company_status === 'suspendida') {
    return fail('La empresa está suspendida. No se puede operar hasta que EDILO la reactive.', 403)
  }
  return withSession(request, user.id)
}

async function logout(request: Request) {
  await destroySession(request)
  return json({ ok: true }, 200, { 'set-cookie': clearCookie(request) })
}

async function register(request: Request) {
  const ip = clientIp(request)
  if (await tooManyAttempts(`register:${ip}`, 5, 60)) {
    return fail('Demasiados intentos. Esperá unos minutos.', 429)
  }
  await recordAttempt(`register:${ip}`)
  const body = await readBody(request)
  const buildingId = String(body.buildingId ?? '')
  const name = String(body.name ?? '').trim()
  const apartment = String(body.apartment ?? '').trim()
  const phone = String(body.phone ?? '').trim()
  const email = normalizeEmail(body.email)
  const password = String(body.password ?? '')
  if (!buildingId || !name || !apartment || !phone || !email || password.length < 8) {
    return fail('Completá nombre, apartamento, teléfono, email y una contraseña de al menos 8 caracteres')
  }
  const buildings = await sql<{ id: string; company_id: string; is_demo: boolean; status: string }>(
    `select b.id, b.company_id, b.is_demo, c.status
     from buildings b join companies c on c.id = b.company_id
     where b.id = $1`,
    [buildingId],
  )
  const building = buildings[0]
  if (!building) return fail('Edificio no encontrado', 404)
  if (building.status === 'suspendida') return fail('Este edificio no está recibiendo registros', 403)
  if (await findUserByEmail(email, building.is_demo)) return fail('Ese email ya está registrado', 409)
  const id = newId('res')
  await sql(
    `insert into users (id, email, password_hash, name, phone, role, company_id, building_id, apartment, resident_status, is_demo)
     values ($1,$2,$3,$4,$5,'resident',$6,$7,$8,'pendiente',$9)`,
    [id, email, await hashPassword(password), name, phone, building.company_id, building.id, apartment, building.is_demo],
  )
  return withSession(request, id)
}

async function demoStart(request: Request) {
  const body = await readBody(request)
  const role = String(body.role ?? 'owner') as Role
  const ids: Record<Role, string> = {
    owner: 'demo-owner',
    company: 'demo-company',
    admin: 'demo-admin',
    resident: 'demo-resident',
  }
  const id = ids[role]
  if (!id) return fail('Perfil de demo inválido')
  const rows = await sql<{ id: string }>('select id from users where id = $1 and is_demo = true', [id])
  if (!rows[0]) return fail('El modo demo no está listo', 500)
  return withSession(request, id)
}

async function demoReset(request: Request) {
  const user = await readUser(request)
  if (!user?.isDemo) return fail('Solo el modo demo puede reiniciarse', 403)
  await resetDemo()
  return withSession(request, 'demo-owner')
}

async function publicBuilding(request: Request) {
  const id = new URL(request.url).searchParams.get('id') ?? ''
  const rows = await sql<{ id: string; name: string; address: string }>(
    'select id, name, address from buildings where id = $1',
    [id],
  )
  if (!rows[0]) return fail('Edificio no encontrado', 404)
  return json({ building: rows[0] })
}

async function ownerApi(request: Request, route: string, user: SessionUser) {
  if (request.method === 'GET' && route === 'owner/summary') {
    const month = montevideoMonth()
    const companies = await sql<{ count: string }>(
      'select count(*)::text as count from companies where is_demo = $1',
      [user.isDemo],
    )
    const buildings = await sql<{ count: string }>(
      'select count(*)::text as count from buildings where is_demo = $1',
      [user.isDemo],
    )
    const orders = await sql<{ count: string; total: string }>(
      `select count(*)::text as count,
              coalesce(sum(case when o.status = 'hecho' then o.price else 0 end), 0)::text as total
       from orders o
       join companies c on c.id = o.company_id
       where c.is_demo = $1 and to_char(o.date, 'YYYY-MM') = $2`,
      [user.isDemo, month],
    )
    return json({
      companies: Number(companies[0]?.count ?? 0),
      buildings: Number(buildings[0]?.count ?? 0),
      ordersThisMonth: Number(orders[0]?.count ?? 0),
      amountThisMonth: Number(orders[0]?.total ?? 0),
    })
  }
  if (request.method === 'GET' && route === 'owner/companies') {
    const rows = await sql(
      `select c.id, c.name, c.email, c.phone, c.status,
              (select count(*) from buildings b where b.company_id = c.id)::int as building_count
       from companies c
       where c.is_demo = $1
       order by c.name`,
      [user.isDemo],
    )
    return json({ companies: rows })
  }
  if (request.method === 'POST' && route === 'owner/companies') {
    const body = await readBody(request)
    const name = String(body.name ?? '').trim()
    const email = normalizeEmail(body.email)
    const phone = String(body.phone ?? '').trim()
    const chosen = String(body.password ?? '').trim()
    if (!name || !email || !phone) return fail('Completá nombre, email y teléfono')
    if (chosen && chosen.length < 8) return fail('La contraseña inicial debe tener al menos 8 caracteres')
    if (await findUserByEmail(email, user.isDemo)) return fail('Ese email ya tiene una cuenta', 409)
    const password = chosen || generatePassword()
    const companyId = newId('emp')
    const userId = newId('usr')
    const passwordHash = await hashPassword(password)
    await withTransaction(async (query) => {
      await query(
        `insert into companies (id, name, email, phone, status, is_demo)
         values ($1, $2, $3, $4, 'activa', $5)`,
        [companyId, name, email, phone, user.isDemo],
      )
      await query(
        `insert into users (id, email, password_hash, name, phone, role, company_id, is_demo)
         values ($1, $2, $3, $4, $5, 'company', $6, $7)`,
        [userId, email, passwordHash, name, phone, companyId, user.isDemo],
      )
    })
    return json({ companyId, email, initialPassword: password })
  }
  if (request.method === 'POST' && route === 'owner/companies/status') {
    const body = await readBody(request)
    const companyId = String(body.companyId ?? '')
    const status = String(body.status ?? '')
    if (status !== 'activa' && status !== 'suspendida') return fail('Estado inválido')
    const updated = await sql(
      'update companies set status = $1 where id = $2 and is_demo = $3 returning id',
      [status, companyId, user.isDemo],
    )
    if (!updated[0]) return fail('Empresa no encontrada', 404)
    return json({ ok: true })
  }
  return fail('No encontrado', 404)
}

async function companyApi(request: Request, route: string, user: SessionUser) {
  const companyId = user.companyId
  if (!companyId) return fail('La cuenta no tiene empresa', 403)

  if (request.method === 'GET' && route === 'company/home') {
    const buildings = await sql('select * from buildings where company_id = $1 order by name', [companyId])
    const employees = await sql('select id, name, phone from employees where company_id = $1 order by name', [companyId])
    const orders = await companyOrders(companyId)
    const residents = await sql(
      `select id, name, email, phone, apartment, resident_status, building_id
       from users where company_id = $1 and role = 'resident'
       order by resident_status, name`,
      [companyId],
    )
    const admins = await sql(
      `select id, name, email, building_id from users where company_id = $1 and role = 'admin'`,
      [companyId],
    )
    return json({ buildings: buildings.map(mapBuilding), employees, orders, residents, admins, today: montevideoToday() })
  }
  if (request.method === 'POST' && route === 'company/orders/confirm') {
    const body = await readBody(request)
    return confirmOrder(companyId, String(body.orderId ?? ''), String(body.employeeId ?? ''))
  }
  if (request.method === 'POST' && route === 'company/orders/reject') {
    const body = await readBody(request)
    return rejectOrder(companyId, String(body.orderId ?? ''), String(body.reason ?? ''), ['pendiente'])
  }
  if (request.method === 'POST' && route === 'company/orders/done') {
    const body = await readBody(request)
    return markDone(companyId, String(body.orderId ?? ''))
  }
  if (request.method === 'POST' && route === 'company/buildings') {
    return saveBuilding(companyId, user.isDemo, await readBody(request))
  }
  if (request.method === 'POST' && route === 'company/admins') {
    return createAdmin(companyId, user.isDemo, await readBody(request))
  }
  if (request.method === 'POST' && route === 'company/employees') {
    const body = await readBody(request)
    const name = String(body.name ?? '').trim()
    const phone = String(body.phone ?? '').trim()
    if (!name || !phone) return fail('Completá nombre y teléfono')
    const id = newId('trab')
    await sql('insert into employees (id, company_id, name, phone) values ($1, $2, $3, $4)', [
      id,
      companyId,
      name,
      phone,
    ])
    return json({ id })
  }
  if (request.method === 'POST' && route === 'company/residents/status') {
    const body = await readBody(request)
    return setResidentStatus(companyId, null, String(body.userId ?? ''), String(body.status ?? ''))
  }
  if (request.method === 'GET' && route === 'company/charges') {
    return charges(companyId, new URL(request.url).searchParams.get('buildingId'))
  }
  return fail('No encontrado', 404)
}

async function adminApi(request: Request, route: string, user: SessionUser) {
  const buildingId = user.buildingId
  const companyId = user.companyId
  if (!buildingId || !companyId) return fail('La cuenta no tiene edificio', 403)

  if (request.method === 'GET' && route === 'admin/home') {
    const buildings = await sql('select * from buildings where id = $1 and company_id = $2', [buildingId, companyId])
    if (!buildings[0]) return fail('Edificio no encontrado', 404)
    const orders = await sql(
      `select o.*, b.name as building_name
       from orders o join buildings b on b.id = o.building_id
       where o.building_id = $1
       order by o.created_at desc`,
      [buildingId],
    )
    const residents = await sql(
      `select id, name, email, phone, apartment, resident_status
       from users where building_id = $1 and role = 'resident'
       order by resident_status, name`,
      [buildingId],
    )
    return json({
      building: mapBuilding(buildings[0] as Record<string, unknown>),
      orders: orders.map(mapOrder),
      residents,
      today: montevideoToday(),
    })
  }
  if (request.method === 'POST' && route === 'admin/orders/approve') {
    const body = await readBody(request)
    const orderId = String(body.orderId ?? '')
    const rows = await sql<{ id: string; resident_user_id: string | null }>(
      `update orders set status = 'pendiente'
       where id = $1 and building_id = $2 and status = 'esperando_aprobacion'
       returning id, resident_user_id`,
      [orderId, buildingId],
    )
    if (!rows[0]) return fail('Pedido no encontrado', 404)
    await notify(rows[0].resident_user_id, orderId, 'Tu pedido fue aprobado y pasó a Pendiente.')
    return json({ ok: true })
  }
  if (request.method === 'POST' && route === 'admin/orders/reject') {
    const body = await readBody(request)
    return rejectBuildingOrder(buildingId, String(body.orderId ?? ''), String(body.reason ?? ''))
  }
  if (request.method === 'POST' && route === 'admin/orders') {
    return createAdminOrder(companyId, buildingId, await readBody(request))
  }
  if (request.method === 'POST' && route === 'admin/residents/status') {
    const body = await readBody(request)
    return setResidentStatus(companyId, buildingId, String(body.userId ?? ''), String(body.status ?? ''))
  }
  if (request.method === 'GET' && route === 'admin/charges') {
    return charges(companyId, buildingId)
  }
  return fail('No encontrado', 404)
}

async function residentApi(request: Request, route: string, user: SessionUser) {
  if (request.method === 'GET' && route === 'resident/home') {
    if (!user.buildingId) return fail('La cuenta no tiene edificio', 403)
    const buildings = await sql('select * from buildings where id = $1', [user.buildingId])
    const orders = await sql(
      `select o.*, b.name as building_name
       from orders o join buildings b on b.id = o.building_id
       where o.resident_user_id = $1
       order by o.created_at desc`,
      [user.id],
    )
    const unread = await sql<{ count: string }>(
      'select count(*)::text as count from notifications where user_id = $1 and read_at is null',
      [user.id],
    )
    return json({
      building: buildings[0] ? mapBuilding(buildings[0] as Record<string, unknown>) : null,
      orders: orders.map(mapOrder),
      unread: Number(unread[0]?.count ?? 0),
      today: montevideoToday(),
      residentStatus: user.residentStatus,
    })
  }
  if (request.method === 'POST' && route === 'resident/orders') {
    if (user.residentStatus !== 'aprobado') return fail('Tu cuenta todavía no fue aprobada', 403)
    return createResidentOrder(user, await readBody(request))
  }
  return fail('No encontrado', 404)
}

async function slots(request: Request, user: SessionUser) {
  const url = new URL(request.url)
  const buildingId = url.searchParams.get('buildingId') ?? ''
  const service = url.searchParams.get('service') ?? ''
  const date = url.searchParams.get('date') ?? ''
  if (!(await canSeeBuilding(user, buildingId))) return fail('Edificio no encontrado', 404)
  if (service !== 'barbacoa' && service !== 'salon') return fail('Servicio inválido')
  const rows = await sql<{ time: string }>(
    `select time from orders
     where building_id = $1 and service = $2 and date = $3 and status <> 'rechazado'`,
    [buildingId, service, date],
  )
  return json({ taken: rows.map((row) => row.time), slots: TIME_SLOTS })
}

async function listNotifications(user: SessionUser) {
  if (user.role !== 'resident') return fail('Solo el vecino tiene avisos', 403)
  const rows = await sql(
    `select id, order_id, message, read_at, created_at
     from notifications where user_id = $1
     order by created_at desc`,
    [user.id],
  )
  return json({ notifications: rows })
}

async function readNotifications(user: SessionUser) {
  if (user.role !== 'resident') return fail('Solo el vecino tiene avisos', 403)
  await sql('update notifications set read_at = now() where user_id = $1 and read_at is null', [user.id])
  return json({ ok: true })
}

async function companyOrders(companyId: string) {
  const rows = await sql(
    `select o.*, b.name as building_name
     from orders o join buildings b on b.id = o.building_id
     where o.company_id = $1
     order by o.date, o.time`,
    [companyId],
  )
  return rows.map(mapOrder)
}

async function confirmOrder(companyId: string, orderId: string, employeeId: string) {
  const employees = await sql<{ id: string; name: string }>(
    'select id, name from employees where id = $1 and company_id = $2',
    [employeeId, companyId],
  )
  if (!employees[0]) return fail('Elegí un empleado de tu empresa')
  const rows = await sql<{ id: string; resident_user_id: string | null }>(
    `update orders set status = 'confirmado', employee_id = $1, employee_name = $2
     where id = $3 and company_id = $4 and status = 'pendiente'
     returning id, resident_user_id`,
    [employeeId, employees[0].name, orderId, companyId],
  )
  if (!rows[0]) return fail('Pedido no encontrado', 404)
  await notify(rows[0].resident_user_id, orderId, `Tu pedido fue confirmado. Va ${employees[0].name}.`)
  return json({ ok: true })
}

async function rejectOrder(companyId: string, orderId: string, reason: string, allowed: string[]) {
  const clean = reason.trim()
  if (!clean) return fail('Escribí un motivo corto')
  const rows = await sql<{ id: string; resident_user_id: string | null }>(
    `update orders set status = 'rechazado', rejection_reason = $1
     where id = $2 and company_id = $3 and status = any($4::text[])
     returning id, resident_user_id`,
    [clean, orderId, companyId, allowed],
  )
  if (!rows[0]) return fail('Pedido no encontrado', 404)
  await notify(rows[0].resident_user_id, orderId, `Tu pedido fue rechazado. Motivo: ${clean}`)
  return json({ ok: true })
}

async function rejectBuildingOrder(buildingId: string, orderId: string, reason: string) {
  const clean = reason.trim()
  if (!clean) return fail('Escribí un motivo corto')
  const rows = await sql<{ id: string; resident_user_id: string | null }>(
    `update orders set status = 'rechazado', rejection_reason = $1
     where id = $2 and building_id = $3 and status = 'esperando_aprobacion'
     returning id, resident_user_id`,
    [clean, orderId, buildingId],
  )
  if (!rows[0]) return fail('Pedido no encontrado', 404)
  await notify(rows[0].resident_user_id, orderId, `Tu pedido fue rechazado. Motivo: ${clean}`)
  return json({ ok: true })
}

async function markDone(companyId: string, orderId: string) {
  const rows = await sql<{ id: string; resident_user_id: string | null }>(
    `update orders set status = 'hecho'
     where id = $1 and company_id = $2 and status = 'confirmado'
     returning id, resident_user_id`,
    [orderId, companyId],
  )
  if (!rows[0]) return fail('Pedido no encontrado', 404)
  await notify(rows[0].resident_user_id, orderId, 'Tu pedido fue marcado como Hecho.')
  return json({ ok: true })
}

async function saveBuilding(companyId: string, isDemo: boolean, body: Body) {
  const name = String(body.name ?? '').trim()
  const address = String(body.address ?? '').trim()
  const priceBarbacoa = Number(body.priceBarbacoa)
  const priceSalon = Number(body.priceSalon)
  const requiresApproval = Boolean(body.requiresApproval)
  const id = String(body.id ?? '')
  if (!name || !address || !Number.isFinite(priceBarbacoa) || !Number.isFinite(priceSalon)) {
    return fail('Completá nombre, dirección y precios')
  }
  if (id) {
    const updated = await sql(
      `update buildings set name = $1, address = $2, price_barbacoa = $3, price_salon = $4, requires_approval = $5
       where id = $6 and company_id = $7 returning id`,
      [name, address, Math.round(priceBarbacoa), Math.round(priceSalon), requiresApproval, id, companyId],
    )
    if (!updated[0]) return fail('Edificio no encontrado', 404)
    return json({ id })
  }
  const newBuildingId = newId('edif')
  await sql(
    `insert into buildings (id, company_id, name, address, price_barbacoa, price_salon, requires_approval, is_demo)
     values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [newBuildingId, companyId, name, address, Math.round(priceBarbacoa), Math.round(priceSalon), requiresApproval, isDemo],
  )
  return json({ id: newBuildingId })
}

async function createAdmin(companyId: string, isDemo: boolean, body: Body) {
  const buildingId = String(body.buildingId ?? '')
  const name = String(body.name ?? '').trim()
  const email = normalizeEmail(body.email)
  const password = String(body.password ?? '')
  if (!buildingId || !name || !email || password.length < 8) {
    return fail('Completá nombre, email y una contraseña de al menos 8 caracteres')
  }
  const buildings = await sql('select id from buildings where id = $1 and company_id = $2', [buildingId, companyId])
  if (!buildings[0]) return fail('Edificio no encontrado', 404)
  if (await findUserByEmail(email, isDemo)) return fail('Ese email ya tiene una cuenta', 409)
  const id = newId('adm')
  await sql(
    `insert into users (id, email, password_hash, name, phone, role, company_id, building_id, is_demo)
     values ($1,$2,$3,$4,'','admin',$5,$6,$7)`,
    [id, email, await hashPassword(password), name, companyId, buildingId, isDemo],
  )
  return json({ id, email })
}

async function setResidentStatus(
  companyId: string,
  buildingId: string | null,
  userId: string,
  status: string,
) {
  if (status !== 'aprobado' && status !== 'rechazado') return fail('Estado inválido')
  const rows = await sql(
    `update users set resident_status = $1
     where id = $2 and role = 'resident' and company_id = $3
       and ($4::text is null or building_id = $4)
     returning id`,
    [status, userId, companyId, buildingId],
  )
  if (!rows[0]) return fail('Vecino no encontrado', 404)
  return json({ ok: true })
}

async function charges(companyId: string, buildingId: string | null) {
  const month = montevideoMonth()
  const rows = await sql(
    `select o.*, b.name as building_name
     from orders o join buildings b on b.id = o.building_id
     where o.company_id = $1 and o.status = 'hecho' and to_char(o.date, 'YYYY-MM') = $2
       and ($3::text is null or o.building_id = $3)
     order by o.date, b.name`,
    [companyId, month, buildingId && buildingId !== 'todos' ? buildingId : null],
  )
  const orders = rows.map(mapOrder)
  return json({ orders, total: orders.reduce((sum, order) => sum + order.price, 0), month })
}

async function createResidentOrder(user: SessionUser, body: Body) {
  const service = String(body.service ?? '')
  const date = String(body.date ?? '')
  const time = String(body.time ?? '')
  if (!user.buildingId || !user.companyId || !user.apartment) return fail('Cuenta incompleta', 403)
  return insertOrder({
    companyId: user.companyId,
    buildingId: user.buildingId,
    residentUserId: user.id,
    apartment: user.apartment,
    neighborName: user.name,
    phone: user.phone,
    service,
    date,
    time,
    source: 'vecino',
    forcePending: false,
  })
}

async function createAdminOrder(companyId: string, buildingId: string, body: Body) {
  return insertOrder({
    companyId,
    buildingId,
    residentUserId: null,
    apartment: String(body.apartment ?? '').trim(),
    neighborName: String(body.neighborName ?? '').trim(),
    phone: '',
    service: String(body.service ?? ''),
    date: String(body.date ?? ''),
    time: String(body.time ?? ''),
    source: 'administracion',
    forcePending: true,
  })
}

async function insertOrder(input: {
  companyId: string
  buildingId: string
  residentUserId: string | null
  apartment: string
  neighborName: string
  phone: string
  service: string
  date: string
  time: string
  source: string
  forcePending: boolean
}) {
  if (!input.apartment || !input.neighborName) return fail('Completá apartamento y nombre')
  if (input.service !== 'barbacoa' && input.service !== 'salon') return fail('Servicio inválido')
  if (!TIME_SLOTS.includes(input.time)) return fail('Horario inválido')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return fail('Fecha inválida')
  const today = montevideoToday()
  if (input.date < today || input.date > addDays(today, 13)) return fail('Elegí un día de las próximas dos semanas')

  return withTransaction(async (query) => {
    const buildings = await query<{
      price_barbacoa: number
      price_salon: number
      requires_approval: boolean
    }>('select price_barbacoa, price_salon, requires_approval from buildings where id = $1 and company_id = $2', [
      input.buildingId,
      input.companyId,
    ])
    const building = buildings[0]
    if (!building) return fail('Edificio no encontrado', 404)
    const taken = await query(
      `select id from orders
       where building_id = $1 and service = $2 and date = $3 and time = $4 and status <> 'rechazado'`,
      [input.buildingId, input.service, input.date, input.time],
    )
    if (taken[0]) return fail('Ese horario ya está ocupado', 409)
    const price = input.service === 'barbacoa' ? building.price_barbacoa : building.price_salon
    const status =
      !input.forcePending && input.source === 'vecino' && building.requires_approval
        ? 'esperando_aprobacion'
        : 'pendiente'
    const id = newId('ped')
    await query(
      `insert into orders (
        id, company_id, building_id, resident_user_id, apartment, neighbor_name, phone,
        service, date, time, price, status, source
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        id,
        input.companyId,
        input.buildingId,
        input.residentUserId,
        input.apartment,
        input.neighborName,
        input.phone,
        input.service,
        input.date,
        input.time,
        price,
        status,
        input.source,
      ],
    )
    return json({ id, status, price })
  })
}

async function canSeeBuilding(user: SessionUser, buildingId: string) {
  if (user.role === 'resident' || user.role === 'admin') return user.buildingId === buildingId
  if (user.role === 'company') {
    const rows = await sql('select id from buildings where id = $1 and company_id = $2', [buildingId, user.companyId])
    return Boolean(rows[0])
  }
  return false
}

async function notify(userId: string | null, orderId: string, message: string) {
  if (!userId) return
  await sql('insert into notifications (id, user_id, order_id, message) values ($1, $2, $3, $4)', [
    newId('aviso'),
    userId,
    orderId,
    message,
  ])
}

async function withSession(request: Request, userId: string) {
  const token = await createSession(userId)
  const user = await findUserById(userId)
  return json({ user: user ? publicUser(user) : null }, 200, { 'set-cookie': sessionCookie(token, request) })
}

async function findUserById(id: string): Promise<SessionUser | null> {
  const rows = await sql<{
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
  }>(
    `select u.id, u.email, u.name, u.phone, u.role, u.company_id, u.building_id, u.apartment,
            u.resident_status, u.is_demo, c.status as company_status, c.name as company_name
     from users u left join companies c on c.id = u.company_id
     where u.id = $1`,
    [id],
  )
  const row = rows[0]
  if (!row) return null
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

function mapBuilding(row: Record<string, unknown>) {
  return {
    id: row.id,
    companyId: row.company_id,
    name: row.name,
    address: row.address,
    priceBarbacoa: Number(row.price_barbacoa),
    priceSalon: Number(row.price_salon),
    requiresApproval: Boolean(row.requires_approval),
  }
}

function mapOrder(row: Record<string, unknown>) {
  const date = row.date instanceof Date ? row.date.toISOString().slice(0, 10) : String(row.date).slice(0, 10)
  return {
    id: row.id,
    buildingId: row.building_id,
    buildingName: row.building_name,
    apartment: row.apartment,
    neighborName: row.neighbor_name,
    phone: row.phone,
    service: row.service,
    date,
    time: row.time,
    price: Number(row.price),
    status: row.status,
    employeeName: row.employee_name,
    rejectionReason: row.rejection_reason,
    source: row.source,
  }
}

async function readBody(request: Request): Promise<Body> {
  try {
    return (await request.json()) as Body
  } catch {
    return {}
  }
}

function normalizeEmail(value: unknown): string {
  return String(value ?? '').trim().toLowerCase()
}
