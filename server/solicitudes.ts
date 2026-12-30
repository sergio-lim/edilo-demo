import { sql, withServiceLock, withTransaction, type QueryFn } from './db'
import { auditar } from './auditoria'
import { crearCargoUnico } from './cargos'
import { assertTurnoLibre, assertVentanaLibre, condicionesDe, reservaHasta, ventanaFranja } from './disponibilidad'
import { formatoPedido, todayInZone } from './tiempo'
import { HttpError } from './http'
import { assertTransicion, estadoInicial, type Estado } from './maquina'
import { avisar, avisarRol } from './notificaciones'
import { formatInZone } from './tiempo'
import type { SessionUser } from './types'

export type SolicitudRow = {
  id: string
  numero: number
  empresa_id: string
  edificio_id: string
  servicio_id: string
  apartamento_id: string | null
  solicitante_usuario_id: string | null
  contacto_nombre: string
  contacto_telefono: string
  origen: string
  inicio_en: Date
  fin_en: Date
  estado: Estado
  estado_antes_propuesta: string | null
  tipo_precio: string
  precio: string | null
  moneda: string
  forma_cobro: string
  requiere_aprobacion: boolean
  reserva_vence_en: Date | null
  cancelacion_tardia: boolean
}

export async function crearSolicitud(
  user: SessionUser,
  input: {
    edificioId: string
    servicioId: string
    inicio: Date
    apartamentoId?: string | null
    membresiaId?: string | null
    solicitanteId?: string | null
    contactoNombre: string
    contactoTelefono: string
    origen: string
    confirmarDirecto?: boolean
    notas?: string
    franja?: string
    horaDefinida?: boolean
    fecha?: string
  },
): Promise<SolicitudRow> {
  return withServiceLock(input.servicioId, async (query) => {
    const edificioCfg = await query<{ modalidad: string; quien_pide: string }>(
      'select modalidad, quien_pide from edificio where id = $1',
      [input.edificioId],
    )
    if (user.rol === 'residente' && edificioCfg[0]?.quien_pide === 'administracion') {
      throw new HttpError('En este edificio los pedidos los carga la administración', 403)
    }
    let inicio = input.inicio
    let finForzado: Date | null = null
    const horaDefinida = input.horaDefinida !== false
    if (!horaDefinida) {
      if (!input.fecha) throw new HttpError('Elegí el día')
      const ventana = await ventanaFranja(input.servicioId, input.edificioId, input.fecha, input.franja || 'dia', query)
      inicio = ventana.inicio
      finForzado = ventana.fin
    }
    const cond = horaDefinida
      ? await assertTurnoLibre(input.servicioId, input.edificioId, inicio, query)
      : await assertVentanaLibre(input.servicioId, input.edificioId, inicio, finForzado!, query)
    const empresaId = cond.empresaId
    if (user.rol === 'residente') {
      const membresia = await query(
        `select id from membresia_residente where usuario_id = $1 and edificio_id = $2 and estado = 'aprobada'`,
        [user.id, input.edificioId],
      )
      if (membresia.length === 0) throw new HttpError('Tu registro en este edificio todavía no fue aprobado', 403)
    } else if (user.rol === 'admin_empresa') {
      if (user.empresaId !== empresaId) throw new HttpError('No encontrado', 404)
    } else if (user.rol === 'admin_edificio') {
      const assigned = await query(
        `select 1 from admin_edificio_asignacion where usuario_id = $1 and edificio_id = $2 and activo = true`,
        [user.id, input.edificioId],
      )
      if (assigned.length === 0) throw new HttpError('No encontrado', 404)
    } else {
      throw new HttpError('No tenés permiso para esta acción', 403)
    }

    let estado = estadoInicial(cond.tipoPrecio, cond.requiereAprobacion)
    if (user.rol === 'admin_edificio' && estado === 'pendiente_aprobacion') {
      estado = 'pendiente_confirmacion'
    }
    if (input.confirmarDirecto) {
      if (user.rol !== 'admin_empresa') throw new HttpError('No tenés permiso para esta acción', 403)
      if (cond.tipoPrecio === 'presupuesto' || cond.requiereAprobacion) {
        throw new HttpError('Este servicio necesita presupuesto o aprobación antes de confirmarse')
      }
      estado = 'confirmada'
    }

    const fin = finForzado ?? new Date(inicio.getTime() + cond.duracionMinutos * 60 * 1000)
    const numeroRows = await query<{ numero: number }>(
      'select coalesce(max(numero), 0) + 1 as numero from solicitud where empresa_id = $1',
      [empresaId],
    )
    const reserva = estado === 'confirmada' ? null : reservaHasta(inicio, cond.horasReserva)
    const inserted = await query<SolicitudRow>(
      `insert into solicitud (
         numero, empresa_id, edificio_id, servicio_id, apartamento_id, solicitante_usuario_id, solicitante_membresia_id,
         contacto_nombre, contacto_telefono, origen, creado_por_usuario_id, inicio_en, fin_en, estado,
         tipo_precio, precio, moneda, forma_cobro, requiere_aprobacion, reserva_vence_en, notas, es_demo,
         confirmado_por, confirmado_en, franja, hora_definida
       ) values (
         $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26
       ) returning *`,
      [
        numeroRows[0].numero,
        empresaId,
        input.edificioId,
        input.servicioId,
        input.apartamentoId ?? null,
        input.solicitanteId ?? (user.rol === 'residente' ? user.id : null),
        input.membresiaId ?? null,
        input.contactoNombre,
        input.contactoTelefono,
        input.origen,
        user.id,
        inicio.toISOString(),
        fin.toISOString(),
        estado,
        cond.tipoPrecio,
        cond.precio,
        cond.moneda,
        cond.formaCobro,
        cond.requiereAprobacion,
        reserva ? reserva.toISOString() : null,
        input.notas ?? null,
        user.esDemo,
        estado === 'confirmada' ? user.id : null,
        estado === 'confirmada' ? new Date().toISOString() : null,
        input.franja ?? null,
        horaDefinida,
      ],
    )
    const solicitud = inserted[0]
    await historial(query, solicitud, user.id, 'crear', null, estado, 'Solicitud enviada')
    await avisarRol(empresaId, 'admin_empresa', null, {
      solicitudId: solicitud.id,
      evento: 'solicitud_enviada',
      titulo: 'Solicitud nueva',
      mensaje: `Hay una solicitud nueva de ${input.contactoNombre}.`,
    }, query)
    if (solicitud.solicitante_usuario_id) {
      await avisar({
        empresaId,
        usuarioId: solicitud.solicitante_usuario_id,
        solicitudId: solicitud.id,
        evento: 'solicitud_enviada',
        titulo: 'Solicitud enviada',
        mensaje: 'Solicitud enviada. La empresa la tiene que confirmar.',
      }, query)
    }
    if (estado === 'pendiente_aprobacion') {
      await avisarRol(empresaId, 'admin_edificio', input.edificioId, {
        solicitudId: solicitud.id,
        evento: 'solicitud_enviada',
        titulo: 'Solicitud para aprobar',
        mensaje: `Hay una solicitud de ${input.contactoNombre} que espera aprobación.`,
      }, query)
    }
    await auditar({
      empresaId,
      usuarioId: user.id,
      accion: 'crear',
      entidad: 'solicitud',
      entidadId: solicitud.id,
      nuevo: { estado, precio: cond.precio },
    }, query)
    return solicitud
  })
}

