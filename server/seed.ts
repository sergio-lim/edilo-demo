import { sqlOpen as sql } from './db'
import { hashPassword, newId } from './password'
import { addDays, montevideoToday } from './time'

const DEMO_PASSWORD_HASH_NOTE = 'demo-login-does-not-use-this-password'

export async function seedIfNeeded(): Promise<void> {
  const existing = await sql<{ id: string }>(
    "select id from companies where is_demo = true limit 1",
  )
  if (existing.length > 0) return
  await seedDemo()
}

export async function resetDemo(): Promise<void> {
  await sql('delete from notifications where user_id in (select id from users where is_demo = true)')
  await sql('delete from sessions where user_id in (select id from users where is_demo = true)')
  await sql('delete from orders where company_id in (select id from companies where is_demo = true)')
  await sql('delete from employees where company_id in (select id from companies where is_demo = true)')
  await sql('delete from users where is_demo = true')
  await sql('delete from buildings where is_demo = true')
  await sql('delete from companies where is_demo = true')
  await seedDemo()
}

async function seedDemo(): Promise<void> {
  const passwordHash = await hashPassword(`${DEMO_PASSWORD_HASH_NOTE}-${newId('pw')}`)
  const today = montevideoToday()
  const companyA = 'demo-company-este'
  const companyB = 'demo-company-sur'
  const buildingPocitos = 'demo-rambla-pocitos'
  const buildingRodo = 'demo-torre-parque-rodo'
  const buildingSur = 'demo-edificio-sur'

  await sql(
    `insert into companies (id, name, email, phone, status, is_demo)
     values
      ($1, 'Limpieza del Este', 'empresa.demo@edilo.test', '099 000 101', 'activa', true),
      ($2, 'Limpieza del Sur', 'empresa.sur@edilo.test', '099 000 202', 'activa', true)`,
    [companyA, companyB],
  )

  await sql(
    `insert into buildings (id, company_id, name, address, price_barbacoa, price_salon, requires_approval, is_demo)
     values
      ($1, $2, 'Edificio Rambla Pocitos', 'Rambla Rep. del Perú 1245', 1800, 2500, true, true),
      ($3, $2, 'Torre Parque Rodó', 'Bv. Artigas 412', 1500, 2200, false, true),
      ($4, $5, 'Edificio del Sur', 'Av. Rivera 900', 1600, 2300, false, true)`,
    [buildingPocitos, companyA, buildingRodo, buildingSur, companyB],
  )

  const users = [
    ['demo-owner', 'dueno.demo@edilo.test', 'Dueño Demo', '099 000 100', 'owner', null, null, null, null],
    ['demo-company', 'empresa.demo@edilo.test', 'Empresa Demo', '099 000 101', 'company', companyA, null, null, null],
    ['demo-company-sur', 'empresa.sur@edilo.test', 'Empresa Sur', '099 000 202', 'company', companyB, null, null, null],
    ['demo-admin', 'admin.pocitos@edilo.test', 'Admin Pocitos', '099 000 110', 'admin', companyA, buildingPocitos, null, null],
    ['demo-resident', 'vecino.pocitos@edilo.test', 'Martín Demo', '099 000 111', 'resident', companyA, buildingPocitos, '502', 'aprobado'],
    ['demo-resident-pending', 'vecino.pendiente@edilo.test', 'Lucía Pendiente', '099 000 112', 'resident', companyA, buildingPocitos, '210', 'pendiente'],
    ['demo-resident-rodo', 'vecino.rodo@edilo.test', 'Valentina Demo', '099 000 113', 'resident', companyA, buildingRodo, '304', 'aprobado'],
  ] as const

  for (const user of users) {
    await sql(
      `insert into users (id, email, password_hash, name, phone, role, company_id, building_id, apartment, resident_status, is_demo)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true)`,
      [user[0], user[1], passwordHash, user[2], user[3], user[4], user[5], user[6], user[7], user[8]],
    )
  }

  await sql(
    `insert into employees (id, company_id, name, phone) values
      ('demo-emp-1', $1, 'María Gómez', '099 000 121'),
      ('demo-emp-2', $1, 'Carlos Méndez', '099 000 122'),
      ('demo-emp-3', $2, 'Lucía Pereira', '099 000 221')`,
    [companyA, companyB],
  )

  const orders = [
    ['demo-order-1', companyA, buildingPocitos, 'demo-resident', '502', 'Martín Demo', '099 000 111', 'barbacoa', addDays(today, 2), '20:00', 1800, 'esperando_aprobacion', null, null],
    ['demo-order-2', companyA, buildingRodo, 'demo-resident-rodo', '304', 'Valentina Demo', '099 000 113', 'salon', addDays(today, 3), '18:00', 2200, 'pendiente', null, null],
    ['demo-order-3', companyA, buildingPocitos, null, '801', 'Jorge Demo', '099 000 114', 'salon', addDays(today, 4), '22:00', 2500, 'pendiente', null, null],
    ['demo-order-4', companyA, buildingPocitos, null, '210', 'Sofía Demo', '099 000 115', 'barbacoa', addDays(today, 5), '21:00', 1800, 'confirmado', 'demo-emp-1', 'María Gómez'],
    ['demo-order-5', companyA, buildingPocitos, null, '301', 'Lucía Demo', '099 000 116', 'salon', today, '16:00', 2500, 'hecho', 'demo-emp-2', 'Carlos Méndez'],
    ['demo-order-6', companyA, buildingRodo, null, '1102', 'Andrés Demo', '099 000 117', 'barbacoa', addDays(today, 1), '20:00', 1500, 'hecho', 'demo-emp-1', 'María Gómez'],
    ['demo-order-sur', companyB, buildingSur, null, '101', 'Vecino Sur', '099 000 203', 'salon', addDays(today, 2), '18:00', 2300, 'pendiente', null, null],
  ] as const

  for (const order of orders) {
    await sql(
      `insert into orders (
        id, company_id, building_id, resident_user_id, apartment, neighbor_name, phone,
        service, date, time, price, status, employee_id, employee_name, source
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'vecino')`,
      [...order],
    )
  }
}
