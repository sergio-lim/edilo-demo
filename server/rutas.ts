import { randomBytes } from 'node:crypto'
import { sql, withTransaction } from './db'
import { auditar } from './auditoria'
import { createSession, findUserByEmail, hashToken, publicUser, sessionCookie } from './auth'
import { csvGastos, xlsxGastos } from './exportar-cargos'
import { hashPassword } from './password'
import { assertCanCreate, assertWritable, edificiosAsignados, requireEdificio, requireEmpresa, requireRole } from './permisos'
import { clientIp, recordAttempt, tooManyAttempts } from './rate-limit'
import { condicionesDe, turnosDelDia } from './disponibilidad'
import { periodoAbierto } from './cargos'
import { actuar, correrVencimientos, crearSolicitud, telefonoWhatsapp, textoWhatsapp, vencerSiCorresponde } from './solicitudes'
import { resetDemo, seedIfNeeded } from './seed'
import { fail, HttpError, json, readBody, text } from './http'
import { addDays, formatInZone, todayInZone } from './tiempo'
import type { SessionUser } from './types'

export async function rutasAutenticadas(request: Request, path: string[], user: SessionUser): Promise<Response> {
  await seedIfNeeded()
  const route = path.join('/')
  const url = new URL(request.url)

  if (request.method === 'GET' && route === 'notificaciones') return listarAvisos(user)
  if (request.method === 'POST' && route === 'notificaciones/leer') return leerAvisos(user)
  if (request.method === 'POST' && route === 'demo/reset') return reiniciarDemo(user)
  if (request.method === 'GET' && route === 'perfil') return perfil(user)
  if (request.method === 'POST' && route === 'perfil') return guardarPerfil(request, user)

  if (request.method === 'GET' && route === 'disponibilidad') return disponibilidad(url, user)
  if (request.method === 'GET' && route === 'servicios-edificio') return serviciosDeEdificio(url, user)

  if (request.method === 'GET' && route === 'solicitudes') return listarSolicitudes(url, user)
  if (request.method === 'POST' && route === 'solicitudes') return crear(request, user)
  if (request.method === 'POST' && route === 'solicitudes/lote') return crearLote(request, user)
  if (request.method === 'GET' && route === 'reportes/trabajos') return trabajosRealizados(url, user)
  if (path[0] === 'solicitudes' && path[1] && request.method === 'GET' && path.length === 2) return detalle(user, path[1])
  if (path[0] === 'solicitudes' && path[1] && path[2] === 'accion' && request.method === 'POST') {
    return accion(request, user, path[1])
  }

  if (request.method === 'GET' && route === 'cargos') return listarCargos(url, user)
  if (request.method === 'GET' && route === 'reportes') return reportes(url, user)
  if (request.method === 'GET' && route === 'cierres' && user.rol === 'admin_edificio') {
    const ids = await edificiosAsignados(user)
    const rows = await sql(
      `select c.*, e.nombre as edificio from cierre_mensual c join edificio e on e.id = c.edificio_id
       where c.edificio_id = any($1::uuid[]) order by c.periodo desc`,
      [ids],
    )
    return json({ cierres: rows })
  }
  if (request.method === 'POST' && route === 'cargos/accion') return accionCargo(request, user)
  if (request.method === 'POST' && route === 'cierres') return cerrarMes(request, user)
  if (request.method === 'POST' && route === 'ajustes') return crearAjuste(request, user)
  if (request.method === 'GET' && route === 'exportar') return exportar(url, user)

  if (user.rol === 'residente') return rutasResidente(request, route, user)
  if (user.rol === 'admin_edificio' || user.rol === 'admin_empresa') {
    const shared = await rutasEdificio(request, route, path, user, url)
    if (shared) return shared
  }
  if (user.rol === 'admin_empresa') return rutasEmpresa(request, route, path, user, url)
  if (user.rol === 'superadmin') return rutasSuper(request, route, path, user)
  return fail('No encontrado', 404)
}

export async function rutasPublicas(request: Request, route: string): Promise<Response | null> {
  if (request.method === 'GET' && route === 'public/invitacion') return invitacionPublica(request)
  if (request.method === 'POST' && route === 'auth/registro') return registro(request)
  if (request.method === 'POST' && route === 'demo/start') return demoStart(request)
  if (request.method === 'POST' && route === 'cron/vencimientos') return cron(request)
  return null
}

async function invitacionPublica(request: Request) {
  const url = new URL(request.url)
  const codigo = text(url.searchParams.get('codigo')).toUpperCase()
  const token = text(url.searchParams.get('token'))
  const rows = await sql<{ edificio_id: string; nombre: string; direccion: string; empresa: string }>(
    `select i.edificio_id, e.nombre, e.direccion, emp.nombre as empresa
     from invitacion_edificio i
     join edificio e on e.id = i.edificio_id
     join empresa emp on emp.id = i.empresa_id
     where i.activo = true and e.activo = true
       and (($1 <> '' and i.codigo = $1) or ($2 <> '' and i.token = $2))`,
    [codigo, token],
  )
  if (!rows[0]) return fail('La invitación no es válida o fue renovada', 404)
  const apartamentos = await sql(
    `select id, torre, numero from apartamento where edificio_id = $1 and activo = true order by numero`,
    [rows[0].edificio_id],
  )
  return json({ edificio: rows[0], apartamentos })
}

async function registro(request: Request) {
  const ip = clientIp(request)
  if (await tooManyAttempts(`registro:${ip}`, 5, 60)) return fail('Demasiados intentos. Esperá unos minutos.', 429)
  await recordAttempt(`registro:${ip}`)
  const body = await readBody(request)
  const codigo = text(body.codigo).toUpperCase()
  const token = text(body.token)
  const nombre = text(body.nombre)
  const email = text(body.email).toLowerCase()
  const telefono = text(body.telefono)
  const password = String(body.password ?? '')
  const apartamentoId = text(body.apartamentoId)
  if (!nombre || !email || !apartamentoId || password.length < 8) {
    return fail('Completá nombre, correo, apartamento y una contraseña de al menos 8 caracteres')
  }
  const invitaciones = await sql<{ empresa_id: string; edificio_id: string; es_demo: boolean; estado: string }>(
    `select i.empresa_id, i.edificio_id, e.es_demo, emp.estado
     from invitacion_edificio i
     join edificio e on e.id = i.edificio_id
     join empresa emp on emp.id = i.empresa_id
     where i.activo = true and e.activo = true
       and (($1 <> '' and i.codigo = $1) or ($2 <> '' and i.token = $2))`,
    [codigo, token],
  )
  const invitacion = invitaciones[0]
  if (!invitacion) return fail('La invitación no es válida o fue renovada', 404)
  if (invitacion.estado === 'suspendida') return fail('Este edificio no está recibiendo registros', 403)
  const apt = await sql('select id from apartamento where id = $1 and edificio_id = $2 and activo = true', [
    apartamentoId,
    invitacion.edificio_id,
  ])
  if (!apt[0]) return fail('Elegí un apartamento de este edificio')

  const existing = await findUserByEmail(email, invitacion.es_demo)
  let userId = existing?.id
  if (existing) {
    if (existing.rol !== 'residente') return fail('Ese correo ya tiene una cuenta', 409)
    const { verifyPassword } = await import('./password')
    if (!(await verifyPassword(password, existing.password_hash))) {
      return fail('Ese correo ya tiene una cuenta. Ingresá con tu contraseña para sumarte a otro edificio.', 409)
    }
  } else {
    const created = await sql<{ id: string }>(
      `insert into usuario (email, password_hash, nombre, telefono, rol, es_demo)
       values ($1,$2,$3,$4,'residente',$5) returning id`,
      [email, await hashPassword(password), nombre, telefono || null, invitacion.es_demo],
    )
    userId = created[0].id
  }
  await sql(
    `insert into membresia_residente (usuario_id, empresa_id, edificio_id, apartamento_id, estado)
     values ($1,$2,$3,$4,'pendiente')
     on conflict (usuario_id, edificio_id, apartamento_id) do nothing`,
    [userId, invitacion.empresa_id, invitacion.edificio_id, apartamentoId],
  )
  const session = await createSession(userId!, invitacion.es_demo)
  const user = await sql<{ id: string }>('select id from usuario where id = $1', [userId])
  const { findUserById } = await import('./auth')
  const sessionUser = await findUserById(user[0].id)
  return json(
    { user: sessionUser ? publicUser(sessionUser) : null, pendiente: true },
    200,
    { 'set-cookie': sessionCookie(session, request) },
  )
}

async function demoStart(request: Request) {
  await seedIfNeeded()
  const body = await readBody(request)
  const perfil = text(body.perfil) || 'superadmin'
  const emails: Record<string, string> = {
    superadmin: 'dueno.demo@edilo.test',
    admin_empresa: 'empresa.demo@edilo.test',
    admin_empresa_sur: 'empresa.sur@edilo.test',
    admin_edificio: 'admin.pocitos@edilo.test',
    residente: 'vecino.pocitos@edilo.test',
    residente_pendiente: 'vecino.pendiente@edilo.test',
  }
  const email = emails[perfil]
  if (!email) return fail('Perfil de demo inválido')
  const user = await findUserByEmail(email, true)
  if (!user) return fail('El modo demo no está listo', 500)
  const token = await createSession(user.id, true)
  const { findUserById } = await import('./auth')
  const sessionUser = await findUserById(user.id)
  return json({ user: sessionUser ? publicUser(sessionUser) : null }, 200, { 'set-cookie': sessionCookie(token, request) })
}