export async function actuar(
  user: SessionUser,
  solicitudId: string,
  accion: string,
  body: Record<string, unknown>,
): Promise<SolicitudRow> {
  const current = await cargarVisible(user, solicitudId)
  await vencerSiCorresponde(current.id)
  const solicitud = await cargarVisible(user, solicitudId)

  if (accion === 'asignar') return asignar(user, solicitud, body)
  if (accion === 'cargo_extra') return cargoExtra(user, solicitud, body)

  try {
    assertTransicion(accion === 'rechazar' && solicitud.estado === 'pendiente_aprobacion' ? 'rechazar_aprobacion' : accion, solicitud.estado)
  } catch {
    throw new HttpError('Esa acción no corresponde al estado actual de la solicitud')
  }

  if (accion === 'proponer') {
    return withServiceLock(solicitud.servicio_id, (query) => aplicar(query, user, solicitud, accion, body))
  }
  return withTransaction((query) => aplicar(query, user, solicitud, accion, body))
}

async function aplicar(
  query: QueryFn,
  user: SessionUser,
  solicitud: SolicitudRow,
  accion: string,
  body: Record<string, unknown>,
): Promise<SolicitudRow> {
  const locked = await query<SolicitudRow>('select * from solicitud where id = $1 for update', [solicitud.id])
  const actual = locked[0]
  if (!actual) throw new HttpError('No encontrado', 404)
  const motivo = String(body.motivo ?? '').trim()
  const cond = await condicionesDe(actual.servicio_id, actual.edificio_id, query)

  if (accion === 'cargar_presupuesto') {
    exigir(user, ['admin_empresa'])
    const importe = String(body.importe ?? '')
    const detalle = String(body.detalle ?? '').trim()
    if (!importe || Number(importe) <= 0 || !detalle) throw new HttpError('Completá el importe y el detalle del presupuesto')
    await query(`update presupuesto set estado = 'reemplazado' where solicitud_id = $1 and estado = 'enviado'`, [actual.id])
    await query(
      `insert into presupuesto (empresa_id, solicitud_id, importe, detalle, estado, enviado_por)
       values ($1, $2, $3, $4, 'enviado', $5)`,
      [actual.empresa_id, actual.id, importe, detalle, user.id],
    )
    const reserva = reservaHasta(new Date(actual.inicio_en), cond.horasReserva)
    await query(`update solicitud set reserva_vence_en = $1, actualizado_en = now() where id = $2`, [reserva.toISOString(), actual.id])
    await historial(query, actual, user.id, accion, actual.estado, actual.estado, detalle)
    await avisar({
      empresaId: actual.empresa_id,
      usuarioId: actual.solicitante_usuario_id,
      solicitudId: actual.id,
      evento: 'presupuesto_cargado',
      titulo: 'Presupuesto cargado',
      mensaje: `La empresa cargó un presupuesto de ${importe}.`,
    }, query)
    return recargar(query, actual.id)
  }

  if (accion === 'aceptar_presupuesto') {
    await exigirSolicitante(user, actual)
    const presupuestos = await query<{ id: string; importe: string }>(
      `select id, importe from presupuesto where solicitud_id = $1 and estado = 'enviado'`,
      [actual.id],
    )
    if (!presupuestos[0]) throw new HttpError('No hay un presupuesto para aceptar')
    const destino = actual.requiere_aprobacion ? 'pendiente_aprobacion' : 'pendiente_confirmacion'
    const reserva = reservaHasta(new Date(actual.inicio_en), cond.horasReserva)
    await query(`update presupuesto set estado = 'aceptado', respondido_por = $1, respondido_en = now() where id = $2`, [
      user.id,
      presupuestos[0].id,
    ])
    await query(
      `update solicitud set estado = $1, precio = $2, reserva_vence_en = $3, actualizado_en = now() where id = $4`,
      [destino, presupuestos[0].importe, reserva.toISOString(), actual.id],
    )
    await historial(query, actual, user.id, accion, actual.estado, destino, null)
    await avisarRol(actual.empresa_id, 'admin_empresa', null, {
      solicitudId: actual.id,
      evento: 'presupuesto_aceptado',
      titulo: 'Presupuesto aceptado',
      mensaje: 'El solicitante aceptó el presupuesto.',
    }, query)
    return recargar(query, actual.id)
  }

  if (accion === 'rechazar_presupuesto' || accion === 'rechazar' || accion === 'rechazar_aprobacion') {
    if (!motivo) throw new HttpError('Escribí el motivo')
    if (accion === 'rechazar_aprobacion' || (accion === 'rechazar' && actual.estado === 'pendiente_aprobacion')) {
      exigir(user, ['admin_edificio', 'admin_empresa'])
    } else {
      if (accion === 'rechazar_presupuesto') await exigirSolicitante(user, actual)
      else exigir(user, ['admin_empresa'])
    }
    if (accion === 'rechazar_presupuesto') {
      await query(
        `update presupuesto set estado = 'rechazado', respondido_por = $1, respondido_en = now(), motivo_rechazo = $2
         where solicitud_id = $3 and estado = 'enviado'`,
        [user.id, motivo, actual.id],
      )
    }
    await query(
      `update solicitud set estado = 'rechazada', motivo_rechazo = $1, reserva_vence_en = null, actualizado_en = now() where id = $2`,
      [motivo, actual.id],
    )
    await historial(query, actual, user.id, 'rechazar', actual.estado, 'rechazada', motivo)
    await avisar({
      empresaId: actual.empresa_id,
      usuarioId: actual.solicitante_usuario_id,
      solicitudId: actual.id,
      evento: 'solicitud_rechazada',
      titulo: 'Solicitud rechazada',
      mensaje: `La solicitud fue rechazada. Motivo: ${motivo}`,
    }, query)
    await auditar({ empresaId: actual.empresa_id, usuarioId: user.id, accion: 'rechazar', entidad: 'solicitud', entidadId: actual.id, anterior: { estado: actual.estado }, nuevo: { estado: 'rechazada', motivo } }, query)
    return recargar(query, actual.id)
  }

  if (accion === 'aprobar') {
    exigir(user, ['admin_edificio', 'admin_empresa'])
    const reserva = reservaHasta(new Date(actual.inicio_en), cond.horasReserva)
    await query(
      `update solicitud set estado = 'pendiente_confirmacion', aprobado_por = $1, aprobado_en = now(), reserva_vence_en = $2, actualizado_en = now() where id = $3`,
      [user.id, reserva.toISOString(), actual.id],
    )
    await historial(query, actual, user.id, accion, actual.estado, 'pendiente_confirmacion', null)
    await avisar({
      empresaId: actual.empresa_id,
      usuarioId: actual.solicitante_usuario_id,
      solicitudId: actual.id,
      evento: 'solicitud_aprobada',
      titulo: 'Solicitud aprobada',
      mensaje: 'La administración aprobó la solicitud.',
    }, query)
    return recargar(query, actual.id)
  }

  if (accion === 'confirmar') {
    exigir(user, ['admin_empresa'])
    const definida = (actual as SolicitudRow & { hora_definida?: boolean }).hora_definida !== false
    if (!definida) {
      const inicio = new Date(String(body.inicio ?? ''))
      if (Number.isNaN(inicio.getTime())) throw new HttpError('Indicá la hora para confirmar')
      await assertTurnoLibre(actual.servicio_id, actual.edificio_id, inicio, query, actual.id)
      const fin = new Date(inicio.getTime() + cond.duracionMinutos * 60 * 1000)
      await query(`update solicitud set inicio_en = $1, fin_en = $2, hora_definida = true where id = $3`, [
        inicio.toISOString(),
        fin.toISOString(),
        actual.id,
      ])
    }
    await query(
      `update solicitud set estado = 'confirmada', confirmado_por = $1, confirmado_en = now(), reserva_vence_en = null, actualizado_en = now() where id = $2`,
      [user.id, actual.id],
    )
    await historial(query, actual, user.id, accion, actual.estado, 'confirmada', null)
    await avisar({
      empresaId: actual.empresa_id,
      usuarioId: actual.solicitante_usuario_id,
      solicitudId: actual.id,
      evento: 'solicitud_confirmada',
      titulo: 'Solicitud confirmada',
      mensaje: 'La empresa confirmó tu solicitud.',
    }, query)
    await auditar({ empresaId: actual.empresa_id, usuarioId: user.id, accion: 'confirmar', entidad: 'solicitud', entidadId: actual.id, anterior: { estado: actual.estado }, nuevo: { estado: 'confirmada' } }, query)
    return recargar(query, actual.id)
  }

  if (accion === 'proponer') {
    exigir(user, ['admin_empresa'])
    const inicio = new Date(String(body.inicio ?? ''))
    if (Number.isNaN(inicio.getTime())) throw new HttpError('Elegí el horario propuesto')
    await assertTurnoLibre(actual.servicio_id, actual.edificio_id, inicio, query, actual.id)
    const fin = new Date(inicio.getTime() + cond.duracionMinutos * 60 * 1000)
    const vence = reservaHasta(inicio, cond.horasPropuesta)
    await query(
      `insert into propuesta_cambio (empresa_id, solicitud_id, inicio_propuesto_en, fin_propuesto_en, mensaje, estado, vence_en, propuesta_por)
       values ($1,$2,$3,$4,$5,'pendiente',$6,$7)`,
      [actual.empresa_id, actual.id, inicio.toISOString(), fin.toISOString(), String(body.mensaje ?? '').trim() || null, vence.toISOString(), user.id],
    )
    await query(
      `update solicitud set estado = 'cambio_propuesto', estado_antes_propuesta = $1, reserva_vence_en = $2, actualizado_en = now() where id = $3`,
      [actual.estado, vence.toISOString(), actual.id],
    )
    const original = formatoPedido(new Date(actual.inicio_en), cond.zonaHoraria)
    const nuevo = formatoPedido(inicio, cond.zonaHoraria)
    await historial(query, actual, user.id, accion, actual.estado, 'cambio_propuesto', `De ${original} a ${nuevo}. ${String(body.mensaje ?? '')}`.trim())
    await avisar({
      empresaId: actual.empresa_id,
      usuarioId: actual.solicitante_usuario_id,
      solicitudId: actual.id,
      evento: 'cambio_propuesto',
      titulo: 'Cambio de horario propuesto',
      mensaje: `Horario original: ${original}. Horario nuevo: ${nuevo}. Podés aceptarlo o rechazarlo.`,
    }, query)
    return recargar(query, actual.id)
  }

  if (accion === 'aceptar_propuesta') {
    await exigirSolicitante(user, actual)
    const propuestas = await query<{ id: string; inicio_propuesto_en: Date; fin_propuesto_en: Date }>(
      `select id, inicio_propuesto_en, fin_propuesto_en from propuesta_cambio where solicitud_id = $1 and estado = 'pendiente'`,
      [actual.id],
    )
    if (!propuestas[0]) throw new HttpError('No hay una propuesta vigente')
    await query(`update propuesta_cambio set estado = 'aceptada', respondido_por = $1, respondido_en = now() where id = $2`, [user.id, propuestas[0].id])
    await query(
      `update solicitud set estado = 'confirmada', inicio_en = $1, fin_en = $2, reserva_vence_en = null, confirmado_en = coalesce(confirmado_en, now()), actualizado_en = now() where id = $3`,
      [new Date(propuestas[0].inicio_propuesto_en).toISOString(), new Date(propuestas[0].fin_propuesto_en).toISOString(), actual.id],
    )
    await historial(query, actual, user.id, accion, actual.estado, 'confirmada', null)
    await avisarRol(actual.empresa_id, 'admin_empresa', null, {
      solicitudId: actual.id,
      evento: 'propuesta_aceptada',
      titulo: 'Propuesta aceptada',
      mensaje: 'El solicitante aceptó el nuevo horario.',
    }, query)
    return recargar(query, actual.id)
  }

  if (accion === 'rechazar_propuesta') {
    await exigirSolicitante(user, actual)
    const destino = actual.estado_antes_propuesta === 'confirmada' ? 'confirmada' : 'pendiente_confirmacion'
    await query(`update propuesta_cambio set estado = 'rechazada', respondido_por = $1, respondido_en = now() where solicitud_id = $2 and estado = 'pendiente'`, [user.id, actual.id])
    const reserva = destino === 'confirmada' ? null : reservaHasta(new Date(actual.inicio_en), cond.horasReserva)
    await query(
      `update solicitud set estado = $1, reserva_vence_en = $2, actualizado_en = now() where id = $3`,
      [destino, reserva ? reserva.toISOString() : null, actual.id],
    )
    await historial(query, actual, user.id, accion, actual.estado, destino, null)
    await avisarRol(actual.empresa_id, 'admin_empresa', null, {
      solicitudId: actual.id,
      evento: 'propuesta_rechazada',
      titulo: 'Propuesta rechazada',
      mensaje: 'El solicitante rechazó el horario propuesto.',
    }, query)
    return recargar(query, actual.id)
  }

  if (accion === 'cancelar') {
    if (!motivo) throw new HttpError('Escribí el motivo')
    if (user.rol === 'residente' && actual.solicitante_usuario_id !== user.id) throw new HttpError('No encontrado', 404)
    if (user.rol === 'admin_edificio' || user.rol === 'admin_empresa' || user.rol === 'residente') {
      // permitido
    } else throw new HttpError('No tenés permiso para esta acción', 403)
    const horas = (new Date(actual.inicio_en).getTime() - Date.now()) / 36e5
    const tardia = actual.estado === 'confirmada' && horas < cond.horasCancelacion && user.rol !== 'admin_empresa'
    await query(`update propuesta_cambio set estado = 'cancelada' where solicitud_id = $1 and estado = 'pendiente'`, [actual.id])
    await query(
      `update solicitud set estado = 'cancelada', motivo_cancelacion = $1, cancelado_por_usuario_id = $2, cancelado_por_rol = $3,
              cancelado_en = now(), cancelacion_tardia = $4, reserva_vence_en = null, actualizado_en = now()
       where id = $5`,
      [motivo, user.id, user.rol, tardia, actual.id],
    )
    await historial(query, actual, user.id, accion, actual.estado, 'cancelada', motivo)
    if (actual.solicitante_usuario_id && actual.solicitante_usuario_id !== user.id) {
      await avisar({
        empresaId: actual.empresa_id,
        usuarioId: actual.solicitante_usuario_id,
        solicitudId: actual.id,
        evento: 'solicitud_cancelada',
        titulo: 'Solicitud cancelada',
        mensaje: `La solicitud fue cancelada. Motivo: ${motivo}`,
      }, query)
    }
    if (user.rol !== 'admin_empresa') {
      await avisarRol(actual.empresa_id, 'admin_empresa', null, {
        solicitudId: actual.id,
        evento: 'solicitud_cancelada',
        titulo: 'Solicitud cancelada',
        mensaje: `Se canceló la solicitud de ${actual.contacto_nombre}.`,
      }, query)
    }
    return recargar(query, actual.id)
  }

  if (accion === 'iniciar') {
    exigir(user, ['admin_empresa'])
    await query(`update solicitud set estado = 'en_ejecucion', iniciado_en = now(), actualizado_en = now() where id = $1`, [actual.id])
    await historial(query, actual, user.id, accion, actual.estado, 'en_ejecucion', null)
    return recargar(query, actual.id)
  }

  if (accion === 'finalizar') {
    exigir(user, ['admin_empresa'])
    if (!actual.precio) throw new HttpError('La solicitud no tiene un precio para generar el cargo')
    const asignado = await query('select id from asignacion where solicitud_id = $1 and quitado_en is null', [actual.id])
    if (asignado.length === 0) throw new HttpError('Asigná un trabajador antes de finalizar')
    const realizado = new Date(String(body.realizadoEn ?? ''))
    if (Number.isNaN(realizado.getTime())) throw new HttpError('Indicá la fecha y hora real de realización')
    const diaServicio = todayInZone(cond.zonaHoraria, new Date(actual.inicio_en))
    const hoy = todayInZone(cond.zonaHoraria)
    if (hoy < diaServicio) throw new HttpError('No se puede finalizar antes del día del servicio')
    await query(`update solicitud set estado = 'finalizada', finalizado_en = now(), realizado_en = $1, actualizado_en = now() where id = $2`, [
      realizado.toISOString(),
      actual.id,
    ])
    await crearCargoUnico(query, {
      solicitudId: actual.id,
      concepto: 'servicio',
      importe: actual.precio,
      fecha: realizado,
      zonaHoraria: cond.zonaHoraria,
    })
    await historial(query, actual, user.id, accion, actual.estado, 'finalizada', `Cargo de ${actual.precio}`)
    await avisar({
      empresaId: actual.empresa_id,
      usuarioId: actual.solicitante_usuario_id,
      solicitudId: actual.id,
      evento: 'solicitud_finalizada',
      titulo: 'Solicitud finalizada',
      mensaje: 'El servicio quedó finalizado.',
    }, query)
    return recargar(query, actual.id)
  }

  if (accion === 'no_realizada') {
    exigir(user, ['admin_empresa'])
    if (!motivo) throw new HttpError('Escribí el motivo')
    await query(
      `update solicitud set estado = 'no_realizada', motivo_no_realizada = $1, actualizado_en = now() where id = $2`,
      [motivo, actual.id],
    )
    await historial(query, actual, user.id, accion, actual.estado, 'no_realizada', motivo)
    await avisar({
      empresaId: actual.empresa_id,
      usuarioId: actual.solicitante_usuario_id,
      solicitudId: actual.id,
      evento: 'solicitud_no_realizada',
      titulo: 'Servicio no realizado',
      mensaje: `El servicio no se pudo hacer. Motivo: ${motivo}`,
    }, query)
    return recargar(query, actual.id)
  }

  throw new HttpError('Acción desconocida')
}

