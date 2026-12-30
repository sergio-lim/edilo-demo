import { beforeAll, describe, expect, it } from 'vitest'
import { hashPassword } from '../server/password'
import { sql } from '../server/db'
import { addDays, formatoPedido, todayInZone, zonedLocalToUtc } from '../server/tiempo'
import { telefonoWhatsapp } from '../server/solicitudes'
import { call, resetTestDb } from './helpers'

const ZONE = 'America/Montevideo'

describe('correcciones de la ronda', () => {
  let cookieEmpresa = ''
  let cookieAdmin = ''
  let cookieRes = ''
  let edificioCal = ''
  let edificioSol = ''
  let edificioAdmin = ''
  let servicio = ''
  let aptCal = ''
  let trabajador = ''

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
    cookieEmpresa = (await call('POST', 'auth/login', { body: { email: 'e@edilo.test', password: 'clave-segura' }, ip: '203.0.113.90' })).cookie ?? ''
    edificioCal = String((await call('POST', 'edificios', { cookie: cookieEmpresa, body: { nombre: 'Calendario', direccion: 'A', modalidad: 'calendario', quienPide: 'residentes' } })).data.id)
    edificioSol = String((await call('POST', 'edificios', { cookie: cookieEmpresa, body: { nombre: 'Solicitud', direccion: 'B', modalidad: 'solicitud', quienPide: 'residentes' } })).data.id)
    edificioAdmin = String((await call('POST', 'edificios', { cookie: cookieEmpresa, body: { nombre: 'Solo admin', direccion: 'C', modalidad: 'calendario', quienPide: 'administracion' } })).data.id)
    aptCal = String((await call('POST', 'apartamentos', { cookie: cookieEmpresa, body: { edificioId: edificioCal, numero: '502' } })).data.id)
    await call('POST', 'apartamentos', { cookie: cookieEmpresa, body: { edificioId: edificioSol, numero: '101' } })
    await call('POST', 'apartamentos', { cookie: cookieEmpresa, body: { edificioId: edificioAdmin, numero: '201' } })
    servicio = String((await call('POST', 'servicios', {
      cookie: cookieEmpresa,
      body: { nombre: 'Limpieza de barbacoa', duracionMinutos: 120, precioBase: '1500', tipoPrecio: 'fijo', formaCobro: 'apartamento', capacidad: 2, requiereAprobacion: true, diasTrabajo: [1, 2, 3, 4, 5] },
    })).data.id)
    await call('POST', 'horarios', {
      cookie: cookieEmpresa,
      body: { servicioId: servicio, franjas: [1, 2, 3, 4, 5].map((dia) => ({ dia, desde: '08:00', hasta: '22:00' })) },
    })
    trabajador = String((await call('POST', 'trabajadores', { cookie: cookieEmpresa, body: { nombre: 'María', telefono: '099123456', servicioIds: [servicio] } })).data.id)
    const edificios = await call('GET', 'edificios', { cookie: cookieEmpresa })
    const token = String((edificios.data.edificios as { id: string; token: string }[]).find((item) => item.id === edificioCal)?.token)
    await call('POST', 'auth/registro', {
      body: { token, nombre: 'Ana', email: 'ana@edilo.test', password: 'clave-segura', apartamentoId: aptCal, telefono: '099 123 456' },
      ip: '203.0.113.91',
    })
    const detalle = await call('GET', `edificios/${edificioCal}`, { cookie: cookieEmpresa })
    const membresia = (detalle.data.residentes as { id: string }[])[0]
    await call('POST', 'residentes/estado', { cookie: cookieEmpresa, body: { membresiaId: membresia.id, estado: 'aprobada' } })
    cookieRes = (await call('POST', 'auth/login', { body: { email: 'ana@edilo.test', password: 'clave-segura' }, ip: '203.0.113.92' })).cookie ?? ''
    await call('POST', 'admins-edificio', {
      cookie: cookieEmpresa,
      body: { edificioId: edificioCal, nombre: 'Admin edificio', email: 'adm@edilo.test', password: 'clave-segura' },
    })
    cookieAdmin = (await call('POST', 'auth/login', { body: { email: 'adm@edilo.test', password: 'clave-segura' }, ip: '203.0.113.93' })).cookie ?? ''
  })

  it('muestra las 10:00 de Montevideo como 10:00', () => {
    const inicio = zonedLocalToUtc(addDays(todayInZone(ZONE), 3), '10:00', ZONE)
    expect(inicio.toISOString()).toContain('T13:00:00')
    expect(formatoPedido(inicio, ZONE)).toContain('10:00')
    expect(formatoPedido(inicio, ZONE)).not.toContain('13:00')
  })

  it('normaliza el teléfono de WhatsApp', () => {
    expect(telefonoWhatsapp('099 123 456')).toBe('59899123456')
  })

  it('no ofrece domingo si el servicio trabaja de lunes a viernes', async () => {
    let fecha = addDays(todayInZone(ZONE), 1)
    while (new Date(`${fecha}T12:00:00Z`).getUTCDay() !== 0) fecha = addDays(fecha, 1)
    const slots = await call('GET', `disponibilidad?edificioId=${edificioCal}&servicioId=${servicio}&fecha=${fecha}`, { cookie: cookieRes })
    expect(slots.status).toBe(200)
    expect((slots.data.turnos as unknown[]).length).toBe(0)
  })

  it('la administración salta la aprobación y el residente no pide donde solo pide la administración', async () => {
    const fecha = nextWeekday(2)
    const inicio = zonedLocalToUtc(fecha, '10:00', ZONE).toISOString()
    const admin = await call('POST', 'solicitudes', {
      cookie: cookieAdmin,
      body: { edificioId: edificioCal, servicioId: servicio, inicio, apartamentoId: aptCal, contactoNombre: 'Ana' },
    })
    expect(admin.status).toBe(200)
    expect((admin.data.solicitud as { estado: string }).estado).toBe('pendiente_confirmacion')

    const edificios = await call('GET', 'edificios', { cookie: cookieEmpresa })
    const tokenAdmin = String((edificios.data.edificios as { id: string; token: string }[]).find((item) => item.id === edificioAdmin)?.token)
    const aptAdmin = String(((await call('GET', `edificios/${edificioAdmin}`, { cookie: cookieEmpresa })).data.apartamentos as { id: string }[])[0].id)
    await call('POST', 'auth/registro', {
      body: { token: tokenAdmin, nombre: 'Luis', email: 'luis@edilo.test', password: 'clave-segura', apartamentoId: aptAdmin },
      ip: '203.0.113.94',
    })
    const detalle = await call('GET', `edificios/${edificioAdmin}`, { cookie: cookieEmpresa })
    await call('POST', 'residentes/estado', {
      cookie: cookieEmpresa,
      body: { membresiaId: (detalle.data.residentes as { id: string }[])[0].id, estado: 'aprobada' },
    })
    const cookieLuis = (await call('POST', 'auth/login', { body: { email: 'luis@edilo.test', password: 'clave-segura' }, ip: '203.0.113.95' })).cookie ?? ''
    const blocked = await call('POST', 'solicitudes', {
      cookie: cookieLuis,
      body: { edificioId: edificioAdmin, servicioId: servicio, inicio },
    })
    expect(blocked.status).toBe(403)
  })

  it('en modalidad solo solicitud la empresa pone la hora al confirmar', async () => {
    const fecha = nextWeekday(3)
    const created = await call('POST', 'solicitudes', {
      cookie: cookieEmpresa,
      body: { edificioId: edificioSol, servicioId: servicio, fecha, franja: 'manana', horaDefinida: false, contactoNombre: 'Vecino', origen: 'telefono' },
    })
    expect(created.status).toBe(200)
    const id = String((created.data.solicitud as { id: string }).id)
    expect((created.data.solicitud as { hora_definida: boolean }).hora_definida).toBe(false)
    if ((created.data.solicitud as { estado: string }).estado === 'pendiente_aprobacion') {
      await call('POST', `solicitudes/${id}/accion`, { cookie: cookieEmpresa, body: { accion: 'aprobar' } })
    }
    const sinHora = await call('POST', `solicitudes/${id}/accion`, { cookie: cookieEmpresa, body: { accion: 'confirmar' } })
    expect(sinHora.status).toBe(400)
    const inicio = zonedLocalToUtc(fecha, '10:00', ZONE).toISOString()
    const ok = await call('POST', `solicitudes/${id}/accion`, { cookie: cookieEmpresa, body: { accion: 'confirmar', inicio } })
    expect(ok.status).toBe(200)
    expect(formatoPedido(String((ok.data.solicitud as { inicio_en: string }).inicio_en), ZONE)).toContain('10:00')
  })

  it('no finaliza sin trabajador ni antes del día del servicio', async () => {
    const fecha = nextWeekday(1)
    const inicio = zonedLocalToUtc(fecha, '16:00', ZONE).toISOString()
    const created = await call('POST', 'solicitudes', {
      cookie: cookieRes,
      body: { edificioId: edificioCal, servicioId: servicio, inicio },
    })
    expect(created.data.error ?? created.status).toBe(200)
    const id = String((created.data.solicitud as { id: string }).id)
    await call('POST', `solicitudes/${id}/accion`, { cookie: cookieAdmin, body: { accion: 'aprobar' } })
    await call('POST', `solicitudes/${id}/accion`, { cookie: cookieEmpresa, body: { accion: 'confirmar' } })
    const sinTrabajador = await call('POST', `solicitudes/${id}/accion`, {
      cookie: cookieEmpresa,
      body: { accion: 'finalizar', realizadoEn: new Date().toISOString() },
    })
    expect(sinTrabajador.status).toBe(400)
    await call('POST', `solicitudes/${id}/accion`, { cookie: cookieEmpresa, body: { accion: 'asignar', trabajadorId: trabajador } })
    const antes = await call('POST', `solicitudes/${id}/accion`, {
      cookie: cookieEmpresa,
      body: { accion: 'finalizar', realizadoEn: new Date().toISOString() },
    })
    expect(antes.status).toBe(400)
    expect(String(antes.data.error)).toContain('antes del día')
  })

  it('el lote informa qué filas se crearon y cuáles fallaron', async () => {
    const fecha = nextWeekday(5)
    const lote = await call('POST', 'solicitudes/lote', {
      cookie: cookieAdmin,
      body: {
        filas: [
          { edificioId: edificioCal, servicioId: servicio, fecha, apartamentoId: aptCal, horaDefinida: false },
          { edificioId: edificioCal, servicioId: servicio, fecha: 'no-es-fecha', apartamentoId: aptCal },
        ],
      },
    })
    expect(lote.status).toBe(200)
    const resultados = lote.data.resultados as { ok: boolean }[]
    expect(resultados[0].ok).toBe(true)
    expect(resultados[1].ok).toBe(false)
  })
})

function nextWeekday(target: number) {
  let fecha = addDays(todayInZone(ZONE), 1)
  while (new Date(`${fecha}T12:00:00Z`).getUTCDay() !== target) fecha = addDays(fecha, 1)
  return fecha
}