async function cron(request: Request) {
  const secret = process.env.CRON_SECRET?.trim()
  const header = request.headers.get('authorization') ?? ''
  if (!secret || header !== `Bearer ${secret}`) return fail('No autorizado', 401)
  await correrVencimientos()
  return json({ ok: true })
}

async function reiniciarDemo(user: SessionUser) {
  if (!user.esDemo) return fail('Solo el modo demo puede reiniciarse', 403)
  await resetDemo()
  return json({ ok: true })
}

async function perfil(user: SessionUser) {
  const membresias = await sql(
    `select m.id, m.estado, e.id as edificio_id, e.nombre as edificio, a.numero as apartamento, emp.nombre as empresa
     from membresia_residente m
     join edificio e on e.id = m.edificio_id
     join apartamento a on a.id = m.apartamento_id
     join empresa emp on emp.id = m.empresa_id
     where m.usuario_id = $1
     order by e.nombre`,
    [user.id],
  )
  return json({ user: publicUser(user), membresias })
}

async function guardarPerfil(request: Request, user: SessionUser) {
  const body = await readBody(request)
  const nombre = text(body.nombre)
  const telefono = text(body.telefono)
  if (!nombre) return fail('Completá el nombre')
  await sql('update usuario set nombre = $1, telefono = $2 where id = $3', [nombre, telefono || null, user.id])
  if (body.password) {
    const password = String(body.password)
    if (password.length < 8) return fail('La contraseña debe tener al menos 8 caracteres')
    await sql('update usuario set password_hash = $1 where id = $2', [await hashPassword(password), user.id])
  }
  return json({ ok: true })
}

async function listarAvisos(user: SessionUser) {
  const rows = await sql(
    `select id, solicitud_id, titulo, mensaje, leida_en, creado_en
     from notificacion where usuario_id = $1 order by creado_en desc limit 100`,
    [user.id],
  )
  return json({ notificaciones: rows })
}

async function leerAvisos(user: SessionUser) {
  await sql('update notificacion set leida_en = now() where usuario_id = $1 and leida_en is null', [user.id])
  return json({ ok: true })
}

async function disponibilidad(url: URL, user: SessionUser) {
  const edificioId = text(url.searchParams.get('edificioId'))
  const servicioId = text(url.searchParams.get('servicioId'))
  const fecha = text(url.searchParams.get('fecha'))
  await requireEdificio(user, edificioId)
  if (user.rol === 'residente') {
    const ok = await sql(
      `select 1 from membresia_residente where usuario_id = $1 and edificio_id = $2 and estado = 'aprobada'`,
      [user.id, edificioId],
    )
    if (ok.length === 0) return fail('Tu registro en este edificio todavía no fue aprobado', 403)
  }
  const turnos = await turnosDelDia(servicioId, edificioId, fecha)
  const cond = await condicionesDe(servicioId, edificioId)
  return json({
    turnos,
    precio: cond.precio,
    tipoPrecio: cond.tipoPrecio,
    formaCobro: cond.formaCobro,
    moneda: cond.moneda,
  })
}

async function serviciosDeEdificio(url: URL, user: SessionUser) {
  const edificioId = text(url.searchParams.get('edificioId'))
  const edificio = await requireEdificio(user, edificioId)
  const rows = await sql(
    `select s.id, s.nombre, s.descripcion,
            coalesce(se.tipo_precio, s.tipo_precio) as tipo_precio,
            coalesce(se.precio, s.precio_base) as precio,
            coalesce(se.forma_cobro, s.forma_cobro) as forma_cobro,
            coalesce(se.requiere_aprobacion, s.requiere_aprobacion) as requiere_aprobacion
     from servicio s
     left join servicio_edificio se on se.servicio_id = s.id and se.edificio_id = $1
     where s.empresa_id = $2 and s.activo = true and coalesce(se.habilitado, true) = true
     order by s.nombre`,
    [edificioId, edificio.empresa_id],
  )
  return json({ servicios: rows })
}

async function listarSolicitudes(url: URL, user: SessionUser) {
  await correrVencimientosSuave()
  const estado = text(url.searchParams.get('estado'))
  const edificioId = text(url.searchParams.get('edificioId'))
  const servicioId = text(url.searchParams.get('servicioId'))
  const desde = text(url.searchParams.get('desde'))
  const hasta = text(url.searchParams.get('hasta'))
  const trabajadorId = text(url.searchParams.get('trabajadorId'))
  const params: unknown[] = [user.esDemo]
  let where = 's.es_demo = $1'
  if (user.rol === 'residente') {
    params.push(user.id)
    where += ` and s.solicitante_usuario_id = $${params.length}`
  } else if (user.rol === 'admin_empresa') {
    params.push(user.empresaId)
    where += ` and s.empresa_id = $${params.length}`
  } else if (user.rol === 'admin_edificio') {
    const ids = await edificiosAsignados(user)
    params.push(ids)
    where += ` and s.edificio_id = any($${params.length}::uuid[])`
  } else {
    return fail('No tenés permiso para esta acción', 403)
  }
  if (estado) {
    params.push(estado)
    where += ` and s.estado = $${params.length}`
  }
  if (edificioId) {
    params.push(edificioId)
    where += ` and s.edificio_id = $${params.length}`
  }
  if (servicioId) {
    params.push(servicioId)
    where += ` and s.servicio_id = $${params.length}`
  }
  if (desde) {
    params.push(desde)
    where += ` and s.inicio_en >= $${params.length}::date`
  }
  if (hasta) {
    params.push(hasta)
    where += ` and s.inicio_en < ($${params.length}::date + interval '1 day')`
  }
  if (trabajadorId === 'sin') {
    where += ` and t.id is null`
  } else if (trabajadorId) {
    params.push(trabajadorId)
    where += ` and t.id = $${params.length}`
  }
  const rows = await sql(
    `select s.*, e.nombre as edificio, e.modalidad, sv.nombre as servicio, a.numero as apartamento,
            t.id as trabajador_id, t.nombre as trabajador, c.zona_horaria
     from solicitud s
     join configuracion_empresa c on c.empresa_id = s.empresa_id
     join edificio e on e.id = s.edificio_id
     join servicio sv on sv.id = s.servicio_id
     left join apartamento a on a.id = s.apartamento_id
     left join asignacion asig on asig.solicitud_id = s.id and asig.quitado_en is null
     left join trabajador t on t.id = asig.trabajador_id
     where ${where}
     order by s.inicio_en`,
    params,
  )
  return json({ solicitudes: rows })
}

async function crear(request: Request, user: SessionUser) {
  assertCanCreate(user)
  const body = await readBody(request)
  const edificioId = text(body.edificioId)
  const servicioId = text(body.servicioId)
  const inicio = new Date(String(body.inicio ?? ''))
  const fecha = text(body.fecha)
  const modalidad = await sql<{ modalidad: string }>('select modalidad from edificio where id = $1', [edificioId])
  const sinHora = body.horaDefinida === false || modalidad[0]?.modalidad === 'solicitud'
  if (!edificioId || !servicioId || (!sinHora && Number.isNaN(inicio.getTime())) || (sinHora && !fecha)) {
    return fail(sinHora ? 'Elegí edificio, servicio y día' : 'Elegí edificio, servicio y turno')
  }
  await requireEdificio(user, edificioId)

  let apartamentoId = text(body.apartamentoId) || null
  let membresiaId: string | null = null
  let nombre = user.nombre
  let telefono = user.telefono ?? ''
  if (user.rol === 'residente') {
    const membresias = await sql<{ id: string; apartamento_id: string }>(
      `select id, apartamento_id from membresia_residente
       where usuario_id = $1 and edificio_id = $2 and estado = 'aprobada' limit 1`,
      [user.id, edificioId],
    )
    if (!membresias[0]) return fail('Tu registro en este edificio todavía no fue aprobado', 403)
    membresiaId = membresias[0].id
    apartamentoId = membresias[0].apartamento_id
  } else {
    nombre = text(body.contactoNombre) || nombre
    telefono = text(body.contactoTelefono) || telefono
  }

  const solicitud = await crearSolicitud(user, {
    edificioId,
    servicioId,
    inicio: sinHora ? new Date() : inicio,
    apartamentoId,
    membresiaId,
    contactoNombre: nombre,
    contactoTelefono: telefono,
    origen: user.rol === 'residente' ? 'app' : text(body.origen) || (user.rol === 'admin_edificio' ? 'administracion' : 'empresa'),
    confirmarDirecto: body.confirmarDirecto === true,
    notas: text(body.notas) || undefined,
    franja: text(body.franja) || undefined,
    horaDefinida: !sinHora,
    fecha: fecha || undefined,
  })
  return json({ solicitud })
}

