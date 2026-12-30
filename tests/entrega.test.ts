import { beforeAll, describe, expect, it } from 'vitest'
import { hashPassword } from '../server/password'
import { sql } from '../server/db'
import { addDays, todayInZone, zonedLocalToUtc } from '../server/tiempo'
import { call, resetTestDb } from './helpers'

const ZONE = 'America/Montevideo'

type World = {
  empresaA: string
  empresaB: string
  edificioA: string
  edificioB: string
  servicioA: string
  servicioPresupuesto: string
  aptA: string
  aptB: string
  residenteA: string
  residenteB: string
  cookieEmpresaA: string
  cookieEmpresaB: string
  cookieResA: string
  cookieResB: string
  cookieAdmin: string
  cookieSuper: string
}

let world: World

async function login(email: string, ip: string) {
  const result = await call('POST', 'auth/login', { body: { email, password: 'clave-segura' }, ip })
  expect(result.status).toBe(200)
  return result.cookie ?? ''
}

function slot(days: number, hour: string) {
  const fecha = addDays(todayInZone(ZONE), days)
  return zonedLocalToUtc(fecha, hour, ZONE).toISOString()
}

describe('pruebas de entrega', () => {
  beforeAll(async () => {
    await resetTestDb()
    await call('POST', 'auth/setup-superadmin', {
      body: { nombre: 'Super', email: 'super@edilo.test', password: 'clave-segura' },
      ip: '198.51.100.1',
    })
    const cookieSuper = await login('super@edilo.test', '198.51.100.2')
    const created = await call('POST', 'super/empresas', {
      cookie: cookieSuper,
      body: { nombre: 'Empresa A', email: 'a@edilo.test', password: 'clave-segura', adminNombre: 'Admin A', plan: 'premium' },
    })
    expect(created.status).toBe(200)
    await call('POST', 'super/empresas', {
      cookie: cookieSuper,
      body: { nombre: 'Empresa B', email: 'b@edilo.test', password: 'clave-segura', adminNombre: 'Admin B', plan: 'estandar' },
    })
    await sql(`update empresa set estado = 'activa'`)

    const cookieEmpresaA = await login('a@edilo.test', '198.51.100.3')
    const cookieEmpresaB = await login('b@edilo.test', '198.51.100.4')
    const edificioA = await call('POST', 'edificios', {
      cookie: cookieEmpresaA,
      body: { nombre: 'Torre A', direccion: 'Calle 1' },
    })
    const edificioB = await call('POST', 'edificios', {
      cookie: cookieEmpresaB,
      body: { nombre: 'Torre B', direccion: 'Calle 2' },
    })
    const aptA = await call('POST', 'apartamentos', {
      cookie: cookieEmpresaA,
      body: { edificioId: edificioA.data.id, numero: '101' },
    })
    const aptB = await call('POST', 'apartamentos', {
      cookie: cookieEmpresaA,
      body: { edificioId: edificioA.data.id, numero: '102' },
    })
    const servicio = await call('POST', 'servicios', {
      cookie: cookieEmpresaA,
      body: { nombre: 'Limpieza', duracionMinutos: 120, precioBase: '1500', tipoPrecio: 'fijo', formaCobro: 'apartamento', capacidad: 1 },
    })
    const presupuesto = await call('POST', 'servicios', {
      cookie: cookieEmpresaA,
      body: { nombre: 'Reparación', duracionMinutos: 60, tipoPrecio: 'presupuesto', formaCobro: 'administracion', capacidad: 1 },
    })
    const franjas = Array.from({ length: 7 }, (_, dia) => ({ dia, desde: '08:00', hasta: '22:00' }))
    await call('POST', 'horarios', { cookie: cookieEmpresaA, body: { servicioId: servicio.data.id, franjas } })
    await call('POST', 'horarios', { cookie: cookieEmpresaA, body: { servicioId: presupuesto.data.id, franjas } })

    const edificios = await call('GET', 'edificios', { cookie: cookieEmpresaA })
    const token = String((edificios.data.edificios as { token: string }[])[0].token)
    await call('POST', 'auth/registro', {
      body: { token, nombre: 'Ana', email: 'ana@edilo.test', password: 'clave-segura', apartamentoId: aptA.data.id, telefono: '099111' },
      ip: '198.51.100.5',
    })
    await call('POST', 'auth/registro', {
      body: { token, nombre: 'Beto', email: 'beto@edilo.test', password: 'clave-segura', apartamentoId: aptB.data.id, telefono: '099222' },
      ip: '198.51.100.6',
    })
    const detalle = await call('GET', `edificios/${edificioA.data.id}`, { cookie: cookieEmpresaA })
    for (const residente of detalle.data.residentes as { id: string }[]) {
      await call('POST', 'residentes/estado', {
        cookie: cookieEmpresaA,
        body: { membresiaId: residente.id, estado: 'aprobada' },
      })
    }
    await call('POST', 'admins-edificio', {
      cookie: cookieEmpresaA,
      body: { edificioId: edificioA.data.id, nombre: 'Admin edificio', email: 'admin@edilo.test', password: 'clave-segura' },
    })
    await call('POST', 'trabajadores', {
      cookie: cookieEmpresaA,
      body: { nombre: 'María', telefono: '099333', servicioIds: [servicio.data.id] },
    })

    world = {
      empresaA: String(created.data.id),
      empresaB: '',
      edificioA: String(edificioA.data.id),
      edificioB: String(edificioB.data.id),
      servicioA: String(servicio.data.id),
      servicioPresupuesto: String(presupuesto.data.id),
      aptA: String(aptA.data.id),
      aptB: String(aptB.data.id),
      residenteA: '',
      residenteB: '',
      cookieEmpresaA,
      cookieEmpresaB,
      cookieResA: await login('ana@edilo.test', '198.51.100.7'),
      cookieResB: await login('beto@edilo.test', '198.51.100.8'),
      cookieAdmin: await login('admin@edilo.test', '198.51.100.9'),
      cookieSuper,
    }
  })

  it('E1 deja una empresa operando sin tocar código', async () => {
    const edificios = await call('GET', 'edificios', { cookie: world.cookieEmpresaA })
    expect(edificios.status).toBe(200)
    expect((edificios.data.edificios as unknown[]).length).toBe(1)
    const servicios = await call('GET', `servicios-edificio?edificioId=${world.edificioA}`, { cookie: world.cookieResA })
    expect((servicios.data.servicios as unknown[]).length).toBeGreaterThan(0)
  })

  it('E2 solicita, confirma, asigna, ejecuta y finaliza con un cargo', async () => {
    const created = await call('POST', 'solicitudes', {
      cookie: world.cookieResA,
      body: { edificioId: world.edificioA, servicioId: world.servicioA, inicio: slot(3, '10:00') },
    })
    expect(created.status).toBe(200)
    const id = String((created.data.solicitud as { id: string }).id)
    expect((created.data.solicitud as { estado: string }).estado).toBe('pendiente_confirmacion')
    expect((await call('POST', `solicitudes/${id}/accion`, { cookie: world.cookieEmpresaA, body: { accion: 'confirmar' } })).status).toBe(200)
    const team = await call('GET', 'trabajadores', { cookie: world.cookieEmpresaA })
    const trabajadorId = String((team.data.trabajadores as { id: string }[])[0].id)
    expect((await call('POST', `solicitudes/${id}/accion`, { cookie: world.cookieEmpresaA, body: { accion: 'asignar', trabajadorId } })).status).toBe(200)
    expect((await call('POST', `solicitudes/${id}/accion`, { cookie: world.cookieEmpresaA, body: { accion: 'iniciar' } })).status).toBe(200)
    await sql(`update solicitud set inicio_en = now() - interval '1 hour', fin_en = now() + interval '1 hour' where id = $1`, [id])
    expect((await call('POST', `solicitudes/${id}/accion`, { cookie: world.cookieEmpresaA, body: { accion: 'finalizar', realizadoEn: new Date().toISOString() } })).status).toBe(200)
    const again = await call('POST', `solicitudes/${id}/accion`, { cookie: world.cookieEmpresaA, body: { accion: 'finalizar' } })
    expect(again.status).toBe(400)
    const cargos = await sql<{ count: string }>('select count(*)::text as count from cargo where solicitud_id = $1', [id])
    expect(cargos[0].count).toBe('1')
    const detail = await call('GET', `solicitudes/${id}`, { cookie: world.cookieResA })
    expect((detail.data.historial as unknown[]).length).toBeGreaterThan(3)
  })

  it('E3 solo un residente obtiene el último turno', async () => {
    const inicio = slot(4, '12:00')
    const [one, two] = await Promise.all([
      call('POST', 'solicitudes', { cookie: world.cookieResA, body: { edificioId: world.edificioA, servicioId: world.servicioA, inicio } }),
      call('POST', 'solicitudes', { cookie: world.cookieResB, body: { edificioId: world.edificioA, servicioId: world.servicioA, inicio } }),
    ])
    const statuses = [one.status, two.status].sort()
    expect(statuses).toEqual([200, 409])
    const loser = one.status === 409 ? one : two
    expect(String(loser.data.error)).toContain('Ese horario se acaba de ocupar')
  })

  it('E4 acepta una propuesta y vence otra', async () => {
    const first = await call('POST', 'solicitudes', {
      cookie: world.cookieResA,
      body: { edificioId: world.edificioA, servicioId: world.servicioA, inicio: slot(5, '10:00') },
    })
    const id = String((first.data.solicitud as { id: string }).id)
    const proposed = slot(6, '16:00')
    expect((await call('POST', `solicitudes/${id}/accion`, {
      cookie: world.cookieEmpresaA,
      body: { accion: 'proponer', inicio: proposed, mensaje: 'Otro horario' },
    })).status).toBe(200)
    const accepted = await call('POST', `solicitudes/${id}/accion`, { cookie: world.cookieResA, body: { accion: 'aceptar_propuesta' } })
    expect(accepted.status).toBe(200)
    expect((accepted.data.solicitud as { estado: string }).estado).toBe('confirmada')

    const second = await call('POST', 'solicitudes', {
      cookie: world.cookieResB,
      body: { edificioId: world.edificioA, servicioId: world.servicioA, inicio: slot(5, '14:00') },
    })
    const id2 = String((second.data.solicitud as { id: string }).id)
    await call('POST', `solicitudes/${id2}/accion`, {
      cookie: world.cookieEmpresaA,
      body: { accion: 'proponer', inicio: slot(6, '18:00'), mensaje: 'Otro' },
    })
    await sql(`update propuesta_cambio set vence_en = now() - interval '1 minute' where solicitud_id = $1`, [id2])
    await sql(`update solicitud set reserva_vence_en = now() - interval '1 minute' where id = $1`, [id2])
    const expired = await call('GET', `solicitudes/${id2}`, { cookie: world.cookieResB })
    expect((expired.data.solicitud as { estado: string }).estado).toBe('vencida')
  })

  it('E5 aprueba un presupuesto y genera un solo cargo', async () => {
    const created = await call('POST', 'solicitudes', {
      cookie: world.cookieResA,
      body: { edificioId: world.edificioA, servicioId: world.servicioPresupuesto, inicio: slot(7, '09:00') },
    })
    expect((created.data.solicitud as { estado: string }).estado).toBe('pendiente_presupuesto')
    const id = String((created.data.solicitud as { id: string }).id)
    await call('POST', `solicitudes/${id}/accion`, {
      cookie: world.cookieEmpresaA,
      body: { accion: 'cargar_presupuesto', importe: '6400', detalle: 'Cambio de sello' },
    })
    const accepted = await call('POST', `solicitudes/${id}/accion`, { cookie: world.cookieResA, body: { accion: 'aceptar_presupuesto' } })
    expect((accepted.data.solicitud as { estado: string }).estado).toBe('pendiente_confirmacion')
    await call('POST', `solicitudes/${id}/accion`, { cookie: world.cookieEmpresaA, body: { accion: 'confirmar' } })
    const team = await call('GET', 'trabajadores', { cookie: world.cookieEmpresaA })
    await sql(`update trabajador_servicio set servicio_id = servicio_id where trabajador_id = $1`, [(team.data.trabajadores as { id: string }[])[0].id])
    await sql(
      `insert into trabajador_servicio (trabajador_id, servicio_id, empresa_id)
       select $1, servicio_id, empresa_id from solicitud where id = $2
       on conflict do nothing`,
      [(team.data.trabajadores as { id: string }[])[0].id, id],
    )
    await call('POST', `solicitudes/${id}/accion`, { cookie: world.cookieEmpresaA, body: { accion: 'asignar', trabajadorId: (team.data.trabajadores as { id: string }[])[0].id } })
    await sql(`update solicitud set inicio_en = now() - interval '1 hour', fin_en = now() + interval '1 hour' where id = $1`, [id])
    await call('POST', `solicitudes/${id}/accion`, { cookie: world.cookieEmpresaA, body: { accion: 'finalizar', realizadoEn: new Date().toISOString() } })
    const cargos = await sql<{ importe: string }>('select importe from cargo where solicitud_id = $1', [id])
    expect(cargos).toHaveLength(1)
    expect(Number(cargos[0].importe)).toBe(6400)
  })

  it('E6 cancela dentro y fuera del plazo', async () => {
    const early = await call('POST', 'solicitudes', {
      cookie: world.cookieResA,
      body: { edificioId: world.edificioA, servicioId: world.servicioA, inicio: slot(8, '10:00') },
    })
    const earlyId = String((early.data.solicitud as { id: string }).id)
    await call('POST', `solicitudes/${earlyId}/accion`, { cookie: world.cookieEmpresaA, body: { accion: 'confirmar' } })
    const cancelled = await call('POST', `solicitudes/${earlyId}/accion`, {
      cookie: world.cookieResA,
      body: { accion: 'cancelar', motivo: 'Ya no lo necesito' },
    })
    expect((cancelled.data.solicitud as { estado: string; cancelacion_tardia: boolean }).cancelacion_tardia).toBe(false)

    const late = await call('POST', 'solicitudes', {
      cookie: world.cookieResB,
      body: { edificioId: world.edificioA, servicioId: world.servicioA, inicio: slot(2, '18:00') },
    })
    const lateId = String((late.data.solicitud as { id: string }).id)
    await call('POST', `solicitudes/${lateId}/accion`, { cookie: world.cookieEmpresaA, body: { accion: 'confirmar' } })
    await sql(`update solicitud set inicio_en = now() + interval '2 hours', fin_en = now() + interval '4 hours' where id = $1`, [lateId])
    const lateCancel = await call('POST', `solicitudes/${lateId}/accion`, {
      cookie: world.cookieResB,
      body: { accion: 'cancelar', motivo: 'Imprevisto' },
    })
    expect((lateCancel.data.solicitud as { cancelacion_tardia: boolean }).cancelacion_tardia).toBe(true)
    const charge = await call('POST', `solicitudes/${lateId}/accion`, {
      cookie: world.cookieEmpresaA,
      body: { accion: 'cargo_extra', importe: '1500' },
    })
    expect(charge.status).toBe(200)
  })

  it('E7 exporta los gastos comunes del mes', async () => {
    const periodo = todayInZone(ZONE).slice(0, 7)
    const cargos = await sql<{ id: string }>(`select id from cargo where empresa_id = $1 and estado = 'pendiente'`, [world.empresaA])
    for (const cargo of cargos) {
      await call('POST', 'cargos/accion', { cookie: world.cookieEmpresaA, body: { cargoId: cargo.id, accion: 'aprobar' } })
    }
    const exported = await fetchExport(world.cookieEmpresaA, periodo)
    expect(exported.status).toBe(200)
    expect(exported.text).toContain('edificio')
    expect(exported.text).toContain('apartamento')
    expect(exported.text.includes('particular')).toBe(false)
  })

  it('E8 una empresa no accede a datos de otra', async () => {
    const other = await call('GET', `edificios/${world.edificioA}`, { cookie: world.cookieEmpresaB })
    expect(other.status).toBe(404)
    const ana = await sql<{ id: string }>(`select id from usuario where email = 'ana@edilo.test'`)
    const solicitud = await sql<{ id: string }>(
      'select id from solicitud where solicitante_usuario_id = $1 limit 1',
      [ana[0].id],
    )
    const peek = await call('GET', `solicitudes/${solicitud[0].id}`, { cookie: world.cookieEmpresaB })
    expect(peek.status).toBe(404)
    const residentPeek = await call('GET', `solicitudes/${solicitud[0].id}`, { cookie: world.cookieResB })
    expect([403, 404]).toContain(residentPeek.status)
    const pending = await call('POST', 'auth/registro', {
      body: {
        token: String(((await call('GET', 'edificios', { cookie: world.cookieEmpresaA })).data.edificios as { token: string }[])[0].token),
        nombre: 'Pendiente',
        email: 'pendiente@edilo.test',
        password: 'clave-segura',
        apartamentoId: world.aptA,
      },
      ip: '198.51.100.20',
    })
    expect(pending.status).toBe(200)
    const cookiePending = pending.cookie ?? ''
    const blocked = await call('POST', 'solicitudes', {
      cookie: cookiePending,
      body: { edificioId: world.edificioA, servicioId: world.servicioA, inicio: slot(9, '10:00') },
    })
    expect(blocked.status).toBe(403)
    expect(String(blocked.data.error)).toContain('no fue aprobado')
  })
})

async function fetchExport(cookie: string, periodo: string) {
  const { handleApi } = await import('../server/api')
  const response = await handleApi(
    new Request(`http://127.0.0.1:5173/api/exportar?periodo=${periodo}&formato=csv`, {
      headers: { cookie, origin: 'http://127.0.0.1:5173' },
    }),
    ['exportar'],
  )
  return { status: response.status, text: await response.text() }
}