async function asignar(user: SessionUser, solicitud: SolicitudRow, body: Record<string, unknown>): Promise<SolicitudRow> {
  exigir(user, ['admin_empresa'])
  const trabajadorId = String(body.trabajadorId ?? '')
  const trabajadores = await sql<{ id: string; activo: boolean; nombre: string }>(
    'select id, activo, nombre from trabajador where id = $1 and empresa_id = $2',
    [trabajadorId, solicitud.empresa_id],
  )
  const trabajador = trabajadores[0]
  if (!trabajador || !trabajador.activo) throw new HttpError('Ese trabajador no está disponible')
  const puede = await sql(
    'select 1 from trabajador_servicio where trabajador_id = $1 and servicio_id = $2',
    [trabajadorId, solicitud.servicio_id],
  )
  if (puede.length === 0) throw new HttpError('Ese trabajador no realiza este servicio')
  const choques = await sql(
    `select s.id
     from asignacion a
     join solicitud s on s.id = a.solicitud_id
     where a.trabajador_id = $1 and a.quitado_en is null and s.id <> $2
       and s.estado in ('confirmada', 'en_ejecucion', 'pendiente_confirmacion', 'cambio_propuesto')
       and s.inicio_en < $4 and $3 < s.fin_en`,
    [trabajadorId, solicitud.id, new Date(solicitud.inicio_en).toISOString(), new Date(solicitud.fin_en).toISOString()],
  )
  if (choques.length > 0 && body.confirmarSuperposicion !== true) {
    throw new HttpError('Ese trabajador ya tiene otro trabajo en ese horario. Podés asignarlo igual si lo confirmás.', 409)
  }
  await withTransaction(async (query) => {
    await query(
      `update asignacion set quitado_en = now(), quitado_por = $1, motivo_cambio = $2
       where solicitud_id = $3 and quitado_en is null`,
      [user.id, String(body.motivo ?? '') || null, solicitud.id],
    )
    await query(
      `insert into asignacion (empresa_id, solicitud_id, trabajador_id, asignado_por, advertencia_superposicion)
       values ($1,$2,$3,$4,$5)`,
      [solicitud.empresa_id, solicitud.id, trabajadorId, user.id, choques.length > 0],
    )
    await historial(query, solicitud, user.id, 'asignar', solicitud.estado, solicitud.estado, trabajador.nombre)
    await auditar({
      empresaId: solicitud.empresa_id,
      usuarioId: user.id,
      accion: 'asignar',
      entidad: 'solicitud',
      entidadId: solicitud.id,
      nuevo: { trabajador: trabajador.nombre, superposicion: choques.length > 0 },
    }, query)
  })
  return (await sql<SolicitudRow>('select * from solicitud where id = $1', [solicitud.id]))[0]
}