async function crearLote(request: Request, user: SessionUser) {
  if (user.rol !== 'admin_edificio' && user.rol !== 'admin_empresa') return fail('No tenés permiso para esta acción', 403)
  assertCanCreate(user)
  const body = await readBody(request)
  const filas = Array.isArray(body.filas) ? body.filas : []
  if (filas.length === 0) return fail('Agregá al menos una fila')
  const resultados: { fila: number; ok: boolean; id?: string; error?: string }[] = []
  for (const [index, fila] of filas.entries()) {
    const item = fila as Record<string, unknown>
    try {
      const edificioId = text(item.edificioId)
      await requireEdificio(user, edificioId)
      const modalidad = await sql<{ modalidad: string }>('select modalidad from edificio where id = $1', [edificioId])
      const sinHora = modalidad[0]?.modalidad === 'solicitud' || !item.inicio
      const solicitud = await crearSolicitud(user, {
        edificioId,
        servicioId: text(item.servicioId),
        inicio: item.inicio ? new Date(String(item.inicio)) : new Date(),
        apartamentoId: text(item.apartamentoId) || null,
        contactoNombre: text(item.contactoNombre) || user.nombre,
        contactoTelefono: text(item.contactoTelefono) || user.telefono || '',
        origen: 'administracion',
        notas: text(item.notas) || undefined,
        franja: text(item.franja) || undefined,
        horaDefinida: !sinHora,
        fecha: text(item.fecha) || undefined,
      })
      resultados.push({ fila: index + 1, ok: true, id: solicitud.id })
    } catch (error) {
      resultados.push({ fila: index + 1, ok: false, error: error instanceof Error ? error.message : 'No se pudo crear' })
    }
  }
  return json({ resultados })
}

async function detalle(user: SessionUser, id: string) {
  await vencerSiCorresponde(id)
  const list = await listarUna(user, id)
  if (!list) return fail('No encontrado', 404)
  const historial = await sql(
    `select h.*, u.nombre as usuario from historial_solicitud h
     left join usuario u on u.id = h.usuario_id
     where h.solicitud_id = $1 order by h.creado_en`,
    [id],
  )
  const presupuestos = await sql(`select * from presupuesto where solicitud_id = $1 order by enviado_en`, [id])
  const propuestas = await sql(`select * from propuesta_cambio where solicitud_id = $1 order by propuesta_en`, [id])
  const asignaciones = await sql(
    `select a.*, t.nombre, t.telefono from asignacion a join trabajador t on t.id = a.trabajador_id
     where a.solicitud_id = $1 order by a.asignado_en`,
    [id],
  )
  const zona = await sql<{ zona_horaria: string; codigo_pais: string }>(
    `select c.zona_horaria, c.codigo_pais from configuracion_empresa c where c.empresa_id = $1`,
    [list.empresa_id],
  )
  const vigente = asignaciones.find((item) => !item.quitado_en)
  const propuesta = propuestas.find((item) => item.estado === 'pendiente')
  const telefono = String(list.contacto_telefono || vigente?.telefono || '')
  const whatsapp = telefono
    ? `https://wa.me/${telefonoWhatsapp(telefono, zona[0]?.codigo_pais ?? '598')}?text=${encodeURIComponent(
        textoWhatsapp({
          contacto_nombre: String(list.contacto_nombre),
          servicio: String(list.servicio),
          edificio: String(list.edificio),
          apartamento: list.apartamento ? String(list.apartamento) : null,
          inicio_en: new Date(String(list.inicio_en)),
          precio: list.precio ? String(list.precio) : null,
          zona: zona[0]?.zona_horaria ?? 'America/Montevideo',
          estado: String(list.estado),
          direccion: String(list.direccion ?? ''),
          trabajador: vigente ? String(vigente.nombre) : null,
          propuesto_en: propuesta ? new Date(String(propuesta.inicio_propuesto_en)) : null,
        }),
      )}`
    : null
  return json({
    solicitud: list,
    historial,
    presupuestos,
    propuestas,
    asignaciones,
    whatsapp,
    zonaHoraria: zona[0]?.zona_horaria ?? 'America/Montevideo',
  })
}

async function listarUna(user: SessionUser, id: string) {
  const rows = await sql<Record<string, unknown>>(
    `select s.*, e.nombre as edificio, e.direccion, sv.nombre as servicio, a.numero as apartamento
     from solicitud s
     join edificio e on e.id = s.edificio_id
     join servicio sv on sv.id = s.servicio_id
     left join apartamento a on a.id = s.apartamento_id
     where s.id = $1`,
    [id],
  )
  const row = rows[0]
  if (!row || row.es_demo !== user.esDemo) return null
  if (user.rol === 'residente' && row.solicitante_usuario_id !== user.id) return null
  if (user.rol === 'admin_empresa' && row.empresa_id !== user.empresaId) return null
  if (user.rol === 'admin_edificio') {
    const ids = await edificiosAsignados(user)
    if (!ids.includes(String(row.edificio_id))) return null
  }
  if (user.rol === 'superadmin') return null
  return row
}

async function accion(request: Request, user: SessionUser, id: string) {
  assertWritable(user)
  const body = await readBody(request)
  const solicitud = await actuar(user, id, text(body.accion), body)
  return json({ solicitud })
}

async function rutasResidente(request: Request, route: string, user: SessionUser) {
  if (request.method === 'GET' && route === 'residente/inicio') {
    const membresias = await sql(
      `select m.id, m.estado, m.edificio_id, e.nombre as edificio, e.modalidad, e.quien_pide, a.numero as apartamento, m.empresa_id
       from membresia_residente m
       join edificio e on e.id = m.edificio_id
       join apartamento a on a.id = m.apartamento_id
       where m.usuario_id = $1
       order by e.nombre`,
      [user.id],
    )
    const solicitudes = await sql(
      `select s.id, s.estado, s.inicio_en, s.precio, e.nombre as edificio, sv.nombre as servicio, c.zona_horaria, a.numero as apartamento
       from solicitud s
       join edificio e on e.id = s.edificio_id
       join servicio sv on sv.id = s.servicio_id
       join configuracion_empresa c on c.empresa_id = s.empresa_id
       left join apartamento a on a.id = s.apartamento_id
       where s.solicitante_usuario_id = $1
       order by s.inicio_en`,
      [user.id],
    )
    const unread = await sql<{ count: string }>(
      `select count(*)::text as count from notificacion where usuario_id = $1 and leida_en is null`,
      [user.id],
    )
    return json({ membresias, solicitudes, avisosSinLeer: Number(unread[0]?.count ?? 0) })
  }
  return fail('No encontrado', 404)
}

async function rutasEdificio(
  request: Request,
  route: string,
  path: string[],
  user: SessionUser,
  url: URL,
): Promise<Response | null> {
  if (request.method === 'GET' && route === 'edificios') {
    const ids = await edificiosAsignados(user)
    if (ids.length === 0) return json({ edificios: [] })
    const rows = await sql(
      `select e.*,
              (select count(*) from apartamento a where a.edificio_id = e.id and a.activo) as apartamentos,
              (select count(*) from membresia_residente m where m.edificio_id = e.id and m.estado = 'pendiente') as pendientes,
              (select codigo from invitacion_edificio i where i.edificio_id = e.id and i.activo = true limit 1) as codigo,
              (select token from invitacion_edificio i where i.edificio_id = e.id and i.activo = true limit 1) as token
       from edificio e where e.id = any($1::uuid[]) order by e.nombre`,
      [ids],
    )
    return json({ edificios: rows })
  }
  if (path[0] === 'edificios' && path[1] && request.method === 'GET') {
    await requireEdificio(user, path[1])
    const apartamentos = await sql(`select * from apartamento where edificio_id = $1 order by numero`, [path[1]])
    const administradores = await sql(
      `select u.id, u.nombre, u.email
       from admin_edificio_asignacion a
       join usuario u on u.id = a.usuario_id
       where a.edificio_id = $1 and a.activo = true`,
      [path[1]],
    )
    const servicios = await sql(
      `select s.id, s.nombre,
              coalesce(se.precio, s.precio_base) as precio,
              coalesce(se.forma_cobro, s.forma_cobro) as forma_cobro,
              coalesce(se.requiere_aprobacion, s.requiere_aprobacion) as requiere_aprobacion,
              coalesce(se.habilitado, true) as habilitado
       from servicio s
       left join servicio_edificio se on se.servicio_id = s.id and se.edificio_id = $1
       where s.empresa_id = (select empresa_id from edificio where id = $1) and s.activo = true
       order by s.nombre`,
      [path[1]],
    )
    const residentes = await sql(
      `select m.id, m.estado, u.nombre, u.email, u.telefono, a.numero as apartamento, m.usuario_id
       from membresia_residente m
       join usuario u on u.id = m.usuario_id
       join apartamento a on a.id = m.apartamento_id
       where m.edificio_id = $1 order by m.estado, u.nombre`,
      [path[1]],
    )
    return json({ apartamentos, residentes, administradores, servicios })
  }
  if (request.method === 'POST' && route === 'residentes/estado') {
    assertWritable(user)
    const body = await readBody(request)
    const membresiaId = text(body.membresiaId)
    const estado = text(body.estado)
    if (estado !== 'aprobada' && estado !== 'rechazada' && estado !== 'desactivada') return fail('Estado inválido')
    if (estado === 'rechazada' && !text(body.motivo)) return fail('Escribí el motivo')
    const rows = await sql<{ id: string; edificio_id: string; usuario_id: string; empresa_id: string }>(
      'select id, edificio_id, usuario_id, empresa_id from membresia_residente where id = $1',
      [membresiaId],
    )
    if (!rows[0]) return fail('No encontrado', 404)
    await requireEdificio(user, rows[0].edificio_id)
    await sql(
      `update membresia_residente set estado = $1, resuelto_por = $2, resuelto_en = now(), motivo_rechazo = $3 where id = $4`,
      [estado, user.id, text(body.motivo) || null, membresiaId],
    )
    return json({ ok: true })
  }
  if (request.method === 'POST' && route === 'invitaciones/renovar') {
    assertWritable(user)
    const body = await readBody(request)
    const edificioId = text(body.edificioId)
    const edificio = await requireEdificio(user, edificioId)
    await sql('update invitacion_edificio set activo = false where edificio_id = $1 and activo = true', [edificioId])
    const codigo = nuevoCodigo()
    const token = randomBytes(16).toString('hex')
    await sql(
      `insert into invitacion_edificio (empresa_id, edificio_id, codigo, token, creado_por)
       values ($1,$2,$3,$4,$5)`,
      [edificio.empresa_id, edificioId, codigo, token, user.id],
    )
    return json({ codigo, token })
  }
  return null
}

