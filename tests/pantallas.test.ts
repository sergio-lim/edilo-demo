import { beforeAll, describe, expect, it } from 'vitest'
import { hashPassword } from '../server/password'
import { sql } from '../server/db'
import { addDays, todayInZone } from '../server/tiempo'
import { call, resetTestDb } from './helpers'

describe('pantallas de gestión', () => {
  let cookieEmpresa = ''
  let cookieAdmin = ''
  let edificioA = ''
  let edificioB = ''
  let trabajadorId = ''

  beforeAll(async () => {
    await resetTestDb()
    const plan = await sql<{ id: string }>("select id from plan where codigo = 'premium'")
    const empresa = await sql<{ id: string }>(
      `insert into empresa (nombre, email, telefono, plan_id, estado) values ('Este', 'e@edilo.test', '099', $1, 'activa') returning id`,
      [plan[0].id],
    )
    await sql('insert into configuracion_empresa (empresa_id) values ($1)', [empresa[0].id])
    await sql('insert into marca_empresa (empresa_id) values ($1)', [empresa[0].id])
    await sql(
      `insert into usuario (email, password_hash, nombre, rol, empresa_id) values ('e@edilo.test', $1, 'Admin', 'admin_empresa', $2)`,
      [await hashPassword('clave-segura'), empresa[0].id],
    )
    const login = await call('POST', 'auth/login', { body: { email: 'e@edilo.test', password: 'clave-segura' }, ip: '203.0.113.80' })
    cookieEmpresa = login.cookie ?? ''
    const a = await call('POST', 'edificios', { cookie: cookieEmpresa, body: { nombre: 'Uno', direccion: 'A' } })
    const b = await call('POST', 'edificios', { cookie: cookieEmpresa, body: { nombre: 'Dos', direccion: 'B' } })
    edificioA = String(a.data.id)
    edificioB = String(b.data.id)
    const servicio = await call('POST', 'servicios', {
      cookie: cookieEmpresa,
      body: { nombre: 'Limpieza', duracionMinutos: 120, precioBase: '1500', tipoPrecio: 'fijo', formaCobro: 'apartamento', capacidad: 1 },
    })
    const worker = await call('POST', 'trabajadores', {
      cookie: cookieEmpresa,
      body: { nombre: 'María', telefono: '099', servicioIds: [servicio.data.id] },
    })
    trabajadorId = String(worker.data.id)
    await call('POST', 'admins-edificio', {
      cookie: cookieEmpresa,
      body: { edificioId: edificioA, nombre: 'Admin edificio', email: 'adm@edilo.test', password: 'clave-segura' },
    })
    const adminLogin = await call('POST', 'auth/login', { body: { email: 'adm@edilo.test', password: 'clave-segura' }, ip: '203.0.113.81' })
    cookieAdmin = adminLogin.cookie ?? ''
  })

  it('filtra solicitudes por edificio, servicio, fechas y trabajador', async () => {
    const todas = await call('GET', 'solicitudes', { cookie: cookieEmpresa })
    expect(todas.status).toBe(200)
    const porEdificio = await call('GET', `solicitudes?edificioId=${edificioA}`, { cookie: cookieEmpresa })
    expect(porEdificio.status).toBe(200)
    const porTrabajador = await call('GET', `solicitudes?trabajadorId=${trabajadorId}`, { cookie: cookieEmpresa })
    expect(porTrabajador.status).toBe(200)
    const sinAsignar = await call('GET', 'solicitudes?trabajadorId=sin', { cookie: cookieEmpresa })
    expect(sinAsignar.status).toBe(200)
    const hoy = todayInZone('America/Montevideo')
    const rango = await call('GET', `solicitudes?desde=${hoy}&hasta=${addDays(hoy, 7)}`, { cookie: cookieEmpresa })
    expect(rango.status).toBe(200)
  })

  it('cierra el mes del edificio elegido y no el primero de la lista', async () => {
    const periodo = '2026-11'
    const cierre = await call('POST', 'cierres', { cookie: cookieEmpresa, body: { edificioId: edificioB, periodo } })
    expect(cierre.status).toBe(200)
    const cierres = await call('GET', `cierres?edificioId=${edificioB}`, { cookie: cookieEmpresa })
    expect((cierres.data.cierres as { edificio_id: string }[]).some((item) => item.edificio_id === edificioB)).toBe(true)
    const otro = await call('GET', `cierres?edificioId=${edificioA}`, { cookie: cookieEmpresa })
    expect((otro.data.cierres as unknown[]).length).toBe(0)
    const reporte = await call('GET', `reportes?desde=2026-11-01&hasta=2026-11-30&edificioId=${edificioA}`, { cookie: cookieAdmin })
    const ajeno = await call('GET', `reportes?desde=2026-11-01&hasta=2026-11-30&edificioId=${edificioB}`, { cookie: cookieAdmin })
    expect(ajeno.status).toBe(404)
    expect(reporte.status).toBe(200)
  })

  it('guarda los plazos de la empresa', async () => {
    const saved = await call('POST', 'configuracion', {
      cookie: cookieEmpresa,
      body: { zonaHoraria: 'America/Montevideo', horasReserva: 12, horasPropuesta: 12, horasCancelacion: 6, anticipacion: 1, horizonte: 20, recordatorio: 12 },
    })
    expect(saved.status).toBe(200)
    const config = await call('GET', 'configuracion', { cookie: cookieEmpresa })
    expect(Number((config.data.config as { horas_reserva_pendiente: number }).horas_reserva_pendiente)).toBe(12)
  })
})