async function cargoExtra(user: SessionUser, solicitud: SolicitudRow, body: Record<string, unknown>): Promise<SolicitudRow> {
  exigir(user, ['admin_empresa'])
  if (solicitud.estado !== 'cancelada' && solicitud.estado !== 'no_realizada') {
    throw new HttpError('Solo se puede generar este cargo si la solicitud fue cancelada tarde o no se realizó')
  }
  if (solicitud.estado === 'cancelada' && !solicitud.cancelacion_tardia) {
    throw new HttpError('Esta cancelación no habilita un cargo')
  }
  const importe = String(body.importe ?? solicitud.precio ?? '')
  if (!importe || Number(importe) <= 0) throw new HttpError('Indicá el importe')
  if (solicitud.precio && Number(importe) > Number(solicitud.precio)) throw new HttpError('El importe no puede superar el precio de la solicitud')
  const cond = await condicionesDe(solicitud.servicio_id, solicitud.edificio_id)
  await withTransaction(async (query) => {
    await crearCargoUnico(query, {
      solicitudId: solicitud.id,
      concepto: solicitud.estado === 'cancelada' ? 'cancelacion_tardia' : 'no_realizada',
      importe,
      fecha: new Date(solicitud.inicio_en),
      zonaHoraria: cond.zonaHoraria,
    })
  })
  return solicitud
}