async function rutasEmpresa(request: Request, route: string, path: string[], user: SessionUser, url: URL) {
  const empresaId = requireEmpresa(user)
  if (request.method === 'GET' && route === 'empresa/resumen') {
    const hoy = todayInZone('America/Montevideo')
    const manana = addDays(hoy, 1)
    const trabajos = await sql(
      `select s.id, s.estado, s.inicio_en, e.nombre as edificio, sv.nombre as servicio, s.contacto_nombre
       from solicitud s
       join edificio e on e.id = s.edificio_id
       join servicio sv on sv.id = s.servicio_id
       where s.empresa_id = $1 and s.inicio_en >= $2::date and s.inicio_en < ($3::date + interval '1 day')
         and s.estado in ('confirmada', 'en_ejecucion', 'pendiente_confirmacion')
       order by s.inicio_en`,
      [empresaId, hoy, manana],
    )
    const porResponder = await sql<{ count: string }>(
      `select count(*)::text as count from solicitud
       where empresa_id = $1 and estado in ('pendiente_presupuesto','pendiente_confirmacion')`,
      [empresaId],
    )
    const hoyRows = await sql(
      `select s.id, s.estado, s.inicio_en, e.nombre as edificio, sv.nombre as servicio, a.numero as apartamento, c.zona_horaria
       from solicitud s
       join edificio e on e.id = s.edificio_id
       join servicio sv on sv.id = s.servicio_id
       join configuracion_empresa c on c.empresa_id = s.empresa_id
       left join apartamento a on a.id = s.apartamento_id
       where s.empresa_id = $1 and s.inicio_en >= $2::date and s.inicio_en < ($2::date + interval '1 day')
         and s.estado in ('confirmada', 'en_ejecucion')
       order by s.inicio_en`,
      [empresaId, hoy],
    )
    const sinTrabajador = await sql(
      `select s.id, s.estado, s.inicio_en, e.nombre as edificio, sv.nombre as servicio, a.numero as apartamento, c.zona_horaria
       from solicitud s
       join edificio e on e.id = s.edificio_id
       join servicio sv on sv.id = s.servicio_id
       join configuracion_empresa c on c.empresa_id = s.empresa_id
       left join apartamento a on a.id = s.apartamento_id
       left join asignacion asig on asig.solicitud_id = s.id and asig.quitado_en is null
       where s.empresa_id = $1 and asig.id is null
         and s.estado in ('pendiente_confirmacion', 'confirmada', 'en_ejecucion', 'cambio_propuesto')
       order by s.inicio_en`,
      [empresaId],
    )
    const responder = await sql(
      `select s.id, s.estado, s.inicio_en, e.nombre as edificio, sv.nombre as servicio, a.numero as apartamento, c.zona_horaria
       from solicitud s
       join edificio e on e.id = s.edificio_id
       join servicio sv on sv.id = s.servicio_id
       join configuracion_empresa c on c.empresa_id = s.empresa_id
       left join apartamento a on a.id = s.apartamento_id
       where s.empresa_id = $1 and s.estado in ('pendiente_presupuesto', 'pendiente_confirmacion')
       order by s.inicio_en`,
      [empresaId],
    )
    const propuestas = await sql<{ count: string }>(
      `select count(*)::text as count from solicitud where empresa_id = $1 and estado = 'cambio_propuesto'`,
      [empresaId],
    )
    const residentes = await sql<{ count: string }>(
      `select count(*)::text as count from membresia_residente where empresa_id = $1 and estado = 'pendiente'`,
      [empresaId],
    )
    const cargos = await sql<{ count: string }>(
      `select count(*)::text as count from cargo where empresa_id = $1 and estado = 'pendiente'`,
      [empresaId],
    )
    return json({
      hoy,
      trabajos,
      porResponder: Number(porResponder[0]?.count ?? 0),
      listaPorResponder: responder,
      hoyLista: hoyRows,
      sinTrabajador,
      propuestas: Number(propuestas[0]?.count ?? 0),
      residentesPendientes: Number(residentes[0]?.count ?? 0),
      cargosPendientes: Number(cargos[0]?.count ?? 0),
    })
  }
  if (request.method === 'POST' && route === 'edificios/editar') {
    assertWritable(user)
    const body = await readBody(request)
    await requireEdificio(user, text(body.edificioId))
    const nombre = text(body.nombre)
    const direccion = text(body.direccion)
    if (!nombre || !direccion) return fail('Completá nombre y dirección')
    await sql(
      `update edificio set nombre = $1, direccion = $2, notas = $3, modalidad = $4, quien_pide = $5
       where id = $6 and empresa_id = $7`,
      [
        nombre,
        direccion,
        text(body.notas) || null,
        text(body.modalidad) === 'solicitud' ? 'solicitud' : 'calendario',
        text(body.quienPide) === 'administracion' ? 'administracion' : 'residentes',
        text(body.edificioId),
        empresaId,
      ],
    )
    return json({ ok: true })
  }
  if (request.method === 'POST' && route === 'bloqueos/borrar') {
    assertWritable(user)
    const body = await readBody(request)
    const deleted = await sql('delete from bloqueo where id = $1 and empresa_id = $2 returning id', [text(body.id), empresaId])
    if (!deleted[0]) return fail('No encontrado', 404)
    return json({ ok: true })
  }
  if (request.method === 'GET' && route === 'cierres') {
    const edificioId = text(url.searchParams.get('edificioId'))
    const rows = await sql(
      `select c.*, e.nombre as edificio
       from cierre_mensual c join edificio e on e.id = c.edificio_id
       where c.empresa_id = $1 and ($2 = '' or c.edificio_id = $2::uuid)
       order by c.periodo desc`,
      [empresaId, edificioId],
    )
    return json({ cierres: rows })
  }
  if (request.method === 'GET' && route === 'ajustes') {
    const edificioId = text(url.searchParams.get('edificioId'))
    const periodo = text(url.searchParams.get('periodo'))
    const rows = await sql(
      `select a.*, e.nombre as edificio
       from ajuste a join edificio e on e.id = a.edificio_id
       where a.empresa_id = $1
         and ($2 = '' or a.edificio_id = $2::uuid)
         and ($3 = '' or a.periodo_aplicacion = $3)
       order by a.creado_en desc`,
      [empresaId, edificioId, periodo],
    )
    return json({ ajustes: rows })
  }
  if (request.method === 'GET' && route === 'reportes') {
    return reportes(url, user)
  }
  if (request.method === 'GET' && route === 'usuarios') {
    const rows = await sql(
      `select id, nombre, email, rol, activo from usuario where empresa_id = $1 order by nombre`,
      [empresaId],
    )
    return json({ usuarios: rows })
  }
  if (request.method === 'POST' && route === 'edificios') {
    assertWritable(user)
    await respetarLimite(empresaId, 'edificios')
    const body = await readBody(request)
    const nombre = text(body.nombre)
    const direccion = text(body.direccion)
    if (!nombre || !direccion) return fail('Completá nombre y dirección')
    const created = await sql<{ id: string }>(
      `insert into edificio (empresa_id, nombre, direccion, notas, es_demo, modalidad, quien_pide)
       values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [empresaId, nombre, direccion, text(body.notas) || null, user.esDemo, text(body.modalidad) === 'solicitud' ? 'solicitud' : 'calendario', text(body.quienPide) === 'administracion' ? 'administracion' : 'residentes'],
    )
    const codigo = nuevoCodigo()
    const token = randomBytes(16).toString('hex')
    await sql(
      `insert into invitacion_edificio (empresa_id, edificio_id, codigo, token, creado_por) values ($1,$2,$3,$4,$5)`,
      [empresaId, created[0].id, codigo, token, user.id],
    )
    return json({ id: created[0].id, codigo, token })
  }
  if (request.method === 'POST' && route === 'edificios/desactivar') {
    const body = await readBody(request)
    await requireEdificio(user, text(body.edificioId))
    await sql('update edificio set activo = false where id = $1 and empresa_id = $2', [text(body.edificioId), empresaId])
    return json({ ok: true })
  }
  if (request.method === 'POST' && route === 'apartamentos') {
    assertWritable(user)
    const body = await readBody(request)
    const edificio = await requireEdificio(user, text(body.edificioId))
    const numero = text(body.numero)
    if (!numero) return fail('Completá el número de apartamento')
    const created = await sql<{ id: string }>(
      `insert into apartamento (empresa_id, edificio_id, torre, numero) values ($1,$2,$3,$4) returning id`,
      [edificio.empresa_id, edificio.id, text(body.torre) || null, numero],
    )
    return json({ id: created[0].id })
  }
  if (request.method === 'POST' && route === 'admins-edificio') {
    assertWritable(user)
    await respetarLimite(empresaId, 'usuarios')
    const body = await readBody(request)
    const edificio = await requireEdificio(user, text(body.edificioId))
    const email = text(body.email).toLowerCase()
    const nombre = text(body.nombre)
    const password = String(body.password ?? '')
    if (!email || !nombre || password.length < 8) return fail('Completá nombre, correo y una contraseña de al menos 8 caracteres')
    if (await findUserByEmail(email, user.esDemo)) return fail('Ese correo ya tiene una cuenta', 409)
    const created = await sql<{ id: string }>(
      `insert into usuario (email, password_hash, nombre, rol, empresa_id, es_demo)
       values ($1,$2,$3,'admin_edificio',$4,$5) returning id`,
      [email, await hashPassword(password), nombre, empresaId, user.esDemo],
    )
    await sql(
      `insert into admin_edificio_asignacion (usuario_id, empresa_id, edificio_id) values ($1,$2,$3)`,
      [created[0].id, empresaId, edificio.id],
    )
    return json({ id: created[0].id })
  }
  if (request.method === 'GET' && route === 'servicios') {
    const servicios = await sql('select * from servicio where empresa_id = $1 order by nombre', [empresaId])
    const horarios = await sql('select * from horario_servicio where empresa_id = $1 and activo = true', [empresaId])
    const condiciones = await sql('select * from servicio_edificio where empresa_id = $1', [empresaId])
    const bloqueos = await sql('select * from bloqueo where empresa_id = $1 order by fecha_desde', [empresaId])
    return json({ servicios, horarios, condiciones, bloqueos })
  }
  if (request.method === 'POST' && route === 'servicios') {
    assertWritable(user)
    const body = await readBody(request)
    const nombre = text(body.nombre)
    const duracion = Number(body.duracionMinutos)
    if (!nombre || !duracion) return fail('Completá nombre y duración')
    const id = text(body.id)
    if (id) {
      const updated = await sql(
        `update servicio set nombre=$1, descripcion=$2, duracion_minutos=$3, intervalo_minutos=$4, capacidad=$5,
                tipo_precio=$6, precio_base=$7, forma_cobro=$8, requiere_aprobacion=$9
         where id=$10 and empresa_id=$11 returning id`,
        [
          nombre,
          text(body.descripcion),
          duracion,
          body.intervaloMinutos ? Number(body.intervaloMinutos) : null,
          Number(body.capacidad || 1),
          text(body.tipoPrecio) || 'fijo',
          body.precioBase === '' || body.precioBase == null ? null : String(body.precioBase),
          text(body.formaCobro) || 'apartamento',
          body.requiereAprobacion === true,
          id,
          empresaId,
        ],
      )
      if (Array.isArray(body.diasTrabajo)) {
        await sql('update servicio set dias_trabajo = $1 where id = $2 and empresa_id = $3', [body.diasTrabajo, id, empresaId])
      }
      if (!updated[0]) return fail('No encontrado', 404)
      await auditar({ empresaId, usuarioId: user.id, accion: 'cambiar_precio', entidad: 'servicio', entidadId: id, nuevo: body })
      return json({ id })
    }
    const created = await sql<{ id: string }>(
      `insert into servicio (empresa_id, nombre, descripcion, duracion_minutos, intervalo_minutos, capacidad, tipo_precio, precio_base, forma_cobro, requiere_aprobacion)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [
        empresaId,
        nombre,
        text(body.descripcion),
        duracion,
        body.intervaloMinutos ? Number(body.intervaloMinutos) : null,
        Number(body.capacidad || 1),
        text(body.tipoPrecio) || 'fijo',
        body.precioBase === '' || body.precioBase == null ? null : String(body.precioBase),
        text(body.formaCobro) || 'apartamento',
        body.requiereAprobacion === true,
      ],
    )
    if (Array.isArray(body.diasTrabajo)) {
      await sql('update servicio set dias_trabajo = $1 where id = $2', [body.diasTrabajo, created[0].id])
    }
    return json({ id: created[0].id })
  }
  if (request.method === 'POST' && route === 'servicios/edificio') {
    assertWritable(user)
    const body = await readBody(request)
    await requireEdificio(user, text(body.edificioId))
    await sql(
      `insert into servicio_edificio (empresa_id, servicio_id, edificio_id, habilitado, tipo_precio, precio, forma_cobro, requiere_aprobacion, capacidad_edificio)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       on conflict (servicio_id, edificio_id) do update set
         habilitado = excluded.habilitado, tipo_precio = excluded.tipo_precio, precio = excluded.precio,
         forma_cobro = excluded.forma_cobro, requiere_aprobacion = excluded.requiere_aprobacion,
         capacidad_edificio = excluded.capacidad_edificio`,
      [
        empresaId,
        text(body.servicioId),
        text(body.edificioId),
        body.habilitado !== false,
        text(body.tipoPrecio) || null,
        body.precio === '' || body.precio == null ? null : String(body.precio),
        text(body.formaCobro) || null,
        typeof body.requiereAprobacion === 'boolean' ? body.requiereAprobacion : null,
        Number(body.capacidadEdificio || 1),
      ],
    )
    await auditar({ empresaId, usuarioId: user.id, accion: 'cambiar_precio', entidad: 'servicio_edificio', nuevo: body })
    return json({ ok: true })
  }
  if (request.method === 'POST' && route === 'horarios') {
    assertWritable(user)
    const body = await readBody(request)
    await sql(`update horario_servicio set activo = false where servicio_id = $1 and empresa_id = $2 and edificio_id is not distinct from $3`, [
      text(body.servicioId),
      empresaId,
      text(body.edificioId) || null,
    ])
    const franjas = Array.isArray(body.franjas) ? body.franjas : []
    for (const franja of franjas as Record<string, unknown>[]) {
      await sql(
        `insert into horario_servicio (empresa_id, servicio_id, edificio_id, dia_semana, hora_desde, hora_hasta)
         values ($1,$2,$3,$4,$5,$6)`,
        [empresaId, text(body.servicioId), text(body.edificioId) || null, Number(franja.dia), text(franja.desde), text(franja.hasta)],
      )
    }
    await auditar({ empresaId, usuarioId: user.id, accion: 'cambiar_horario', entidad: 'servicio', entidadId: text(body.servicioId), nuevo: body })
    return json({ ok: true })
  }
  if (request.method === 'POST' && route === 'bloqueos') {
    assertWritable(user)
    const body = await readBody(request)
    await sql(
      `insert into bloqueo (empresa_id, servicio_id, edificio_id, fecha_desde, fecha_hasta, motivo, creado_por)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [empresaId, text(body.servicioId) || null, text(body.edificioId) || null, text(body.desde), text(body.hasta) || text(body.desde), text(body.motivo) || null, user.id],
    )
    return json({ ok: true })
  }
  if (request.method === 'POST' && route === 'servicios/desactivar') {
    const body = await readBody(request)
    await sql('update servicio set activo = false where id = $1 and empresa_id = $2', [text(body.id), empresaId])
    return json({ ok: true })
  }
  if (request.method === 'GET' && route === 'trabajadores') {
    const trabajadores = await sql('select * from trabajador where empresa_id = $1 order by nombre', [empresaId])
    const servicios = await sql('select * from trabajador_servicio where empresa_id = $1', [empresaId])
    return json({ trabajadores, servicios })
  }
  if (request.method === 'POST' && route === 'trabajadores') {
    assertWritable(user)
    const body = await readBody(request)
    const nombre = text(body.nombre)
    const telefono = text(body.telefono)
    if (!nombre || !telefono) return fail('Completá nombre y teléfono')
    const id = text(body.id)
    let trabajadorId = id
    if (id) {
      const updated = await sql(
        `update trabajador set nombre=$1, telefono=$2, email=$3, observaciones=$4, activo=$5
         where id=$6 and empresa_id=$7 returning id`,
        [nombre, telefono, text(body.email) || null, text(body.observaciones) || null, body.activo !== false, id, empresaId],
      )
      if (!updated[0]) return fail('No encontrado', 404)
    } else {
      const created = await sql<{ id: string }>(
        `insert into trabajador (empresa_id, nombre, telefono, email, observaciones) values ($1,$2,$3,$4,$5) returning id`,
        [empresaId, nombre, telefono, text(body.email) || null, text(body.observaciones) || null],
      )
      trabajadorId = created[0].id
    }
    await sql('delete from trabajador_servicio where trabajador_id = $1', [trabajadorId])
    const servicios = Array.isArray(body.servicioIds) ? body.servicioIds : []
    for (const servicioId of servicios) {
      await sql(
        `insert into trabajador_servicio (trabajador_id, servicio_id, empresa_id) values ($1,$2,$3)`,
        [trabajadorId, String(servicioId), empresaId],
      )
    }
    return json({ id: trabajadorId })
  }
  if (request.method === 'GET' && route === 'configuracion') {
    const config = await sql('select * from configuracion_empresa where empresa_id = $1', [empresaId])
    const marca = await sql('select * from marca_empresa where empresa_id = $1', [empresaId])
    const empresa = await sql('select id, nombre, email, telefono, estado from empresa where id = $1', [empresaId])
    return json({ config: config[0], marca: marca[0], empresa: empresa[0] })
  }
  if (request.method === 'POST' && route === 'configuracion') {
    assertWritable(user)
    const body = await readBody(request)
    await sql(
      `update configuracion_empresa set pais=$1, moneda=$2, zona_horaria=$3, horas_reserva_pendiente=$4,
              horas_reserva_propuesta=$5, horas_cancelacion_sin_cargo=$6, anticipacion_minima_horas=$7,
              horizonte_reserva_dias=$8, horas_recordatorio_previo=$9
       where empresa_id=$10`,
      [
        text(body.pais) || 'UY',
        text(body.moneda) || 'UYU',
        text(body.zonaHoraria) || 'America/Montevideo',
        Number(body.horasReserva || 24),
        Number(body.horasPropuesta || 24),
        Number(body.horasCancelacion || 24),
        Number(body.anticipacion || 2),
        Number(body.horizonte || 30),
        Number(body.recordatorio || 24),
        empresaId,
      ],
    )
    await sql(
      `update marca_empresa set logo_url=$1, color_primario=$2, color_secundario=$3 where empresa_id=$4`,
      [text(body.logoUrl) || null, text(body.colorPrimario) || null, text(body.colorSecundario) || null, empresaId],
    )
    await auditar({ empresaId, usuarioId: user.id, accion: 'configurar', entidad: 'empresa', entidadId: empresaId, nuevo: body })
    return json({ ok: true })
  }
  if (request.method === 'GET' && route === 'auditoria') {
    const rows = await sql(
      `select a.*, u.nombre as usuario from auditoria a left join usuario u on u.id = a.usuario_id
       where a.empresa_id = $1 order by a.creado_en desc limit 200`,
      [empresaId],
    )
    return json({ auditoria: rows })
  }
  if (request.method === 'GET' && route === 'calendario') {
    const desde = text(url.searchParams.get('desde'))
    const hasta = text(url.searchParams.get('hasta')) || desde
    const edificioId = text(url.searchParams.get('edificioId'))
    const trabajadorId = text(url.searchParams.get('trabajadorId'))
    const params: unknown[] = [empresaId, desde, hasta]
    let extra = ''
    if (edificioId) {
      params.push(edificioId)
      extra += ` and s.edificio_id = $${params.length}`
    }
    if (trabajadorId === 'sin') extra += ' and t.id is null'
    else if (trabajadorId) {
      params.push(trabajadorId)
      extra += ` and t.id = $${params.length}`
    }
    const rows = await sql(
      `select s.*, e.nombre as edificio, sv.nombre as servicio, t.id as trabajador_id, t.nombre as trabajador
       from solicitud s
       join edificio e on e.id = s.edificio_id
       join servicio sv on sv.id = s.servicio_id
       left join asignacion a on a.solicitud_id = s.id and a.quitado_en is null
       left join trabajador t on t.id = a.trabajador_id
       where s.empresa_id = $1 and s.inicio_en >= $2::date and s.inicio_en < ($3::date + interval '1 day')
         ${extra}
       order by s.inicio_en`,
      params,
    )
    const bloqueos = await sql(
      `select * from bloqueo where empresa_id = $1 and fecha_desde <= $3::date and fecha_hasta >= $2::date`,
      [empresaId, desde, hasta],
    )
    return json({ solicitudes: rows, bloqueos })
  }
  return fail('No encontrado', 404)
}

async function rutasSuper(request: Request, route: string, path: string[], user: SessionUser) {
  if (path[0] === 'super' && path[1] === 'empresas' && path[2] && request.method === 'GET') {
    const rows = await sql(
      `select e.*, p.nombre as plan, p.codigo as plan_codigo, m.*
       from empresa e
       join plan p on p.id = e.plan_id
       left join marca_empresa m on m.empresa_id = e.id
       where e.id = $1 and e.es_demo = $2`,
      [path[2], user.esDemo],
    )
    if (!rows[0]) return fail('No encontrado', 404)
    return json({ empresa: rows[0] })
  }
  if (request.method === 'POST' && route === 'super/empresas/editar') {
    const body = await readBody(request)
    const updated = await sql(
      `update empresa set nombre = $1, email = $2, telefono = $3, actualizado_en = now()
       where id = $4 and es_demo = $5 returning id`,
      [text(body.nombre), text(body.email).toLowerCase(), text(body.telefono), text(body.empresaId), user.esDemo],
    )
    if (!updated[0]) return fail('No encontrado', 404)
    return json({ ok: true })
  }
  if (request.method === 'GET' && route === 'super/empresas') {
    const rows = await sql(
      `select e.*, p.nombre as plan, p.codigo as plan_codigo,
              coalesce(e.limite_edificios, p.limite_edificios) as limite_edificios_efectivo,
              coalesce(e.limite_usuarios, p.limite_usuarios) as limite_usuarios_efectivo,
              (select count(*) from edificio d where d.empresa_id = e.id and d.activo) as edificios,
              (select count(*) from usuario u where u.empresa_id = e.id and u.activo) as usuarios
       from empresa e join plan p on p.id = e.plan_id
       where e.es_demo = $1 order by e.nombre`,
      [user.esDemo],
    )
    return json({ empresas: rows })
  }
  if (request.method === 'POST' && route === 'super/empresas') {
    const body = await readBody(request)
    const nombre = text(body.nombre)
    const email = text(body.email).toLowerCase()
    const adminNombre = text(body.adminNombre) || nombre
    const password = String(body.password ?? '')
    const planCodigo = text(body.plan) || 'estandar'
    if (!nombre || !email || password.length < 8) return fail('Completá empresa, correo del administrador y una contraseña de al menos 8 caracteres')
    if (await findUserByEmail(email, user.esDemo)) return fail('Ese correo ya tiene una cuenta', 409)
    const plan = await sql<{ id: string }>('select id from plan where codigo = $1', [planCodigo])
    if (!plan[0]) return fail('Plan inválido')
    const created = await withTransaction(async (query) => {
      const empresas = await query<{ id: string }>(
        `insert into empresa (nombre, email, telefono, plan_id, estado, prueba_hasta, es_demo)
         values ($1,$2,$3,$4,'prueba', current_date + 14, $5) returning id`,
        [nombre, email, text(body.telefono), plan[0].id, user.esDemo],
      )
      const empresaId = empresas[0].id
      await query(`insert into configuracion_empresa (empresa_id) values ($1)`, [empresaId])
      await query(`insert into marca_empresa (empresa_id) values ($1)`, [empresaId])
      await query(
        `insert into usuario (email, password_hash, nombre, rol, empresa_id, es_demo)
         values ($1,$2,$3,'admin_empresa',$4,$5)`,
        [email, await hashPassword(password), adminNombre, empresaId, user.esDemo],
      )
      return empresaId
    })
    return json({ id: created })
  }
  if (request.method === 'POST' && route === 'super/empresas/estado') {
    const body = await readBody(request)
    const estado = text(body.estado)
    if (!['prueba', 'activa', 'suspendida', 'prueba_vencida'].includes(estado)) return fail('Estado inválido')
    const updated = await sql(
      `update empresa set estado = $1, suscripcion_activada_en = case when $1 = 'activa' then now() else suscripcion_activada_en end,
              prueba_hasta = coalesce($2::date, prueba_hasta), actualizado_en = now()
       where id = $3 and es_demo = $4 returning id`,
      [estado, text(body.pruebaHasta) || null, text(body.empresaId), user.esDemo],
    )
    if (!updated[0]) return fail('No encontrado', 404)
    return json({ ok: true })
  }
  if (request.method === 'POST' && route === 'super/empresas/plan') {
    const body = await readBody(request)
    const plan = await sql<{ id: string }>('select id from plan where codigo = $1', [text(body.plan)])
    if (!plan[0]) return fail('Plan inválido')
    await sql(
      `update empresa set plan_id = $1, limite_edificios = $2, limite_usuarios = $3, actualizado_en = now()
       where id = $4 and es_demo = $5`,
      [plan[0].id, body.limiteEdificios ? Number(body.limiteEdificios) : null, body.limiteUsuarios ? Number(body.limiteUsuarios) : null, text(body.empresaId), user.esDemo],
    )
    return json({ ok: true })
  }
  if (request.method === 'POST' && route === 'super/marca') {
    const body = await readBody(request)
    const empresaId = text(body.empresaId)
    const empresa = await sql<{ permite: boolean }>(
      `select p.permite_marca_premium as permite from empresa e join plan p on p.id = e.plan_id where e.id = $1 and e.es_demo = $2`,
      [empresaId, user.esDemo],
    )
    if (!empresa[0]) return fail('No encontrado', 404)
    await sql(
      `update marca_empresa set nombre_comercial=$1, logo_url=$2, color_primario=$3, color_secundario=$4,
              icono_url=$5, bienvenida_titulo=$6, bienvenida_texto=$7, dominio_propio=$8
       where empresa_id=$9`,
      [
        empresa[0].permite ? text(body.nombreComercial) || null : null,
        text(body.logoUrl) || null,
        text(body.colorPrimario) || null,
        text(body.colorSecundario) || null,
        empresa[0].permite ? text(body.iconoUrl) || null : null,
        empresa[0].permite ? text(body.bienvenidaTitulo) || null : null,
        empresa[0].permite ? text(body.bienvenidaTexto) || null : null,
        empresa[0].permite ? text(body.dominio) || null : null,
        empresaId,
      ],
    )
    return json({ ok: true })
  }
  if (request.method === 'GET' && route === 'super/planes') {
    return json({ planes: await sql('select * from plan order by nombre') })
  }
  if (request.method === 'POST' && route === 'super/planes') {
    const body = await readBody(request)
    await sql(`update plan set limite_edificios = $1, limite_usuarios = $2 where id = $3`, [
      Number(body.limiteEdificios),
      Number(body.limiteUsuarios),
      text(body.id),
    ])
    return json({ ok: true })
  }
  if (request.method === 'GET' && route === 'super/estadisticas') {
    const empresas = await sql(`select estado, count(*)::int as cantidad from empresa where es_demo = $1 group by estado`, [user.esDemo])
    const solicitudes = await sql<{ count: string }>(
      `select count(*)::text as count from solicitud where es_demo = $1 and creado_en >= date_trunc('month', now())`,
      [user.esDemo],
    )
    const servicios = await sql(
      `select sv.nombre, count(*)::int as cantidad
       from solicitud s join servicio sv on sv.id = s.servicio_id
       where s.es_demo = $1 group by sv.nombre order by cantidad desc limit 8`,
      [user.esDemo],
    )
    return json({ empresas, solicitudesMes: Number(solicitudes[0]?.count ?? 0), servicios })
  }
  if (request.method === 'GET' && route === 'auditoria') {
    const rows = await sql(`select * from auditoria order by creado_en desc limit 200`)
    return json({ auditoria: rows })
  }
  return fail('No encontrado', 404)
}

async function listarCargos(url: URL, user: SessionUser) {
  const periodo = text(url.searchParams.get('periodo'))
  const edificioId = text(url.searchParams.get('edificioId'))
  const params: unknown[] = []
  let where = 'true'
  if (user.rol === 'residente') {
    params.push(user.id)
    where += ` and c.solicitante_usuario_id = $1`
  } else if (user.rol === 'admin_empresa') {
    params.push(user.empresaId)
    where += ` and c.empresa_id = $1`
  } else if (user.rol === 'admin_edificio') {
    const ids = await edificiosAsignados(user)
    params.push(ids)
    where += ` and c.edificio_id = any($1::uuid[])`
  } else return fail('No tenés permiso para esta acción', 403)
  if (periodo) {
    params.push(periodo)
    where += ` and c.periodo = $${params.length}`
  }
  if (edificioId) {
    params.push(edificioId)
    where += ` and c.edificio_id = $${params.length}`
  }
  const rows = await sql(
    `select c.*, e.nombre as edificio, a.numero as apartamento, s.nombre as servicio
     from cargo c
     join edificio e on e.id = c.edificio_id
     join servicio s on s.id = c.servicio_id
     left join apartamento a on a.id = c.apartamento_id
     where ${where}
     order by c.fecha_realizacion`,
    params,
  )
  return json({ cargos: rows })
}

async function accionCargo(request: Request, user: SessionUser) {
  assertWritable(user)
  const body = await readBody(request)
  const id = text(body.cargoId)
  const accion = text(body.accion)
  const cargos = await sql<{
    id: string
    empresa_id: string
    edificio_id: string
    estado: string
    cierre_id: string | null
    solicitante_usuario_id: string | null
  }>('select id, empresa_id, edificio_id, estado, cierre_id, solicitante_usuario_id from cargo where id = $1', [id])
  const cargo = cargos[0]
  if (!cargo) return fail('No encontrado', 404)
  if (user.rol === 'admin_empresa' && cargo.empresa_id !== user.empresaId) return fail('No encontrado', 404)
  if (user.rol === 'admin_edificio') await requireEdificio(user, cargo.edificio_id)
  if (user.rol !== 'admin_empresa' && user.rol !== 'admin_edificio') return fail('No tenés permiso para esta acción', 403)
  if (cargo.cierre_id && accion !== 'pagar') return fail('El mes ya está cerrado. Usá un ajuste para corregir.')

  if (accion === 'aprobar' && cargo.estado === 'pendiente') {
    if (cargo.cierre_id) {
      const periodo = await periodoAbierto(cargo.edificio_id, new Date().toISOString().slice(0, 7))
      const cierres = await sql<{ id: string }>('select id from cierre_mensual where id = $1', [cargo.cierre_id])
      await sql(
        `insert into ajuste (empresa_id, edificio_id, cargo_id, cierre_id, periodo_aplicacion, importe, motivo, estado, creado_por)
         select empresa_id, edificio_id, id, $1, $2, importe, 'Aprobado después del cierre', 'aprobado', $3 from cargo where id = $4`,
        [cierres[0]?.id, periodo, user.id, cargo.id],
      )
    }
    await sql(`update cargo set estado = 'aprobado', aprobado_por = $1, aprobado_en = now(), actualizado_en = now() where id = $2`, [
      user.id,
      cargo.id,
    ])
  } else if (accion === 'anular' && ['pendiente', 'aprobado', 'exportado'].includes(cargo.estado)) {
    const motivo = text(body.motivo)
    if (!motivo) return fail('Escribí el motivo')
    if (user.rol === 'admin_edificio' && cargo.estado !== 'pendiente') return fail('La administración solo puede rechazar un gasto pendiente')
    await sql(`update cargo set estado = 'anulado', motivo_anulacion = $1, actualizado_en = now() where id = $2`, [motivo, cargo.id])
  } else if (accion === 'pagar' && user.rol === 'admin_empresa' && ['aprobado', 'exportado'].includes(cargo.estado)) {
    await sql(`update cargo set estado = 'pagado', pagado_en = now(), actualizado_en = now() where id = $1`, [cargo.id])
  } else {
    return fail('Esa acción no corresponde al estado actual del cargo')
  }
  await auditar({
    empresaId: cargo.empresa_id,
    usuarioId: user.id,
    accion: `cargo_${accion}`,
    entidad: 'cargo',
    entidadId: cargo.id,
    anterior: { estado: cargo.estado },
    nuevo: { accion },
  })
  return json({ ok: true })
}

async function cerrarMes(request: Request, user: SessionUser) {
  requireRole(user, ['admin_empresa'])
  assertWritable(user)
  const body = await readBody(request)
  const edificioId = text(body.edificioId)
  const periodo = text(body.periodo)
  const edificio = await requireEdificio(user, edificioId)
  const existing = await sql('select id from cierre_mensual where edificio_id = $1 and periodo = $2', [edificioId, periodo])
  if (existing[0]) return fail('Ese mes ya está cerrado')
  const cargos = await sql<{ importe: string; estado: string }>(
    `select importe, estado from cargo where edificio_id = $1 and periodo = $2 and estado <> 'anulado'`,
    [edificioId, periodo],
  )
  const total = cargos.reduce((sum, cargo) => sum + Number(cargo.importe), 0)
  const created = await sql<{ id: string }>(
    `insert into cierre_mensual (empresa_id, edificio_id, periodo, cerrado_por, total_cargos, cantidad_cargos)
     values ($1,$2,$3,$4,$5,$6) returning id`,
    [edificio.empresa_id, edificioId, periodo, user.id, total.toFixed(2), cargos.length],
  )
  await sql(`update cargo set cierre_id = $1 where edificio_id = $2 and periodo = $3`, [created[0].id, edificioId, periodo])
  const pendientes = cargos.filter((cargo) => cargo.estado === 'pendiente').length
  return json({ id: created[0].id, pendientes })
}

async function crearAjuste(request: Request, user: SessionUser) {
  requireRole(user, ['admin_empresa'])
  assertWritable(user)
  const body = await readBody(request)
  const edificioId = text(body.edificioId)
  const edificio = await requireEdificio(user, edificioId)
  const importe = String(body.importe ?? '')
  const motivo = text(body.motivo)
  if (!importe || Number(importe) === 0 || !motivo) return fail('Completá el importe y el motivo')
  const cierreId = text(body.cierreId)
  const cierres = await sql<{ id: string; periodo: string }>(
    'select id, periodo from cierre_mensual where id = $1 and edificio_id = $2',
    [cierreId, edificioId],
  )
  if (!cierres[0]) return fail('Elegí el cierre que se corrige')
  const periodo = await periodoAbierto(edificioId, cierres[0].periodo)
  await sql(
    `insert into ajuste (empresa_id, edificio_id, apartamento_id, cargo_id, cierre_id, periodo_aplicacion, importe, motivo, estado, creado_por)
     values ($1,$2,$3,$4,$5,$6,$7,$8,'pendiente',$9)`,
    [
      edificio.empresa_id,
      edificioId,
      text(body.apartamentoId) || null,
      text(body.cargoId) || null,
      cierreId,
      periodo === cierres[0].periodo ? await periodoAbierto(edificioId, nextPeriod(cierres[0].periodo)) : periodo,
      importe,
      motivo,
      user.id,
    ],
  )
  return json({ ok: true })
}

async function exportar(url: URL, user: SessionUser) {
  if (user.rol !== 'admin_empresa' && user.rol !== 'admin_edificio') return fail('No tenés permiso para esta acción', 403)
  const periodo = text(url.searchParams.get('periodo'))
  const edificioId = text(url.searchParams.get('edificioId'))
  const formato = text(url.searchParams.get('formato')) || 'csv'
  if (!periodo) return fail('Elegí el mes')
  if (edificioId) await requireEdificio(user, edificioId)
  const empresaId = user.rol === 'admin_empresa' ? requireEmpresa(user) : null
  const params: unknown[] = [periodo]
  let where = `c.periodo = $1 and c.estado <> 'anulado' and c.forma_cobro <> 'particular'`
  if (edificioId) {
    params.push(edificioId)
    where += ` and c.edificio_id = $2`
  } else if (user.rol === 'admin_edificio') {
    const ids = await edificiosAsignados(user)
    params.push(ids)
    where += ` and c.edificio_id = any($2::uuid[])`
  } else {
    params.push(empresaId)
    where += ` and c.empresa_id = $2`
  }
  const cargos = await sql<Record<string, unknown>>(
    `select c.*, e.nombre as edificio, a.numero as apartamento, s.nombre as servicio, u.nombre as autorizo
     from cargo c
     join edificio e on e.id = c.edificio_id
     join servicio s on s.id = c.servicio_id
     left join apartamento a on a.id = c.apartamento_id
     left join usuario u on u.id = c.autorizado_por
     where ${where}
     order by e.nombre, a.numero`,
    params,
  )
  const ajustes = await sql<Record<string, unknown>>(
    `select a.*, e.nombre as edificio, ap.numero as apartamento
     from ajuste a
     join edificio e on e.id = a.edificio_id
     left join apartamento ap on ap.id = a.apartamento_id
     where a.periodo_aplicacion = $1 and a.estado <> 'anulado'
       and (${edificioId ? 'a.edificio_id = $2' : user.rol === 'admin_edificio' ? 'a.edificio_id = any($2::uuid[])' : 'a.empresa_id = $2'})`,
    params,
  )
  const header = [
    'edificio',
    'apartamento',
    'residente',
    'servicio',
    'fecha',
    'importe',
    'forma_cobro',
    'estado',
    'autorizo',
    'tipo',
    'motivo',
  ]
  const rows = [
    header,
    ...cargos.map((cargo) => [
      String(cargo.edificio ?? ''),
      String(cargo.apartamento ?? ''),
      String(cargo.solicitante_nombre ?? ''),
      String(cargo.servicio ?? ''),
      String(cargo.fecha_realizacion ?? ''),
      String(cargo.importe ?? ''),
      String(cargo.forma_cobro ?? ''),
      String(cargo.estado ?? ''),
      String(cargo.autorizo ?? ''),
      'cargo',
      '',
    ]),
    ...ajustes.map((ajuste) => [
      String(ajuste.edificio ?? ''),
      String(ajuste.apartamento ?? ''),
      '',
      '',
      '',
      String(ajuste.importe ?? ''),
      '',
      String(ajuste.estado ?? ''),
      '',
      'ajuste',
      String(ajuste.motivo ?? ''),
    ]),
  ]
  await sql(
    `update cargo set estado = 'exportado', exportado_en = now()
     where id = any($1::uuid[]) and estado = 'aprobado'`,
    [cargos.filter((cargo) => cargo.estado === 'aprobado').map((cargo) => cargo.id)],
  )
  await sql(
    `insert into exportacion (empresa_id, edificio_id, periodo, formato, cantidad, generado_por)
     values ($1,$2,$3,$4,$5,$6)`,
    [empresaId ?? cargos[0]?.empresa_id ?? user.empresaId, edificioId || null, periodo, formato, rows.length - 1, user.id],
  )
  if (formato === 'xlsx') {
    const bytes = xlsxGastos(rows)
    return new Response(Buffer.from(bytes), {
      headers: {
        'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'content-disposition': `attachment; filename="gastos-${periodo}.xlsx"`,
      },
    })
  }
  return new Response(csvGastos(rows), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="gastos-${periodo}.csv"`,
    },
  })
}

async function respetarLimite(empresaId: string, tipo: 'edificios' | 'usuarios') {
  const rows = await sql<{ limite_edificios: number; limite_usuarios: number; usados_e: string; usados_u: string }>(
    `select coalesce(e.limite_edificios, p.limite_edificios) as limite_edificios,
            coalesce(e.limite_usuarios, p.limite_usuarios) as limite_usuarios,
            (select count(*) from edificio d where d.empresa_id = e.id and d.activo)::text as usados_e,
            (select count(*) from usuario u where u.empresa_id = e.id and u.activo)::text as usados_u
     from empresa e join plan p on p.id = e.plan_id where e.id = $1`,
    [empresaId],
  )
  const row = rows[0]
  if (!row) throw new HttpError('No encontrado', 404)
  if (tipo === 'edificios' && Number(row.usados_e) >= row.limite_edificios) {
    throw new HttpError(`Llegaste al límite de ${row.limite_edificios} edificios del plan`)
  }
  if (tipo === 'usuarios' && Number(row.usados_u) >= row.limite_usuarios) {
    throw new HttpError(`Llegaste al límite de ${row.limite_usuarios} usuarios del plan`)
  }
}

async function trabajosRealizados(url: URL, user: SessionUser) {
  if (user.rol !== 'admin_empresa' && user.rol !== 'admin_edificio') return fail('No tenés permiso para esta acción', 403)
  const desde = text(url.searchParams.get('desde'))
  const hasta = text(url.searchParams.get('hasta'))
  const edificioId = text(url.searchParams.get('edificioId'))
  const servicioId = text(url.searchParams.get('servicioId'))
  const trabajadorId = text(url.searchParams.get('trabajadorId'))
  if (!desde || !hasta) return fail('Elegí el período')
  const params: unknown[] = [user.esDemo, desde, hasta]
  let where = `s.es_demo = $1 and s.estado = 'finalizada' and coalesce(s.realizado_en, s.finalizado_en, s.inicio_en) >= $2::date and coalesce(s.realizado_en, s.finalizado_en, s.inicio_en) < ($3::date + interval '1 day')`
  if (user.rol === 'admin_empresa') {
    params.push(user.empresaId)
    where += ` and s.empresa_id = $${params.length}`
  } else {
    params.push(await edificiosAsignados(user))
    where += ` and s.edificio_id = any($${params.length}::uuid[])`
  }
  if (edificioId) {
    params.push(edificioId)
    where += ` and s.edificio_id = $${params.length}`
  }
  if (servicioId) {
    params.push(servicioId)
    where += ` and s.servicio_id = $${params.length}`
  }
  if (trabajadorId) {
    params.push(trabajadorId)
    where += ` and t.id = $${params.length}`
  }
  const rows = await sql(
    `select s.id, s.numero, coalesce(s.realizado_en, s.finalizado_en, s.inicio_en) as realizado_en,
            e.nombre as edificio, a.numero as apartamento, sv.nombre as servicio, t.nombre as trabajador, c.zona_horaria
     from solicitud s
     join edificio e on e.id = s.edificio_id
     join servicio sv on sv.id = s.servicio_id
     join configuracion_empresa c on c.empresa_id = s.empresa_id
     left join apartamento a on a.id = s.apartamento_id
     left join asignacion asig on asig.solicitud_id = s.id and asig.quitado_en is null
     left join trabajador t on t.id = asig.trabajador_id
     where ${where}
     order by realizado_en`,
    params,
  )
  if (text(url.searchParams.get('formato')) === 'xlsx') {
    const { xlsxGastos } = await import('./exportar-cargos')
    const { formatoPedido } = await import('./tiempo')
    const sheet = [
      ['Trabajador', 'Edificio', 'Apartamento', 'Servicio', 'Fecha y hora real'],
      ...rows.map((row) => [
        String(row.trabajador ?? ''),
        String(row.edificio ?? ''),
        String(row.apartamento ?? ''),
        String(row.servicio ?? ''),
        formatoPedido(String(row.realizado_en), String(row.zona_horaria)),
      ]),
    ]
    return new Response(Buffer.from(xlsxGastos(sheet)), {
      headers: {
        'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'content-disposition': 'attachment; filename="trabajos-realizados.xlsx"',
      },
    })
  }
  return json({ trabajos: rows })
}