export async function vencerSiCorresponde(solicitudId: string): Promise<void> {
  const rows = await sql<SolicitudRow>('select * from solicitud where id = $1', [solicitudId])
  const solicitud = rows[0]
  if (!solicitud) return
  const now = new Date()
  if (['pendiente_presupuesto', 'pendiente_aprobacion', 'pendiente_confirmacion'].includes(solicitud.estado)) {
    const vence = solicitud.reserva_vence_en ? new Date(solicitud.reserva_vence_en) : null
    if ((vence && vence <= now) || new Date(solicitud.inicio_en) <= now) {
      await marcarVencida(solicitud)
    }
  }
  if (solicitud.estado === 'cambio_propuesto') {
    const propuestas = await sql<{ id: string; vence_en: Date }>(
      `select id, vence_en from propuesta_cambio where solicitud_id = $1 and estado = 'pendiente'`,
      [solicitud.id],
    )
    const propuesta = propuestas[0]
    if (propuesta && new Date(propuesta.vence_en) <= now) {
      await sql(`update propuesta_cambio set estado = 'vencida' where id = $1`, [propuesta.id])
      if (solicitud.estado_antes_propuesta === 'confirmada') {
        await sql(`update solicitud set estado = 'confirmada', reserva_vence_en = null, actualizado_en = now() where id = $1`, [solicitud.id])
        await historial(sql, solicitud, null, 'vencer_propuesta', 'cambio_propuesto', 'confirmada', 'La propuesta venció')
      } else {
        await marcarVencida(solicitud)
      }
    }
  }
}

async function marcarVencida(solicitud: SolicitudRow) {
  await sql(`update propuesta_cambio set estado = 'vencida' where solicitud_id = $1 and estado = 'pendiente'`, [solicitud.id])
  await sql(`update solicitud set estado = 'vencida', reserva_vence_en = null, actualizado_en = now() where id = $1 and estado <> 'vencida'`, [solicitud.id])
  await historial(sql, solicitud, null, 'vencer', solicitud.estado, 'vencida', 'Venció el plazo de reserva')
  await avisar({
    empresaId: solicitud.empresa_id,
    usuarioId: solicitud.solicitante_usuario_id,
    solicitudId: solicitud.id,
    evento: 'solicitud_vencida',
    titulo: 'Solicitud vencida',
    mensaje: 'La solicitud venció porque no hubo respuesta a tiempo.',
  })
}

export async function correrVencimientos(): Promise<void> {
  const pendientes = await sql<{ id: string }>(
    `select id from solicitud
     where estado in ('pendiente_presupuesto', 'pendiente_aprobacion', 'pendiente_confirmacion', 'cambio_propuesto')`,
  )
  for (const row of pendientes) await vencerSiCorresponde(row.id)
  await sql(
    `update empresa set estado = 'prueba_vencida', actualizado_en = now()
     where estado = 'prueba' and prueba_hasta is not null and prueba_hasta < current_date`,
  )
}