async function reportes(url: URL, user: SessionUser) {
  if (user.rol !== 'admin_empresa' && user.rol !== 'admin_edificio') return fail('No tenés permiso para esta acción', 403)
  const desde = text(url.searchParams.get('desde'))
  const hasta = text(url.searchParams.get('hasta'))
  const edificioId = text(url.searchParams.get('edificioId'))
  if (!desde || !hasta) return fail('Elegí el período')
  const params: unknown[] = [user.esDemo, desde, hasta]
  let where = `s.es_demo = $1 and s.inicio_en >= $2::date and s.inicio_en < ($3::date + interval '1 day')`
  if (user.rol === 'admin_empresa') {
    params.push(user.empresaId)
    where += ` and s.empresa_id = $${params.length}`
  } else {
    const ids = await edificiosAsignados(user)
    params.push(ids)
    where += ` and s.edificio_id = any($${params.length}::uuid[])`
  }
  if (edificioId) {
    await requireEdificio(user, edificioId)
    params.push(edificioId)
    where += ` and s.edificio_id = $${params.length}`
  }
  const porEstado = await sql(
    `select s.estado, count(*)::int as cantidad from solicitud s where ${where} group by s.estado order by s.estado`,
    params,
  )
  const porEdificio = await sql(
    `select e.nombre as edificio, count(*)::int as cantidad
     from solicitud s join edificio e on e.id = s.edificio_id
     where ${where} group by e.nombre order by e.nombre`,
    params,
  )
  const porServicio = await sql(
    `select sv.nombre as servicio, count(*)::int as cantidad
     from solicitud s join servicio sv on sv.id = s.servicio_id
     where ${where} group by sv.nombre order by cantidad desc`,
    params,
  )
  const porCobro = await sql(
    `select s.forma_cobro, coalesce(sum(s.precio), 0)::text as importe, count(*)::int as cantidad
     from solicitud s where ${where} and s.estado = 'finalizada'
     group by s.forma_cobro order by s.forma_cobro`,
    params,
  )
  return json({ porEstado, porEdificio, porServicio, porCobro })
}

async function correrVencimientosSuave() {
  try {
    await correrVencimientos()
  } catch (error) {
    console.error('vencimientos', error instanceof Error ? error.message : error)
  }
}

function nuevoCodigo(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = randomBytes(4)
  return `EDI-${Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('')}`
}

function nextPeriod(periodo: string): string {
  const [year, month] = periodo.split('-').map(Number)
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`
}