async function cargarVisible(user: SessionUser, id: string): Promise<SolicitudRow> {
  const rows = await sql<SolicitudRow & { es_demo: boolean }>('select * from solicitud where id = $1', [id])
  const solicitud = rows[0]
  if (!solicitud || solicitud.es_demo !== user.esDemo) throw new HttpError('No encontrado', 404)
  if (user.rol === 'residente' && solicitud.solicitante_usuario_id !== user.id) throw new HttpError('No encontrado', 404)
  if (user.rol === 'admin_empresa' && solicitud.empresa_id !== user.empresaId) throw new HttpError('No encontrado', 404)
  if (user.rol === 'admin_edificio') {
    const assigned = await sql(
      `select 1 from admin_edificio_asignacion where usuario_id = $1 and edificio_id = $2 and activo = true`,
      [user.id, solicitud.edificio_id],
    )
    if (assigned.length === 0) throw new HttpError('No encontrado', 404)
  }
  if (user.rol === 'superadmin') throw new HttpError('No tenés permiso para esta acción', 403)
  return solicitud
}

async function exigirSolicitante(user: SessionUser, solicitud: SolicitudRow) {
  if (user.rol === 'residente' && solicitud.solicitante_usuario_id === user.id) return
  if (user.rol === 'admin_edificio') return
  if (user.rol === 'admin_empresa' && (solicitud.origen === 'telefono' || solicitud.origen === 'whatsapp' || solicitud.origen === 'empresa')) return
  throw new HttpError('No tenés permiso para esta acción', 403)
}

function exigir(user: SessionUser, roles: SessionUser['rol'][]) {
  if (!roles.includes(user.rol)) throw new HttpError('No tenés permiso para esta acción', 403)
}

async function historial(
  query: QueryFn,
  solicitud: { id: string; empresa_id: string },
  usuarioId: string | null,
  accion: string,
  anterior: string | null,
  nuevo: string | null,
  detalle: string | null,
) {
  await query(
    `insert into historial_solicitud (empresa_id, solicitud_id, tipo, estado_anterior, estado_nuevo, accion, usuario_id, detalle)
     values ($1,$2,'estado',$3,$4,$5,$6,$7)`,
    [solicitud.empresa_id, solicitud.id, anterior, nuevo, accion, usuarioId, detalle],
  )
}

async function recargar(query: QueryFn, id: string) {
  const rows = await query<SolicitudRow>('select * from solicitud where id = $1', [id])
  return rows[0]
}

export function telefonoWhatsapp(telefono: string, codigoPais = '598'): string {
  let digits = telefono.replace(/\D/g, '')
  if (digits.startsWith('0')) digits = digits.slice(1)
  if (!digits.startsWith(codigoPais)) digits = `${codigoPais}${digits}`
  return digits
}

export function textoWhatsapp(solicitud: {
  contacto_nombre: string
  servicio: string
  edificio: string
  apartamento: string | null
  inicio_en: Date
  precio: string | null
  zona: string
  estado: string
  direccion?: string
  trabajador?: string | null
  propuesto_en?: Date | null
}): string {
  const cuando = formatoPedido(new Date(solicitud.inicio_en), solicitud.zona)
  const apto = solicitud.apartamento ? `, apto ${solicitud.apartamento}` : ''
  if (solicitud.estado === 'cambio_propuesto' && solicitud.propuesto_en) {
    return `Hola ${solicitud.contacto_nombre}, para ${solicitud.servicio} en ${solicitud.edificio}${apto} el horario original es ${cuando} y te proponemos ${formatoPedido(solicitud.propuesto_en, solicitud.zona)}. Podés aceptarlo o rechazarlo en EDILO.`
  }
  if (solicitud.estado === 'confirmada' || solicitud.estado === 'en_ejecucion') {
    return `Hola ${solicitud.contacto_nombre}, te confirmamos ${solicitud.servicio} en ${solicitud.edificio}${apto} para ${cuando}. Precio: ${solicitud.precio ?? 'a presupuestar'}.`
  }
  if (solicitud.estado === 'finalizada') {
    return `Hola ${solicitud.contacto_nombre}, quedó finalizada ${solicitud.servicio} en ${solicitud.edificio}${apto}.`
  }
  if (solicitud.trabajador) {
    return `Hola ${solicitud.trabajador}, tenés asignada ${solicitud.servicio} en ${solicitud.edificio}${apto} para ${cuando}. Dirección: ${solicitud.direccion ?? ''}.`
  }
  return `Hola ${solicitud.contacto_nombre}, recibimos tu pedido de ${solicitud.servicio} en ${solicitud.edificio}${apto} para ${cuando}. La empresa lo tiene que confirmar.`
}
