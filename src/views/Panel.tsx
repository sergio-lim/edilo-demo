'use client'

import { Bell, Building2, CalendarDays, ClipboardList, Receipt, Settings, Users, Wrench } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { AppShell } from '../components/AppShell'
import { StatusPill } from '../components/StatusPill'
import { api } from '../lib/api'
import type { SessionUser } from '../types'
import { nombreEstado } from '../lib/estados'
import { EmptyState, ErrorText, Field, PrimaryButton, SecondaryButton } from '../ui'

type Row = Record<string, unknown>

const ESTADOS = [
  ['', 'Todos los estados'],
  ['pendiente_presupuesto', 'Pendiente de presupuesto'],
  ['pendiente_aprobacion', 'Pendiente de aprobación'],
  ['pendiente_confirmacion', 'Pendiente de confirmación'],
  ['cambio_propuesto', 'Cambio propuesto'],
  ['confirmada', 'Confirmada'],
  ['en_ejecucion', 'En ejecución'],
  ['finalizada', 'Finalizada'],
  ['rechazada', 'Rechazada'],
  ['cancelada', 'Cancelada'],
  ['vencida', 'Vencida'],
  ['no_realizada', 'No realizada'],
] as const

const ACTIVAS = new Set(['pendiente_presupuesto', 'pendiente_aprobacion', 'pendiente_confirmacion', 'cambio_propuesto', 'confirmada', 'en_ejecucion'])

export function Panel({ user, onLogout }: { user: SessionUser; onLogout: () => void }) {
  const nav = useMemo(() => navFor(user.rol), [user.rol])
  const [tab, setTab] = useState(nav[0]?.id ?? 'inicio')
  const [abrir, setAbrir] = useState<string | null>(null)
  const current = nav.find((item) => item.id === tab) ?? nav[0]

  useEffect(() => {
    setTab(nav[0]?.id ?? 'inicio')
    setAbrir(null)
  }, [user.id, user.rol, nav])

  function ir(next: string, solicitudId?: string) {
    setTab(next)
    setAbrir(solicitudId ?? null)
  }

  return (
    <AppShell
      user={user}
      roleLabel={roleLabel(user.rol)}
      contextLabel={user.empresaNombre ?? undefined}
      nav={nav}
      active={tab}
      onNavigate={(id) => ir(id)}
      title={current?.label ?? 'EDILO'}
      onLogout={onLogout}
    >
      {tab === 'inicio' && <Inicio user={user} onOpen={ir} />}
      {tab === 'solicitudes' && <Solicitudes user={user} abrir={abrir} />}
      {tab === 'aprobaciones' && <Aprobaciones onOpen={(id) => ir('solicitudes', id)} />}
      {tab === 'calendario' && <Calendario user={user} onOpen={(id) => ir('solicitudes', id)} />}
      {tab === 'edificios' && <Edificios user={user} />}
      {tab === 'servicios' && <Servicios />}
      {tab === 'trabajadores' && <Trabajadores />}
      {tab === 'cargos' && <Cargos user={user} />}
      {tab === 'reportes' && <Reportes user={user} />}
      {tab === 'avisos' && <Avisos onOpen={(id) => ir('solicitudes', id)} />}
      {tab === 'config' && <Configuracion user={user} />}
      {tab === 'auditoria' && <Auditoria />}
      {tab === 'empresas' && <Empresas />}
      {tab === 'perfil' && <Perfil onLogout={onLogout} />}
    </AppShell>
  )
}

function navFor(rol: SessionUser['rol']) {
  if (rol === 'residente') {
    return [
      { id: 'inicio', label: 'Inicio', shortLabel: 'Inicio', icon: ClipboardList },
      { id: 'solicitudes', label: 'Solicitudes', shortLabel: 'Solicitudes', icon: CalendarDays },
      { id: 'cargos', label: 'Cargos', shortLabel: 'Cargos', icon: Receipt },
      { id: 'avisos', label: 'Avisos', shortLabel: 'Avisos', icon: Bell },
      { id: 'perfil', label: 'Perfil', shortLabel: 'Perfil', icon: Users },
    ]
  }
  if (rol === 'admin_edificio') {
    return [
      { id: 'aprobaciones', label: 'Aprobaciones', shortLabel: 'Aprobar', icon: ClipboardList },
      { id: 'solicitudes', label: 'Solicitudes', shortLabel: 'Pedidos', icon: CalendarDays },
      { id: 'calendario', label: 'Calendario', shortLabel: 'Agenda', icon: CalendarDays },
      { id: 'edificios', label: 'Residentes', shortLabel: 'Gente', icon: Building2 },
      { id: 'cargos', label: 'Cargos', shortLabel: 'Cargos', icon: Receipt },
      { id: 'reportes', label: 'Reportes', shortLabel: 'Reportes', icon: Receipt },
    ]
  }
  if (rol === 'admin_empresa') {
    return [
      { id: 'inicio', label: 'Resumen', shortLabel: 'Hoy', icon: ClipboardList },
      { id: 'solicitudes', label: 'Solicitudes', shortLabel: 'Pedidos', icon: CalendarDays },
      { id: 'calendario', label: 'Calendario', shortLabel: 'Agenda', icon: CalendarDays },
      { id: 'edificios', label: 'Edificios', shortLabel: 'Edificios', icon: Building2 },
      { id: 'servicios', label: 'Servicios', shortLabel: 'Servicios', icon: Wrench },
      { id: 'trabajadores', label: 'Trabajadores', shortLabel: 'Equipo', icon: Users },
      { id: 'cargos', label: 'Gastos', shortLabel: 'Gastos', icon: Receipt },
      { id: 'reportes', label: 'Reportes', shortLabel: 'Reportes', icon: ClipboardList },
      { id: 'auditoria', label: 'Auditoría', shortLabel: 'Auditoría', icon: Settings },
      { id: 'config', label: 'Configuración', shortLabel: 'Ajustes', icon: Settings },
    ]
  }
  return [
    { id: 'empresas', label: 'Empresas', shortLabel: 'Empresas', icon: Building2 },
    { id: 'config', label: 'Planes y marca', shortLabel: 'Planes', icon: Settings },
    { id: 'inicio', label: 'Estadísticas', shortLabel: 'Datos', icon: ClipboardList },
    { id: 'auditoria', label: 'Auditoría', shortLabel: 'Auditoría', icon: Receipt },
  ]
}

function Inicio({ user, onOpen }: { user: SessionUser; onOpen: (tab: string, id?: string) => void }) {
  const [data, setData] = useState<Row | null>(null)
  const [error, setError] = useState('')
  const [pedir, setPedir] = useState(false)

  useEffect(() => {
    const path = user.rol === 'residente' ? 'residente/inicio' : user.rol === 'superadmin' ? 'super/estadisticas' : 'empresa/resumen'
    api<Row>(path).then(setData).catch((err: Error) => setError(err.message))
  }, [user.rol])

  if (user.rol === 'residente') {
    if (pedir) return <NuevaSolicitud user={user} onDone={() => onOpen('solicitudes')} />
    const membresias = (data?.membresias as Row[] | undefined) ?? []
    const solicitudes = (data?.solicitudes as Row[] | undefined) ?? []
    const aprobada = membresias.find((item) => item.estado === 'aprobada')
    const proxima = solicitudes.find((item) => item.estado === 'confirmada')
    const esperan = solicitudes.filter((item) => item.estado === 'cambio_propuesto' || item.estado === 'pendiente_presupuesto')
    return (
      <div className="space-y-4">
        <ErrorText message={error} />
        {!data && <p>Cargando…</p>}
        {aprobada && <p className="text-lg font-bold">{String(aprobada.edificio)} · apartamento {String(aprobada.apartamento)}</p>}
        {membresias.some((item) => item.estado === 'pendiente') && <EmptyState text="Tu registro está pendiente de aprobación." />}
        {proxima && (
          <button type="button" className="card-surface w-full rounded-2xl p-4 text-left" onClick={() => onOpen('solicitudes', String(proxima.id))}>
            <p className="text-sm text-muted">Próxima solicitud confirmada</p>
            <p className="font-bold">{String(proxima.servicio)} · {cuando(proxima.inicio_en)}</p>
          </button>
        )}
        {esperan.map((item) => (
          <button key={String(item.id)} type="button" className="card-surface w-full rounded-2xl p-4 text-left" onClick={() => onOpen('solicitudes', String(item.id))}>
            Espera tu respuesta: {String(item.servicio)}
          </button>
        ))}
        <p className="font-bold">Avisos sin leer: {String(data?.avisosSinLeer ?? 0)}</p>
        {aprobada && <PrimaryButton onClick={() => setPedir(true)}>Solicitar servicio</PrimaryButton>}
      </div>
    )
  }

  if (user.rol === 'admin_empresa') {
    const trabajos = (data?.trabajos as Row[] | undefined) ?? []
    return (
      <div className="space-y-3">
        <ErrorText message={error} />
        <ResumenBoton label={`Solicitudes por responder: ${String(data?.porResponder ?? '…')}`} onClick={() => onOpen('solicitudes')} />
        <ResumenBoton label={`Propuestas esperando respuesta: ${String(data?.propuestas ?? '…')}`} onClick={() => onOpen('solicitudes')} />
        <ResumenBoton label={`Residentes pendientes: ${String(data?.residentesPendientes ?? '…')}`} onClick={() => onOpen('edificios')} />
        <ResumenBoton label={`Cargos pendientes de aprobar: ${String(data?.cargosPendientes ?? '…')}`} onClick={() => onOpen('cargos')} />
        <h2 className="pt-2 text-lg font-extrabold">Trabajos de hoy y de mañana</h2>
        {trabajos.length === 0 && <EmptyState text="No hay trabajos para hoy ni para mañana." />}
        {trabajos.map((item) => (
          <button key={String(item.id)} type="button" className="card-surface w-full rounded-2xl px-4 py-3 text-left" onClick={() => onOpen('solicitudes', String(item.id))}>
            <StatusPill status={String(item.estado)} />
            <p className="mt-1 font-bold">{String(item.servicio)} · {String(item.edificio)}</p>
            <p className="text-sm text-muted">{cuando(item.inicio_en)}</p>
          </button>
        ))}
      </div>
    )
  }

  const empresas = (data?.empresas as Row[] | undefined) ?? []
  const servicios = (data?.servicios as Row[] | undefined) ?? []
  return (
    <div className="space-y-3">
      <ErrorText message={error} />
      <p className="text-lg font-bold">Solicitudes del mes: {String(data?.solicitudesMes ?? '…')}</p>
      {empresas.map((item) => <p key={String(item.estado)}>{String(item.estado)}: {String(item.cantidad)}</p>)}
      <h2 className="font-extrabold">Servicios más pedidos</h2>
      {servicios.map((item) => <p key={String(item.nombre)}>{String(item.nombre)}: {String(item.cantidad)}</p>)}
    </div>
  )
}

function ResumenBoton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="card-surface w-full rounded-2xl px-4 py-3 text-left font-bold">{label}</button>
}

function Aprobaciones({ onOpen }: { onOpen: (id: string) => void }) {
  const [rows, setRows] = useState<Row[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    api<{ solicitudes: Row[] }>('solicitudes')
      .then((data) => setRows(data.solicitudes.filter((item) => item.estado === 'pendiente_aprobacion' || item.estado === 'pendiente_presupuesto')))
      .catch((err: Error) => setError(err.message))
  }, [])
  return (
    <div className="space-y-3">
      <ErrorText message={error} />
      {rows.length === 0 && <EmptyState text="No hay solicitudes ni presupuestos esperando tu respuesta." />}
      {rows.map((row) => (
        <button key={String(row.id)} type="button" onClick={() => onOpen(String(row.id))} className="card-surface flex w-full items-center justify-between rounded-2xl px-4 py-4 text-left">
          <span className="font-bold">{String(row.servicio)} · {String(row.edificio)}</span>
          <StatusPill status={String(row.estado)} />
        </button>
      ))}
    </div>
  )
}

function Solicitudes({ user, abrir }: { user: SessionUser; abrir: string | null }) {
  const [rows, setRows] = useState<Row[]>([])
  const [selected, setSelected] = useState<string | null>(abrir)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [aviso, setAviso] = useState('')
  const [estado, setEstado] = useState('')
  const [edificioId, setEdificioId] = useState('')
  const [servicioId, setServicioId] = useState('')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [trabajadorId, setTrabajadorId] = useState('')
  const [edificios, setEdificios] = useState<Row[]>([])
  const [servicios, setServicios] = useState<Row[]>([])
  const [trabajadores, setTrabajadores] = useState<Row[]>([])

  async function load() {
    const params = new URLSearchParams()
    if (estado) params.set('estado', estado)
    if (edificioId) params.set('edificioId', edificioId)
    if (servicioId) params.set('servicioId', servicioId)
    if (desde) params.set('desde', desde)
    if (hasta) params.set('hasta', hasta)
    if (trabajadorId) params.set('trabajadorId', trabajadorId)
    const query = params.toString()
    const data = await api<{ solicitudes: Row[] }>(`solicitudes${query ? `?${query}` : ''}`)
    setRows(data.solicitudes)
  }

  useEffect(() => { setSelected(abrir) }, [abrir])
  useEffect(() => { load().catch((err: Error) => setError(err.message)) }, [estado, edificioId, servicioId, desde, hasta, trabajadorId])
  useEffect(() => {
    if (user.rol === 'residente') return
    api<{ edificios: Row[] }>('edificios').then((data) => setEdificios(data.edificios)).catch(() => undefined)
    if (user.rol === 'admin_empresa') {
      api<{ servicios: Row[] }>('servicios').then((data) => setServicios(data.servicios)).catch(() => undefined)
      api<{ trabajadores: Row[] }>('trabajadores').then((data) => setTrabajadores(data.trabajadores)).catch(() => undefined)
    }
  }, [user.rol])

  if (selected) return <Detalle id={selected} user={user} onBack={() => { setSelected(null); load().catch(() => undefined) }} />
  if (creating) {
    return <NuevaSolicitud user={user} onDone={() => { setCreating(false); setAviso('Solicitud enviada. La empresa la tiene que confirmar.'); load().catch(() => undefined) }} />
  }

  const activas = rows.filter((row) => ACTIVAS.has(String(row.estado)))
  const historial = rows.filter((row) => !ACTIVAS.has(String(row.estado)))

  return (
    <div className="space-y-3">
      <ErrorText message={error} />
      {aviso && <p className="font-bold text-navy">{aviso}</p>}
      {user.rol !== 'residente' && (
        <div className="grid gap-2 md:grid-cols-3">
          <Select label="Estado" value={estado} onChange={setEstado} options={ESTADOS.map(([id, label]) => ({ id, label }))} />
          <Select label="Edificio" value={edificioId} onChange={setEdificioId} options={[{ id: '', label: 'Todos los edificios' }, ...edificios.map((item) => ({ id: String(item.id), label: String(item.nombre) }))]} />
          {user.rol === 'admin_empresa' && (
            <>
              <Select label="Servicio" value={servicioId} onChange={setServicioId} options={[{ id: '', label: 'Todos los servicios' }, ...servicios.map((item) => ({ id: String(item.id), label: String(item.nombre) }))]} />
              <Select label="Trabajador" value={trabajadorId} onChange={setTrabajadorId} options={[{ id: '', label: 'Todos los trabajadores' }, { id: 'sin', label: 'Sin asignar' }, ...trabajadores.map((item) => ({ id: String(item.id), label: String(item.nombre) }))]} />
            </>
          )}
          <Field label="Desde" value={desde} onChange={setDesde} type="date" />
          <Field label="Hasta" value={hasta} onChange={setHasta} type="date" />
        </div>
      )}
      <PrimaryButton onClick={() => setCreating(true)}>{user.rol === 'residente' ? 'Solicitar servicio' : 'Nueva solicitud'}</PrimaryButton>
      {rows.length === 0 && <EmptyState text="Todavía no hay solicitudes. Pedí el primer servicio." />}
      {user.rol === 'residente' ? (
        <>
          <h2 className="font-extrabold">Activas</h2>
          {activas.map((row) => <SolicitudFila key={String(row.id)} row={row} onOpen={setSelected} />)}
          <h2 className="font-extrabold">Historial</h2>
          {historial.map((row) => <SolicitudFila key={String(row.id)} row={row} onOpen={setSelected} />)}
        </>
      ) : rows.map((row) => <SolicitudFila key={String(row.id)} row={row} onOpen={setSelected} />)}
    </div>
  )
}

function SolicitudFila({ row, onOpen }: { row: Row; onOpen: (id: string) => void }) {
  const porVencer = Boolean(row.reserva_vence_en) && new Date(String(row.reserva_vence_en)).getTime() - Date.now() < 6 * 3600_000 && ACTIVAS.has(String(row.estado))
  return (
    <button type="button" onClick={() => onOpen(String(row.id))} className="card-surface flex w-full items-center justify-between rounded-2xl px-4 py-4 text-left">
      <span>
        <span className="block font-bold">{String(row.servicio)}</span>
        <span className="text-sm text-muted">{String(row.edificio)} · {String(row.contacto_nombre)} · {cuando(row.inicio_en)}</span>
        {porVencer && <span className="mt-1 block text-sm font-bold text-rose-700">Por vencer</span>}
      </span>
      <StatusPill status={String(row.estado)} />
    </button>
  )
}

function NuevaSolicitud({ user, onDone }: { user: SessionUser; onDone: () => void }) {
  const [paso, setPaso] = useState(1)
  const [edificios, setEdificios] = useState<{ id: string; nombre: string }[]>([])
  const [edificioId, setEdificioId] = useState('')
  const [apartamentos, setApartamentos] = useState<Row[]>([])
  const [apartamentoId, setApartamentoId] = useState('')
  const [servicios, setServicios] = useState<Row[]>([])
  const [servicioId, setServicioId] = useState('')
  const [fecha, setFecha] = useState('')
  const [turnos, setTurnos] = useState<{ hora: string; inicio: string }[]>([])
  const [inicio, setInicio] = useState('')
  const [precio, setPrecio] = useState('')
  const [forma, setForma] = useState('')
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [origen, setOrigen] = useState('telefono')
  const [confirmar, setConfirmar] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const load = user.rol === 'residente'
      ? api<{ membresias: { edificio_id: string; edificio: string; estado: string }[] }>('residente/inicio').then((data) =>
          data.membresias.filter((item) => item.estado === 'aprobada').map((item) => ({ id: item.edificio_id, nombre: item.edificio })),
        )
      : api<{ edificios: { id: string; nombre: string }[] }>('edificios').then((data) => data.edificios)
    load.then((rows) => { setEdificios(rows); setEdificioId(rows[0]?.id ?? '') }).catch((err: Error) => setError(err.message))
  }, [user.rol])

  useEffect(() => {
    if (!edificioId) return
    api<{ servicios: Row[] }>(`servicios-edificio?edificioId=${edificioId}`).then((data) => {
      setServicios(data.servicios)
      setServicioId(String(data.servicios[0]?.id ?? ''))
    }).catch((err: Error) => setError(err.message))
    if (user.rol !== 'residente') {
      api<{ apartamentos: Row[] }>(`edificios/${edificioId}`).then((data) => {
        setApartamentos(data.apartamentos)
        setApartamentoId(String(data.apartamentos[0]?.id ?? ''))
      }).catch(() => undefined)
    }
  }, [edificioId, user.rol])

  useEffect(() => {
    if (!edificioId || !servicioId || !fecha) return
    api<{ turnos: { hora: string; inicio: string }[]; precio: string | null; tipoPrecio: string; formaCobro: string }>(
      `disponibilidad?edificioId=${edificioId}&servicioId=${servicioId}&fecha=${fecha}`,
    ).then((data) => {
      setTurnos(data.turnos)
      setPrecio(data.tipoPrecio === 'presupuesto' ? 'A presupuestar' : `$ ${data.precio ?? ''}`)
      setForma(data.formaCobro)
      setInicio('')
    }).catch((err: Error) => setError(err.message))
  }, [edificioId, servicioId, fecha])

  const servicio = servicios.find((item) => String(item.id) === servicioId)
  const turno = turnos.find((item) => item.inicio === inicio)

  return (
    <form className="space-y-4" onSubmit={async (event) => {
      event.preventDefault()
      if (paso < 3) { setPaso(paso + 1); return }
      setBusy(true)
      setError('')
      try {
        await api('solicitudes', {
          method: 'POST',
          body: JSON.stringify({
            edificioId, servicioId, inicio, apartamentoId: apartamentoId || undefined,
            contactoNombre: nombre, contactoTelefono: telefono, origen: user.rol === 'residente' ? 'app' : origen,
            confirmarDirecto: user.rol === 'admin_empresa' && confirmar,
          }),
        })
        onDone()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo enviar')
      } finally {
        setBusy(false)
      }
    }}>
      {paso === 1 && (
        <>
          <Select label="Edificio" value={edificioId} onChange={setEdificioId} options={edificios.map((item) => ({ id: item.id, label: item.nombre }))} />
          <Select label="Servicio" value={servicioId} onChange={setServicioId} options={servicios.map((item) => ({
            id: String(item.id),
            label: `${String(item.nombre)} · ${item.tipo_precio === 'presupuesto' ? 'A presupuestar' : `$ ${String(item.precio ?? '')}`}`,
          }))} />
        </>
      )}
      {paso === 2 && (
        <>
          <Field label="Día" value={fecha} onChange={setFecha} type="date" />
          <div className="flex flex-wrap gap-2">
            {turnos.map((item) => (
              <button key={item.inicio} type="button" onClick={() => setInicio(item.inicio)} className={`rounded-xl px-3 py-2 font-bold ${inicio === item.inicio ? 'bg-ink text-white' : 'bg-white'}`}>
                {item.hora}
              </button>
            ))}
          </div>
          {fecha && turnos.length === 0 && <EmptyState text="No hay turnos disponibles ese día. Elegí otra fecha." />}
        </>
      )}
      {paso === 3 && (
        <div className="card-surface space-y-1 rounded-2xl p-4">
          <p className="font-bold">{String(servicio?.nombre ?? '')}</p>
          <p>{fecha} {turno?.hora}</p>
          <p>Importe: {precio}</p>
          <p>Forma de cobro: {forma}</p>
          {user.rol !== 'residente' && (
            <>
              <Select label="Apartamento" value={apartamentoId} onChange={setApartamentoId} options={apartamentos.map((item) => ({ id: String(item.id), label: String(item.numero) }))} />
              <Field label="Nombre del vecino" value={nombre} onChange={setNombre} />
              <Field label="Teléfono" value={telefono} onChange={setTelefono} />
              <Select label="Origen" value={origen} onChange={setOrigen} options={[{ id: 'telefono', label: 'Teléfono' }, { id: 'whatsapp', label: 'WhatsApp' }, { id: 'otro', label: 'Otro' }]} />
              {user.rol === 'admin_empresa' && (
                <label className="flex items-center gap-2 font-bold">
                  <input type="checkbox" checked={confirmar} onChange={(event) => setConfirmar(event.target.checked)} />
                  Crear confirmada
                </label>
              )}
            </>
          )}
        </div>
      )}
      <ErrorText message={error} />
      <PrimaryButton type="submit" disabled={busy || (paso === 2 && !inicio) || (paso === 3 && !inicio)}>
        {paso < 3 ? 'Continuar' : 'Enviar solicitud'}
      </PrimaryButton>
      <SecondaryButton onClick={() => (paso === 1 ? onDone() : setPaso(paso - 1))}>{paso === 1 ? 'Volver' : 'Atrás'}</SecondaryButton>
    </form>
  )
}

function Detalle({ id, user, onBack }: { id: string; user: SessionUser; onBack: () => void }) {
  const [data, setData] = useState<Row | null>(null)
  const [error, setError] = useState('')
  const [motivo, setMotivo] = useState('')
  const [importe, setImporte] = useState('')
  const [detallePresupuesto, setDetallePresupuesto] = useState('')
  const [inicio, setInicio] = useState('')
  const [trabajadores, setTrabajadores] = useState<Row[]>([])
  const [busy, setBusy] = useState(false)

  async function load() {
    const detail = await api<Row>(`solicitudes/${id}`)
    setData(detail)
    if (user.rol === 'admin_empresa') {
      const team = await api<{ trabajadores: Row[] }>('trabajadores')
      setTrabajadores(team.trabajadores.filter((item) => item.activo))
    }
  }
  useEffect(() => { load().catch((err: Error) => setError(err.message)) }, [id])

  async function run(accion: string, extra: Row = {}, confirmarTexto?: string) {
    if (confirmarTexto && !window.confirm(confirmarTexto)) return
    setBusy(true)
    setError('')
    try {
      await api(`solicitudes/${id}/accion`, { method: 'POST', body: JSON.stringify({ accion, motivo, importe, inicio: inicio ? new Date(inicio).toISOString() : undefined, detalle: detallePresupuesto, ...extra }) })
      await load()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo completar'
      if (accion === 'asignar' && message.includes('otro trabajo') && extra.confirmarSuperposicion !== true) {
        if (window.confirm(`${message}`)) {
          await run('asignar', { ...extra, confirmarSuperposicion: true })
          return
        }
      }
      setError(message)
    } finally {
      setBusy(false)
    }
  }

  if (!data) return <p>Cargando…</p>
  const solicitud = data.solicitud as Row
  const estado = String(solicitud.estado)
  const asignaciones = (data.asignaciones as Row[]) ?? []
  const vigente = asignaciones.find((item) => !item.quitado_en)
  const puedeResponder = user.rol !== 'admin_empresa' || ['telefono', 'whatsapp', 'empresa'].includes(String(solicitud.origen))

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="font-bold text-navy">Volver</button>
      <h2 className="text-2xl font-extrabold">{String(solicitud.servicio)}</h2>
      <StatusPill status={estado} />
      <p>{String(solicitud.edificio)} · {String(solicitud.contacto_nombre)} · {cuando(solicitud.inicio_en)}</p>
      <p>Precio: {solicitud.precio ? `$ ${solicitud.precio}` : 'A presupuestar'}</p>
      <p>Forma de cobro: {String(solicitud.forma_cobro)}</p>
      <p>Trabajador: {vigente ? String(vigente.nombre) : 'Sin asignar'}</p>
      <ErrorText message={error} />
      <Field label="Motivo" value={motivo} onChange={setMotivo} />
      {user.rol === 'admin_empresa' && estado === 'pendiente_presupuesto' && (
        <>
          <Field label="Importe del presupuesto" value={importe} onChange={setImporte} />
          <Field label="Detalle del presupuesto" value={detallePresupuesto} onChange={setDetallePresupuesto} />
          <PrimaryButton disabled={busy} onClick={() => run('cargar_presupuesto')}>Cargar presupuesto</PrimaryButton>
        </>
      )}
      {estado === 'pendiente_presupuesto' && puedeResponder && (
        <div className="flex gap-2">
          <PrimaryButton disabled={busy} onClick={() => run('aceptar_presupuesto')}>Aceptar presupuesto</PrimaryButton>
          <SecondaryButton onClick={() => run('rechazar_presupuesto', {}, '¿Rechazar el presupuesto?')}>Rechazar presupuesto</SecondaryButton>
        </div>
      )}
      {estado === 'pendiente_aprobacion' && user.rol !== 'residente' && (
        <div className="flex gap-2">
          <PrimaryButton disabled={busy} onClick={() => run('aprobar')}>Aprobar</PrimaryButton>
          <SecondaryButton onClick={() => run('rechazar', {}, '¿Rechazar la solicitud?')}>Rechazar</SecondaryButton>
        </div>
      )}
      {user.rol === 'admin_empresa' && estado === 'pendiente_confirmacion' && <PrimaryButton disabled={busy} onClick={() => run('confirmar')}>Confirmar</PrimaryButton>}
      {user.rol === 'admin_empresa' && (estado === 'pendiente_confirmacion' || estado === 'pendiente_presupuesto') && (
        <SecondaryButton onClick={() => run('rechazar', {}, '¿Rechazar la solicitud?')}>Rechazar</SecondaryButton>
      )}
      {user.rol === 'admin_empresa' && (estado === 'pendiente_confirmacion' || estado === 'confirmada') && (
        <>
          <Field label="Nuevo horario" value={inicio} onChange={setInicio} type="datetime-local" />
          <SecondaryButton onClick={() => run('proponer', { mensaje: motivo })}>Proponer otro horario</SecondaryButton>
        </>
      )}
      {estado === 'cambio_propuesto' && puedeResponder && (
        <div className="flex gap-2">
          <PrimaryButton disabled={busy} onClick={() => run('aceptar_propuesta')}>Aceptar propuesta</PrimaryButton>
          <SecondaryButton onClick={() => run('rechazar_propuesta')}>Rechazar propuesta</SecondaryButton>
        </div>
      )}
      {user.rol === 'admin_empresa' && estado === 'confirmada' && <PrimaryButton disabled={busy} onClick={() => run('iniciar')}>Marcar en ejecución</PrimaryButton>}
      {user.rol === 'admin_empresa' && (estado === 'confirmada' || estado === 'en_ejecucion') && (
        <>
          <PrimaryButton disabled={busy} onClick={() => run('finalizar', {}, '¿Finalizar el servicio y generar el cargo?')}>Finalizar</PrimaryButton>
          <SecondaryButton onClick={() => run('no_realizada', {}, '¿Marcar como no realizada?')}>Marcar no realizada</SecondaryButton>
        </>
      )}
      {user.rol === 'admin_empresa' && (
        <Select
          label="Asignar trabajador"
          value=""
          onChange={(trabajadorId) => {
            if (!trabajadorId) return
            run('asignar', { trabajadorId, confirmarSuperposicion: false }).catch(() => undefined)
          }}
          options={[{ id: '', label: 'Elegir' }, ...trabajadores.map((item) => ({ id: String(item.id), label: String(item.nombre) }))]}
        />
      )}
      {ACTIVAS.has(estado) && estado !== 'en_ejecucion' && (
        <SecondaryButton onClick={() => run('cancelar', {}, '¿Cancelar esta solicitud? Si ya estaba confirmada y falta poco, la empresa puede cobrar.')}>Cancelar solicitud</SecondaryButton>
      )}
      {user.rol === 'admin_empresa' && (estado === 'cancelada' || estado === 'no_realizada') && (
        <>
          <Field label="Importe del cargo" value={importe} onChange={setImporte} />
          <PrimaryButton disabled={busy} onClick={() => run('cargo_extra', { importe: importe || solicitud.precio })}>Generar cargo</PrimaryButton>
        </>
      )}
      {typeof data.whatsapp === 'string' && user.rol !== 'residente' && (
        <a className="block font-bold text-navy" href={data.whatsapp} target="_blank" rel="noreferrer">Abrir WhatsApp</a>
      )}
      <h3 className="font-extrabold">Historial de asignaciones</h3>
      {asignaciones.map((item) => <p key={String(item.id)} className="text-sm">{String(item.nombre)} · {cuando(item.asignado_en)}{item.quitado_en ? ' · reemplazado' : ' · actual'}</p>)}
      <h3 className="font-extrabold">Línea de tiempo</h3>
      <ol className="space-y-2">
        {((data.historial as Row[]) ?? []).map((item) => (
          <li key={String(item.id)} className="text-sm">{cuando(item.creado_en)} — {nombreAccion(item.accion)}{item.detalle ? ` · ${String(item.detalle)}` : ''}</li>
        ))}
      </ol>
    </div>
  )
}

function Calendario({ user, onOpen }: { user: SessionUser; onOpen: (id: string) => void }) {
  const [desde, setDesde] = useState(new Date().toISOString().slice(0, 10))
  const [vista, setVista] = useState<'dia' | 'semana' | 'mes'>(user.rol === 'admin_edificio' ? 'semana' : 'semana')
  const [edificioId, setEdificioId] = useState('')
  const [trabajadorId, setTrabajadorId] = useState('')
  const [edificios, setEdificios] = useState<Row[]>([])
  const [trabajadores, setTrabajadores] = useState<Row[]>([])
  const [rows, setRows] = useState<Row[]>([])
  const [bloqueos, setBloqueos] = useState<Row[]>([])
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState('')
  const hasta = vista === 'dia' ? desde : vista === 'semana' ? addDaysIso(desde, 6) : lastDayOfMonth(desde)
  const vistas = user.rol === 'admin_edificio' ? (['semana', 'mes'] as const) : (['dia', 'semana', 'mes'] as const)

  async function load() {
    const params = new URLSearchParams({ desde: vista === 'mes' ? `${desde.slice(0, 7)}-01` : desde, hasta })
    if (edificioId) params.set('edificioId', edificioId)
    if (trabajadorId) params.set('trabajadorId', trabajadorId)
    if (user.rol === 'admin_empresa') {
      const data = await api<{ solicitudes: Row[]; bloqueos: Row[] }>(`calendario?${params}`)
      setRows(data.solicitudes)
      setBloqueos(data.bloqueos)
      return
    }
    const data = await api<{ solicitudes: Row[] }>('solicitudes')
    const inicio = vista === 'mes' ? `${desde.slice(0, 7)}-01` : desde
    setRows(data.solicitudes.filter((row) => {
      const fecha = String(row.inicio_en).slice(0, 10)
      if (edificioId && String(row.edificio_id) !== edificioId) return false
      return fecha >= inicio && fecha <= hasta
    }))
  }

  useEffect(() => { load().catch((err: Error) => setError(err.message)) }, [desde, hasta, vista, edificioId, trabajadorId, user.rol])
  useEffect(() => {
    api<{ edificios: Row[] }>('edificios').then((data) => setEdificios(data.edificios)).catch(() => undefined)
    if (user.rol === 'admin_empresa') api<{ trabajadores: Row[] }>('trabajadores').then((data) => setTrabajadores(data.trabajadores)).catch(() => undefined)
  }, [user.rol])

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {vistas.map((item) => (
          <button key={item} type="button" onClick={() => setVista(item)} className={`rounded-xl px-3 py-2 font-bold ${vista === item ? 'bg-ink text-white' : 'bg-white'}`}>
            {item === 'dia' ? 'Día' : item === 'semana' ? 'Semana' : 'Mes'}
          </button>
        ))}
      </div>
      <Field label="Desde" value={desde} onChange={setDesde} type="date" />
      <Select label="Edificio" value={edificioId} onChange={setEdificioId} options={[{ id: '', label: 'Todos los edificios' }, ...edificios.map((item) => ({ id: String(item.id), label: String(item.nombre) }))]} />
      {user.rol === 'admin_empresa' && (
        <Select label="Trabajador" value={trabajadorId} onChange={setTrabajadorId} options={[{ id: '', label: 'Todos los trabajadores' }, { id: 'sin', label: 'Sin asignar' }, ...trabajadores.map((item) => ({ id: String(item.id), label: String(item.nombre) }))]} />
      )}
      {user.rol === 'admin_empresa' && (
        <form className="flex flex-wrap gap-2" onSubmit={async (event) => {
          event.preventDefault()
          await api('bloqueos', { method: 'POST', body: JSON.stringify({ desde, hasta: desde, motivo, edificioId: edificioId || undefined }) })
          await load()
        }}>
          <Field label="Motivo del bloqueo" value={motivo} onChange={setMotivo} />
          <PrimaryButton type="submit">Bloquear día</PrimaryButton>
        </form>
      )}
      <ErrorText message={error} />
      {bloqueos.map((item) => (
        <div key={String(item.id)} className="flex items-center justify-between rounded-xl bg-slate-200 px-3 py-2 text-sm font-bold">
          <span>Día bloqueado: {String(item.fecha_desde)} {String(item.motivo ?? '')}</span>
          {user.rol === 'admin_empresa' && (
            <button type="button" onClick={async () => { await api('bloqueos/borrar', { method: 'POST', body: JSON.stringify({ id: item.id }) }); await load() }}>Desbloquear</button>
          )}
        </div>
      ))}
      {rows.length === 0 && <EmptyState text="No hay solicitudes en este período." />}
      {rows.map((row) => (
        <button key={String(row.id)} type="button" onClick={() => onOpen(String(row.id))} className="card-surface w-full rounded-2xl px-4 py-3 text-left">
          <StatusPill status={String(row.estado)} />
          <p className="mt-1 font-bold">{String(row.servicio)} · {String(row.edificio)}</p>
          <p className="text-sm text-muted">{cuando(row.inicio_en)} · {row.trabajador ? String(row.trabajador) : 'Sin asignar'}</p>
        </button>
      ))}
    </div>
  )
}

function Edificios({ user }: { user: SessionUser }) {
  const [rows, setRows] = useState<Row[]>([])
  const [nombre, setNombre] = useState('')
  const [direccion, setDireccion] = useState('')
  const [apto, setApto] = useState('')
  const [adminNombre, setAdminNombre] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [selected, setSelected] = useState('')
  const [detalle, setDetalle] = useState<{ apartamentos: Row[]; residentes: Row[]; administradores?: Row[]; servicios?: Row[] } | null>(null)
  const [precio, setPrecio] = useState('')
  const [error, setError] = useState('')

  async function load() {
    const data = await api<{ edificios: Row[] }>('edificios')
    setRows(data.edificios)
    if (!selected && data.edificios[0]) setSelected(String(data.edificios[0].id))
  }
  async function loadDetalle(id: string) {
    setDetalle(await api(`edificios/${id}`))
  }
  useEffect(() => { load().catch((err: Error) => setError(err.message)) }, [])
  useEffect(() => { if (selected) loadDetalle(selected).catch((err: Error) => setError(err.message)) }, [selected])

  const actual = rows.find((row) => String(row.id) === selected)
  const link = actual?.token ? `${window.location.origin}/registro?token=${actual.token}` : ''

  return (
    <div className="space-y-4">
      <ErrorText message={error} />
      {user.rol === 'admin_empresa' && (
        <form className="space-y-3" onSubmit={async (event) => {
          event.preventDefault()
          await api('edificios', { method: 'POST', body: JSON.stringify({ nombre, direccion }) })
          setNombre(''); setDireccion('')
          await load()
        }}>
          <Field label="Nombre del edificio" value={nombre} onChange={setNombre} />
          <Field label="Dirección" value={direccion} onChange={setDireccion} />
          <PrimaryButton type="submit">Crear edificio</PrimaryButton>
        </form>
      )}
      {rows.map((row) => (
        <button key={String(row.id)} type="button" onClick={() => setSelected(String(row.id))} className={`card-surface w-full rounded-2xl px-4 py-3 text-left ${selected === String(row.id) ? 'ring-2 ring-ink' : ''}`}>
          <p className="font-bold">{String(row.nombre)}</p>
          <p className="text-sm text-muted">{String(row.apartamentos)} apartamentos · {String(row.pendientes)} pendientes · código {String(row.codigo ?? '')}</p>
        </button>
      ))}
      {actual && user.rol === 'admin_empresa' && (
        <form className="space-y-2" onSubmit={async (event) => {
          event.preventDefault()
          await api('edificios/editar', { method: 'POST', body: JSON.stringify({ edificioId: selected, nombre: actual.nombre, direccion: actual.direccion }) })
          await load()
        }}>
          <Field label="Editar nombre" value={String(actual.nombre)} onChange={(value) => setRows(rows.map((row) => String(row.id) === selected ? { ...row, nombre: value } : row))} />
          <Field label="Editar dirección" value={String(actual.direccion)} onChange={(value) => setRows(rows.map((row) => String(row.id) === selected ? { ...row, direccion: value } : row))} />
          <PrimaryButton type="submit">Guardar edificio</PrimaryButton>
          <SecondaryButton onClick={async () => {
            if (!window.confirm('¿Desactivar este edificio? El historial se conserva.')) return
            await api('edificios/desactivar', { method: 'POST', body: JSON.stringify({ edificioId: selected }) })
            await load()
          }}>Desactivar edificio</SecondaryButton>
        </form>
      )}
      {actual && (
        <div className="card-surface space-y-3 rounded-2xl p-4">
          <p className="font-bold">Código {String(actual.codigo ?? '')}</p>
          {link && <QRCodeSVG value={link} size={140} />}
          <p className="break-all text-sm">{link}</p>
          <SecondaryButton onClick={async () => { await api('invitaciones/renovar', { method: 'POST', body: JSON.stringify({ edificioId: selected }) }); await load() }}>Renovar invitación</SecondaryButton>
        </div>
      )}
      {user.rol === 'admin_empresa' && selected && (
        <>
          <form className="flex gap-2" onSubmit={async (event) => {
            event.preventDefault()
            await api('apartamentos', { method: 'POST', body: JSON.stringify({ edificioId: selected, numero: apto }) })
            setApto('')
            await loadDetalle(selected)
          }}>
            <Field label="Apartamento" value={apto} onChange={setApto} />
            <PrimaryButton type="submit">Agregar</PrimaryButton>
          </form>
          <form className="space-y-2" onSubmit={async (event) => {
            event.preventDefault()
            await api('admins-edificio', { method: 'POST', body: JSON.stringify({ edificioId: selected, nombre: adminNombre, email: adminEmail, password: adminPassword }) })
            setAdminNombre(''); setAdminEmail(''); setAdminPassword('')
            await loadDetalle(selected)
          }}>
            <Field label="Administrador del edificio" value={adminNombre} onChange={setAdminNombre} />
            <Field label="Correo del administrador" value={adminEmail} onChange={setAdminEmail} type="email" />
            <Field label="Contraseña inicial" value={adminPassword} onChange={setAdminPassword} type="password" />
            <PrimaryButton type="submit">Crear administrador</PrimaryButton>
          </form>
        </>
      )}
      {detalle?.administradores?.map((item) => <p key={String(item.id)}>{String(item.nombre)} · {String(item.email)}</p>)}
      {detalle?.apartamentos.map((item) => <p key={String(item.id)}>Apartamento {String(item.numero)}</p>)}
      {detalle?.servicios?.map((item) => (
        <div key={String(item.id)} className="card-surface rounded-2xl px-4 py-3">
          <p className="font-bold">{String(item.nombre)}</p>
          <p className="text-sm">{item.precio ? `$ ${String(item.precio)}` : 'A presupuestar'} · {String(item.forma_cobro)} · {item.requiere_aprobacion ? 'Requiere aprobación' : 'Sin aprobación'}</p>
          {user.rol === 'admin_empresa' && (
            <form className="mt-2 flex gap-2" onSubmit={async (event) => {
              event.preventDefault()
              await api('servicios/edificio', { method: 'POST', body: JSON.stringify({ edificioId: selected, servicioId: item.id, precio, habilitado: true }) })
              await loadDetalle(selected)
            }}>
              <Field label="Precio en este edificio" value={precio} onChange={setPrecio} />
              <PrimaryButton type="submit">Guardar precio</PrimaryButton>
            </form>
          )}
        </div>
      ))}
      {detalle?.residentes.map((item) => (
        <div key={String(item.id)} className="card-surface flex items-center justify-between gap-2 rounded-2xl px-4 py-3">
          <span>{String(item.nombre)} · {String(item.apartamento)} · {String(item.estado)}</span>
          <span className="flex gap-2">
            {item.estado === 'pendiente' && (
              <>
                <button type="button" className="font-bold text-navy" onClick={async () => { await api('residentes/estado', { method: 'POST', body: JSON.stringify({ membresiaId: item.id, estado: 'aprobada' }) }); await loadDetalle(selected) }}>Aprobar</button>
                <button type="button" className="font-bold text-rose-700" onClick={async () => {
                  const motivo = window.prompt('Motivo del rechazo')
                  if (!motivo) return
                  await api('residentes/estado', { method: 'POST', body: JSON.stringify({ membresiaId: item.id, estado: 'rechazada', motivo }) })
                  await loadDetalle(selected)
                }}>Rechazar</button>
              </>
            )}
            {item.estado === 'aprobada' && (
              <button type="button" className="font-bold" onClick={async () => {
                if (!window.confirm('¿Desactivar a este residente?')) return
                await api('residentes/estado', { method: 'POST', body: JSON.stringify({ membresiaId: item.id, estado: 'desactivada' }) })
                await loadDetalle(selected)
              }}>Desactivar</button>
            )}
          </span>
        </div>
      ))}
    </div>
  )
}

function Servicios() {
  const [data, setData] = useState<{ servicios: Row[]; horarios: Row[]; bloqueos: Row[] } | null>(null)
  const [nombre, setNombre] = useState('')
  const [precio, setPrecio] = useState('1500')
  const [duracion, setDuracion] = useState('120')
  const [capacidad, setCapacidad] = useState('1')
  const [tipo, setTipo] = useState('fijo')
  const [cobro, setCobro] = useState('apartamento')
  const [aprobacion, setAprobacion] = useState(false)
  const [editId, setEditId] = useState('')
  const [desde, setDesde] = useState('08:00')
  const [hasta, setHasta] = useState('22:00')
  const [error, setError] = useState('')
  async function load() { setData(await api('servicios')) }
  useEffect(() => { load().catch((err: Error) => setError(err.message)) }, [])

  return (
    <div className="space-y-4">
      <ErrorText message={error} />
      <form className="space-y-3" onSubmit={async (event) => {
        event.preventDefault()
        const saved = await api<{ id: string }>('servicios', { method: 'POST', body: JSON.stringify({ id: editId || undefined, nombre, duracionMinutos: duracion, precioBase: tipo === 'fijo' ? precio : '', tipoPrecio: tipo, formaCobro: cobro, capacidad, requiereAprobacion: aprobacion }) })
        await api('horarios', { method: 'POST', body: JSON.stringify({ servicioId: saved.id, franjas: Array.from({ length: 7 }, (_, dia) => ({ dia, desde, hasta })) }) })
        setNombre(''); setEditId('')
        await load()
      }}>
        <Field label="Nombre del servicio" value={nombre} onChange={setNombre} />
        <Field label="Duración en minutos" value={duracion} onChange={setDuracion} />
        <Field label="Capacidad" value={capacidad} onChange={setCapacidad} />
        <Select label="Tipo de precio" value={tipo} onChange={setTipo} options={[{ id: 'fijo', label: 'Fijo' }, { id: 'presupuesto', label: 'A presupuestar' }]} />
        <Field label="Precio base" value={precio} onChange={setPrecio} />
        <Select label="Forma de cobro" value={cobro} onChange={setCobro} options={[{ id: 'apartamento', label: 'Cargo al apartamento' }, { id: 'particular', label: 'Pago particular' }, { id: 'administracion', label: 'Cargo a la administración' }, { id: 'gastos_comunes', label: 'Gastos comunes' }]} />
        <label className="flex items-center gap-2 font-bold"><input type="checkbox" checked={aprobacion} onChange={(event) => setAprobacion(event.target.checked)} /> Requiere aprobación</label>
        <Field label="Horario desde" value={desde} onChange={setDesde} type="time" />
        <Field label="Horario hasta" value={hasta} onChange={setHasta} type="time" />
        <PrimaryButton type="submit">{editId ? 'Guardar servicio' : 'Crear servicio'}</PrimaryButton>
      </form>
      {data?.servicios.map((item) => (
        <div key={String(item.id)} className="card-surface rounded-2xl px-4 py-3">
          <p className="font-bold">{String(item.nombre)} · {String(item.duracion_minutos)} min · capacidad {String(item.capacidad)}</p>
          <p className="text-sm">{String(item.tipo_precio)} · {item.precio_base ? `$ ${String(item.precio_base)}` : 'A presupuestar'} · {String(item.forma_cobro)}</p>
          <button type="button" className="mt-2 font-bold text-navy" onClick={() => {
            setEditId(String(item.id)); setNombre(String(item.nombre)); setDuracion(String(item.duracion_minutos)); setCapacidad(String(item.capacidad)); setTipo(String(item.tipo_precio)); setPrecio(String(item.precio_base ?? '')); setCobro(String(item.forma_cobro)); setAprobacion(Boolean(item.requiere_aprobacion))
          }}>Editar</button>
          <button type="button" className="ml-3 font-bold" onClick={async () => {
            if (!window.confirm('¿Desactivar este servicio?')) return
            await api('servicios/desactivar', { method: 'POST', body: JSON.stringify({ id: item.id }) })
            await load()
          }}>Desactivar</button>
        </div>
      ))}
    </div>
  )
}

function Trabajadores() {
  const [rows, setRows] = useState<Row[]>([])
  const [vinculos, setVinculos] = useState<Row[]>([])
  const [servicios, setServicios] = useState<Row[]>([])
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [editId, setEditId] = useState('')
  async function load() {
    const data = await api<{ trabajadores: Row[]; servicios: Row[] }>('trabajadores')
    setRows(data.trabajadores)
    setVinculos(data.servicios)
  }
  useEffect(() => {
    load().catch(() => undefined)
    api<{ servicios: Row[] }>('servicios').then((data) => setServicios(data.servicios)).catch(() => undefined)
  }, [])
  return (
    <div className="space-y-4">
      <form className="space-y-3" onSubmit={async (event) => {
        event.preventDefault()
        await api('trabajadores', { method: 'POST', body: JSON.stringify({ id: editId || undefined, nombre, telefono, servicioIds: servicios.map((item) => item.id), activo: true }) })
        setNombre(''); setTelefono(''); setEditId('')
        await load()
      }}>
        <Field label="Nombre" value={nombre} onChange={setNombre} />
        <Field label="Teléfono" value={telefono} onChange={setTelefono} />
        <PrimaryButton type="submit">{editId ? 'Guardar trabajador' : 'Agregar trabajador'}</PrimaryButton>
      </form>
      {rows.map((row) => (
        <div key={String(row.id)} className="card-surface rounded-2xl px-4 py-3">
          <p className="font-bold">{String(row.nombre)} · {row.activo ? 'Activo' : 'Inactivo'}</p>
          <p className="text-sm text-muted">{vinculos.filter((item) => item.trabajador_id === row.id).map((item) => String(servicios.find((servicio) => servicio.id === item.servicio_id)?.nombre ?? '')).filter(Boolean).join(', ') || 'Sin servicios'}</p>
          <button type="button" className="mt-2 font-bold text-navy" onClick={() => { setEditId(String(row.id)); setNombre(String(row.nombre)); setTelefono(String(row.telefono)) }}>Editar</button>
          {Boolean(row.activo) && (
            <button type="button" className="ml-3 font-bold" onClick={async () => {
              if (!window.confirm('¿Desactivar este trabajador?')) return
              await api('trabajadores', { method: 'POST', body: JSON.stringify({ id: row.id, nombre: row.nombre, telefono: row.telefono, activo: false, servicioIds: [] }) })
              await load()
            }}>Desactivar</button>
          )}
        </div>
      ))}
    </div>
  )
}

function Cargos({ user }: { user: SessionUser }) {
  const [rows, setRows] = useState<Row[]>([])
  const [edificios, setEdificios] = useState<Row[]>([])
  const [cierres, setCierres] = useState<Row[]>([])
  const [ajustes, setAjustes] = useState<Row[]>([])
  const [edificioId, setEdificioId] = useState('')
  const [periodo, setPeriodo] = useState(new Date().toISOString().slice(0, 7))
  const [importe, setImporte] = useState('')
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const exportQuery = `periodo=${periodo}&edificioId=${edificioId}`

  async function load() {
    const data = await api<{ cargos: Row[] }>(`cargos?periodo=${periodo}${edificioId ? `&edificioId=${edificioId}` : ''}`)
    setRows(data.cargos)
    if (user.rol !== 'residente') {
      const closed = await api<{ cierres: Row[] }>(`cierres${edificioId ? `?edificioId=${edificioId}` : ''}`)
      setCierres(closed.cierres)
    }
    if (user.rol === 'admin_empresa') {
      const extra = await api<{ ajustes: Row[] }>(`ajustes?periodo=${periodo}${edificioId ? `&edificioId=${edificioId}` : ''}`)
      setAjustes(extra.ajustes)
    }
  }
  useEffect(() => {
    if (user.rol !== 'residente') api<{ edificios: Row[] }>('edificios').then((data) => { setEdificios(data.edificios); if (!edificioId && data.edificios[0]) setEdificioId(String(data.edificios[0].id)) }).catch(() => undefined)
  }, [user.rol])
  useEffect(() => { load().catch((err: Error) => setError(err.message)) }, [periodo, edificioId])

  return (
    <div className="space-y-3">
      <Field label="Mes" value={periodo} onChange={setPeriodo} type="month" />
      {user.rol !== 'residente' && <Select label="Edificio" value={edificioId} onChange={setEdificioId} options={edificios.map((item) => ({ id: String(item.id), label: String(item.nombre) }))} />}
      <ErrorText message={error} />
      {aviso && <p className="font-bold text-navy">{aviso}</p>}
      {user.rol !== 'residente' && edificioId && (
        <div className="flex flex-wrap gap-3">
          <a className="font-bold text-navy" href={`/api/exportar?${exportQuery}&formato=csv`}>Descargar CSV</a>
          <a className="font-bold text-navy" href={`/api/exportar?${exportQuery}&formato=xlsx`}>Descargar Excel</a>
          {user.rol === 'admin_empresa' && (
            <button type="button" className="font-bold text-navy" onClick={async () => {
              if (!window.confirm('¿Cerrar el mes de este edificio? Los cargos quedan bloqueados.')) return
              try {
                const result = await api<{ pendientes: number }>('cierres', { method: 'POST', body: JSON.stringify({ edificioId, periodo }) })
                setError('')
                setAviso(result.pendientes > 0 ? `Mes cerrado. Quedaron ${result.pendientes} cargos pendientes.` : 'Mes cerrado.')
                await load()
              } catch (err) {
                setError(err instanceof Error ? err.message : 'No se pudo cerrar')
              }
            }}>Cerrar mes</button>
          )}
        </div>
      )}
      {rows.length === 0 && <EmptyState text="No hay cargos en este mes." />}
      {rows.map((row) => (
        <div key={String(row.id)} className="card-surface rounded-2xl px-4 py-3">
          <p className="font-bold">{String(row.edificio)} · {String(row.apartamento ?? '')} · $ {String(row.importe)}</p>
          <p className="text-sm text-muted">{nombreEstado(row.estado)} · {nombreEstado(row.forma_cobro)} · {String(row.solicitante_nombre)}{row.cierre_id ? ' · Mes cerrado' : ''}</p>
          {user.rol !== 'residente' && row.estado === 'pendiente' && !row.cierre_id && (
            <span className="mt-2 flex gap-3">
              <button type="button" className="font-bold text-navy" onClick={async () => { await api('cargos/accion', { method: 'POST', body: JSON.stringify({ cargoId: row.id, accion: 'aprobar' }) }); await load() }}>Aprobar</button>
              <button type="button" className="font-bold text-rose-700" onClick={async () => {
                const razon = window.prompt('Motivo para anular el cargo')
                if (!razon) return
                await api('cargos/accion', { method: 'POST', body: JSON.stringify({ cargoId: row.id, accion: 'anular', motivo: razon }) })
                await load()
              }}>Rechazar</button>
            </span>
          )}
          {user.rol === 'admin_empresa' && !row.cierre_id && (row.estado === 'aprobado' || row.estado === 'exportado') && (
            <button type="button" className="mt-2 font-bold text-navy" onClick={async () => { await api('cargos/accion', { method: 'POST', body: JSON.stringify({ cargoId: row.id, accion: 'pagar' }) }); await load() }}>Marcar pagado</button>
          )}
        </div>
      ))}
      {cierres.length > 0 && <h2 className="font-extrabold">Cierres realizados</h2>}
      {cierres.map((item) => <p key={String(item.id)}>{String(item.edificio)} · {String(item.periodo)} · $ {String(item.total_cargos)}</p>)}
      {user.rol === 'admin_empresa' && cierres[0] && (
        <form className="space-y-2" onSubmit={async (event) => {
          event.preventDefault()
          await api('ajustes', { method: 'POST', body: JSON.stringify({ edificioId, cierreId: cierres[0].id, importe, motivo }) })
          setImporte(''); setMotivo('')
          await load()
        }}>
          <Field label="Importe del ajuste" value={importe} onChange={setImporte} />
          <Field label="Motivo del ajuste" value={motivo} onChange={setMotivo} />
          <PrimaryButton type="submit">Crear ajuste</PrimaryButton>
        </form>
      )}
      {ajustes.map((item) => <p key={String(item.id)}>Ajuste $ {String(item.importe)} · {String(item.motivo)}</p>)}
    </div>
  )
}

function Reportes({ user }: { user: SessionUser }) {
  const hoy = new Date().toISOString().slice(0, 10)
  const [desde, setDesde] = useState(`${hoy.slice(0, 7)}-01`)
  const [hasta, setHasta] = useState(hoy)
  const [edificioId, setEdificioId] = useState('')
  const [edificios, setEdificios] = useState<Row[]>([])
  const [data, setData] = useState<Row | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { api<{ edificios: Row[] }>('edificios').then((result) => setEdificios(result.edificios)).catch(() => undefined) }, [])
  useEffect(() => {
    if (desde > hasta) {
      setError('La fecha desde no puede ser posterior a la fecha hasta.')
      setData(null)
      return
    }
    setError('')
    api<Row>(`reportes?desde=${desde}&hasta=${hasta}${edificioId ? `&edificioId=${edificioId}` : ''}`).then(setData).catch((err: Error) => setError(err.message))
  }, [desde, hasta, edificioId])
  const periodo = desde.slice(0, 7)
  return (
    <div className="space-y-3">
      <Field label="Desde" value={desde} onChange={setDesde} type="date" />
      <Field label="Hasta" value={hasta} onChange={setHasta} type="date" />
      <Select label="Edificio" value={edificioId} onChange={setEdificioId} options={[{ id: '', label: 'Todos los edificios' }, ...edificios.map((item) => ({ id: String(item.id), label: String(item.nombre) }))]} />
      <ErrorText message={error} />
      <Grupo titulo="Por estado" rows={((data?.porEstado as Row[]) ?? []).map((item) => ({ ...item, estado: nombreEstado(item.estado) }))} label="estado" />
      <Grupo titulo="Por edificio" rows={(data?.porEdificio as Row[]) ?? []} label="edificio" />
      <Grupo titulo="Por servicio" rows={(data?.porServicio as Row[]) ?? []} label="servicio" />
      <h2 className="font-extrabold">Importes por forma de cobro</h2>
      {((data?.porCobro as Row[]) ?? []).map((item) => <p key={String(item.forma_cobro)}>{nombreEstado(item.forma_cobro)}: $ {String(item.importe)} · {String(item.cantidad)}</p>)}
      <div className="flex gap-3">
        <a className="font-bold text-navy" href={`/api/exportar?periodo=${periodo}${edificioId ? `&edificioId=${edificioId}` : ''}&formato=csv`}>Descargar CSV</a>
        <a className="font-bold text-navy" href={`/api/exportar?periodo=${periodo}${edificioId ? `&edificioId=${edificioId}` : ''}&formato=xlsx`}>Descargar Excel</a>
      </div>
    </div>
  )
}

function Grupo({ titulo, rows, label }: { titulo: string; rows: Row[]; label: string }) {
  return (
    <div>
      <h2 className="font-extrabold">{titulo}</h2>
      {rows.map((item) => <p key={String(item[label])}>{String(item[label])}: {String(item.cantidad)}</p>)}
    </div>
  )
}

function Avisos({ onOpen }: { onOpen: (id: string) => void }) {
  const [rows, setRows] = useState<Row[]>([])
  useEffect(() => {
    api<{ notificaciones: Row[] }>('notificaciones').then(async (data) => {
      setRows(data.notificaciones)
      await api('notificaciones/leer', { method: 'POST', body: '{}' })
    })
  }, [])
  return (
    <div className="space-y-2">
      {rows.length === 0 && <EmptyState text="No tenés avisos." />}
      {rows.map((row) => (
        <button key={String(row.id)} type="button" className="card-surface w-full rounded-2xl px-4 py-3 text-left" onClick={() => row.solicitud_id && onOpen(String(row.solicitud_id))}>
          <p className="font-bold">{String(row.titulo)}</p>
          <p>{String(row.mensaje)}</p>
        </button>
      ))}
    </div>
  )
}

function Configuracion({ user }: { user: SessionUser }) {
  if (user.rol === 'superadmin') return <PlanesMarca />
  return <EmpresaConfig />
}

function EmpresaConfig() {
  const [form, setForm] = useState<Record<string, string>>({})
  const [usuarios, setUsuarios] = useState<Row[]>([])
  const [mensaje, setMensaje] = useState('')
  useEffect(() => {
    api<{ config: Row; marca: Row; empresa: Row }>('configuracion').then((data) => {
      setForm({
        pais: String(data.config.pais ?? 'UY'),
        moneda: String(data.config.moneda ?? 'UYU'),
        zonaHoraria: String(data.config.zona_horaria ?? ''),
        horasReserva: String(data.config.horas_reserva_pendiente ?? 24),
        horasPropuesta: String(data.config.horas_reserva_propuesta ?? 24),
        horasCancelacion: String(data.config.horas_cancelacion_sin_cargo ?? 24),
        anticipacion: String(data.config.anticipacion_minima_horas ?? 2),
        horizonte: String(data.config.horizonte_reserva_dias ?? 30),
        recordatorio: String(data.config.horas_recordatorio_previo ?? 24),
        logoUrl: String(data.marca?.logo_url ?? ''),
        colorPrimario: String(data.marca?.color_primario ?? ''),
        colorSecundario: String(data.marca?.color_secundario ?? ''),
      })
    })
    api<{ usuarios: Row[] }>('usuarios').then((data) => setUsuarios(data.usuarios)).catch(() => undefined)
  }, [])
  function set(key: string, value: string) { setForm((current) => ({ ...current, [key]: value })) }
  return (
    <form className="space-y-3" onSubmit={async (event) => {
      event.preventDefault()
      await api('configuracion', { method: 'POST', body: JSON.stringify(form) })
      setMensaje('Configuración guardada')
    }}>
      <Field label="País" value={form.pais ?? ''} onChange={(value) => set('pais', value)} />
      <Field label="Moneda" value={form.moneda ?? ''} onChange={(value) => set('moneda', value)} />
      <Field label="Zona horaria" value={form.zonaHoraria ?? ''} onChange={(value) => set('zonaHoraria', value)} />
      <Field label="Horas de reserva" value={form.horasReserva ?? ''} onChange={(value) => set('horasReserva', value)} />
      <Field label="Horas de propuesta" value={form.horasPropuesta ?? ''} onChange={(value) => set('horasPropuesta', value)} />
      <Field label="Horas de cancelación sin cargo" value={form.horasCancelacion ?? ''} onChange={(value) => set('horasCancelacion', value)} />
      <Field label="Anticipación mínima en horas" value={form.anticipacion ?? ''} onChange={(value) => set('anticipacion', value)} />
      <Field label="Horizonte de reserva en días" value={form.horizonte ?? ''} onChange={(value) => set('horizonte', value)} />
      <Field label="Recordatorio previo en horas" value={form.recordatorio ?? ''} onChange={(value) => set('recordatorio', value)} />
      <Field label="Logo (URL)" value={form.logoUrl ?? ''} onChange={(value) => set('logoUrl', value)} />
      <Field label="Color primario" value={form.colorPrimario ?? ''} onChange={(value) => set('colorPrimario', value)} />
      <Field label="Color secundario" value={form.colorSecundario ?? ''} onChange={(value) => set('colorSecundario', value)} />
      <PrimaryButton type="submit">Guardar</PrimaryButton>
      {mensaje && <p className="font-bold text-navy">{mensaje}</p>}
      <h2 className="font-extrabold">Usuarios de la empresa</h2>
      {usuarios.map((item) => <p key={String(item.id)}>{String(item.nombre)} · {String(item.email)} · {String(item.rol)}</p>)}
    </form>
  )
}

function PlanesMarca() {
  const [planes, setPlanes] = useState<Row[]>([])
  const [empresas, setEmpresas] = useState<Row[]>([])
  const [empresaId, setEmpresaId] = useState('')
  const [marca, setMarca] = useState<Record<string, string>>({})
  async function load() {
    const planData = await api<{ planes: Row[] }>('super/planes')
    setPlanes(planData.planes)
    const companyData = await api<{ empresas: Row[] }>('super/empresas')
    setEmpresas(companyData.empresas)
    if (!empresaId && companyData.empresas[0]) setEmpresaId(String(companyData.empresas[0].id))
  }
  useEffect(() => { load().catch(() => undefined) }, [])
  useEffect(() => {
    if (!empresaId) return
    api<{ empresa: Row }>(`super/empresas/${empresaId}`).then((data) => {
      setMarca({
        nombreComercial: String(data.empresa.nombre_comercial ?? ''),
        logoUrl: String(data.empresa.logo_url ?? ''),
        colorPrimario: String(data.empresa.color_primario ?? ''),
        colorSecundario: String(data.empresa.color_secundario ?? ''),
        iconoUrl: String(data.empresa.icono_url ?? ''),
        bienvenidaTitulo: String(data.empresa.bienvenida_titulo ?? ''),
        bienvenidaTexto: String(data.empresa.bienvenida_texto ?? ''),
        dominio: String(data.empresa.dominio_propio ?? ''),
      })
    }).catch(() => undefined)
  }, [empresaId])
  return (
    <div className="space-y-4">
      {planes.map((plan) => (
        <form key={String(plan.id)} className="card-surface space-y-2 rounded-2xl p-4" onSubmit={async (event) => {
          event.preventDefault()
          const form = event.currentTarget
          await api('super/planes', { method: 'POST', body: JSON.stringify({ id: plan.id, limiteEdificios: (form.elements.namedItem('edificios') as HTMLInputElement).value, limiteUsuarios: (form.elements.namedItem('usuarios') as HTMLInputElement).value }) })
          await load()
        }}>
          <p className="font-bold">{String(plan.nombre)}</p>
          <label className="block text-sm font-bold">Edificios<input name="edificios" defaultValue={String(plan.limite_edificios)} className="mt-1 w-full rounded-xl border px-3 py-2" /></label>
          <label className="block text-sm font-bold">Usuarios<input name="usuarios" defaultValue={String(plan.limite_usuarios)} className="mt-1 w-full rounded-xl border px-3 py-2" /></label>
          <PrimaryButton type="submit">Guardar límites</PrimaryButton>
        </form>
      ))}
      <Select label="Empresa" value={empresaId} onChange={setEmpresaId} options={empresas.map((item) => ({ id: String(item.id), label: String(item.nombre) }))} />
      <form className="space-y-2" onSubmit={async (event) => {
        event.preventDefault()
        await api('super/marca', { method: 'POST', body: JSON.stringify({ empresaId, ...marca }) })
      }}>
        {Object.entries({ nombreComercial: 'Nombre comercial', logoUrl: 'Logo', colorPrimario: 'Color primario', colorSecundario: 'Color secundario', iconoUrl: 'Icono', bienvenidaTitulo: 'Título de bienvenida', bienvenidaTexto: 'Texto de bienvenida', dominio: 'Dominio propio' }).map(([key, label]) => (
          <Field key={key} label={label} value={marca[key] ?? ''} onChange={(value) => setMarca((current) => ({ ...current, [key]: value }))} />
        ))}
        <PrimaryButton type="submit">Guardar marca</PrimaryButton>
      </form>
    </div>
  )
}

function Empresas() {
  const [rows, setRows] = useState<Row[]>([])
  const [nombre, setNombre] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [plan, setPlan] = useState('estandar')
  const [selected, setSelected] = useState<Row | null>(null)
  const [error, setError] = useState('')
  async function load() { setRows((await api<{ empresas: Row[] }>('super/empresas')).empresas) }
  useEffect(() => { load().catch((err: Error) => setError(err.message)) }, [])
  return (
    <div className="space-y-4">
      <ErrorText message={error} />
      <form className="space-y-3" onSubmit={async (event) => {
        event.preventDefault()
        try {
          await api('super/empresas', { method: 'POST', body: JSON.stringify({ nombre, email, password, adminNombre: nombre, plan }) })
          setNombre(''); setEmail(''); setPassword('')
          await load()
        } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo crear') }
      }}>
        <Field label="Empresa" value={nombre} onChange={setNombre} />
        <Field label="Correo del administrador" value={email} onChange={setEmail} type="email" />
        <Field label="Contraseña inicial" value={password} onChange={setPassword} type="password" />
        <Select label="Plan" value={plan} onChange={setPlan} options={[{ id: 'estandar', label: 'Estándar' }, { id: 'premium', label: 'Premium' }]} />
        <PrimaryButton type="submit">Crear empresa</PrimaryButton>
      </form>
      {rows.map((row) => (
        <div key={String(row.id)} className="card-surface rounded-2xl px-4 py-3">
          <button type="button" className="text-left font-bold" onClick={() => setSelected(row)}>{String(row.nombre)}</button>
          <p className="text-sm text-muted">{String(row.plan)} · {String(row.estado)} · {String(row.edificios)}/{String(row.limite_edificios_efectivo)} edificios · {String(row.usuarios)}/{String(row.limite_usuarios_efectivo)} usuarios</p>
          <button type="button" className="mt-2 font-bold text-navy" onClick={async () => {
            const next = row.estado === 'suspendida' ? 'activa' : 'suspendida'
            if (next === 'suspendida' && !window.confirm('¿Suspender esta empresa?')) return
            await api('super/empresas/estado', { method: 'POST', body: JSON.stringify({ empresaId: row.id, estado: next }) })
            await load()
          }}>{row.estado === 'suspendida' ? 'Reactivar' : 'Suspender'}</button>
        </div>
      ))}
      {selected && (
        <form className="space-y-2" onSubmit={async (event) => {
          event.preventDefault()
          await api('super/empresas/editar', { method: 'POST', body: JSON.stringify({ empresaId: selected.id, nombre: selected.nombre, email: selected.email, telefono: selected.telefono }) })
          await api('super/empresas/plan', { method: 'POST', body: JSON.stringify({ empresaId: selected.id, plan: selected.plan_codigo, limiteEdificios: selected.limite_edificios, limiteUsuarios: selected.limite_usuarios }) })
          await api('super/empresas/estado', { method: 'POST', body: JSON.stringify({ empresaId: selected.id, estado: selected.estado, pruebaHasta: selected.prueba_hasta }) })
          await load()
        }}>
          <h2 className="font-extrabold">Detalle de {String(selected.nombre)}</h2>
          <Field label="Nombre" value={String(selected.nombre)} onChange={(value) => setSelected({ ...selected, nombre: value })} />
          <Field label="Correo" value={String(selected.email)} onChange={(value) => setSelected({ ...selected, email: value })} />
          <Field label="Teléfono" value={String(selected.telefono ?? '')} onChange={(value) => setSelected({ ...selected, telefono: value })} />
          <Select label="Plan" value={String(selected.plan_codigo)} onChange={(value) => setSelected({ ...selected, plan_codigo: value })} options={[{ id: 'estandar', label: 'Estándar' }, { id: 'premium', label: 'Premium' }]} />
          <Field label="Límite de edificios" value={String(selected.limite_edificios ?? '')} onChange={(value) => setSelected({ ...selected, limite_edificios: value })} />
          <Field label="Límite de usuarios" value={String(selected.limite_usuarios ?? '')} onChange={(value) => setSelected({ ...selected, limite_usuarios: value })} />
          <Field label="Prueba hasta" value={String(selected.prueba_hasta ?? '').slice(0, 10)} onChange={(value) => setSelected({ ...selected, prueba_hasta: value })} type="date" />
          <PrimaryButton type="submit">Guardar empresa</PrimaryButton>
          <SecondaryButton onClick={async () => { await api('super/empresas/estado', { method: 'POST', body: JSON.stringify({ empresaId: selected.id, estado: 'activa' }) }); await load() }}>Activar suscripción</SecondaryButton>
        </form>
      )}
    </div>
  )
}

function Auditoria() {
  const [rows, setRows] = useState<Row[]>([])
  const [filtro, setFiltro] = useState('')
  useEffect(() => { api<{ auditoria: Row[] }>('auditoria').then((data) => setRows(data.auditoria)).catch(() => undefined) }, [])
  const visibles = rows.filter((row) => !filtro || String(row.accion).includes(filtro) || String(row.entidad).includes(filtro))
  return (
    <div className="space-y-2">
      <Field label="Filtrar" value={filtro} onChange={setFiltro} />
      {visibles.map((row) => (
        <div key={String(row.id)} className="card-surface rounded-2xl px-4 py-3 text-sm">
          <p className="font-bold">{String(row.accion)} · {String(row.entidad)}</p>
          <p>{cuando(row.creado_en)} · {String(row.usuario ?? 'Sistema')}</p>
          <p>Antes: {JSON.stringify(row.valor_anterior)}</p>
          <p>Después: {JSON.stringify(row.valor_nuevo)}</p>
        </div>
      ))}
    </div>
  )
}

function Perfil({ onLogout }: { onLogout: () => void }) {
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [membresias, setMembresias] = useState<Row[]>([])
  useEffect(() => {
    api<{ user: { nombre: string; telefono: string | null; email: string }; membresias: Row[] }>('perfil').then((data) => {
      setNombre(data.user.nombre)
      setTelefono(data.user.telefono ?? '')
      setEmail(data.user.email)
      setMembresias(data.membresias)
    })
  }, [])
  return (
    <form className="space-y-3" onSubmit={async (event) => {
      event.preventDefault()
      await api('perfil', { method: 'POST', body: JSON.stringify({ nombre, telefono, password: password || undefined }) })
      setPassword('')
    }}>
      <Field label="Nombre" value={nombre} onChange={setNombre} />
      <Field label="Teléfono" value={telefono} onChange={setTelefono} />
      <p>Correo: {email}</p>
      <Field label="Nueva contraseña" value={password} onChange={setPassword} type="password" />
      {membresias.map((item) => <p key={String(item.id)}>{String(item.edificio)} · {String(item.apartamento)} · {String(item.estado)}</p>)}
      <PrimaryButton type="submit">Guardar</PrimaryButton>
      <SecondaryButton onClick={onLogout}>Cerrar sesión</SecondaryButton>
    </form>
  )
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: { id: string; label: string }[] }) {
  return (
    <label className="block font-bold">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-3 font-medium">
        {options.map((item) => <option key={item.id || item.label} value={item.id}>{item.label}</option>)}
      </select>
    </label>
  )
}

function nombreAccion(value: unknown) {
  const labels: Record<string, string> = {
    crear: 'Solicitud enviada',
    confirmar: 'Confirmada',
    rechazar: 'Rechazada',
    aprobar: 'Aprobada',
    proponer: 'Cambio propuesto',
    aceptar_propuesta: 'Propuesta aceptada',
    rechazar_propuesta: 'Propuesta rechazada',
    cancelar: 'Cancelada',
    iniciar: 'En ejecución',
    finalizar: 'Finalizada',
    asignar: 'Trabajador asignado',
    cargar_presupuesto: 'Presupuesto cargado',
    aceptar_presupuesto: 'Presupuesto aceptado',
    vencer: 'Vencida',
  }
  const key = String(value ?? '')
  return labels[key] ?? key
}

function cuando(value: unknown) {
  return String(value ?? '').replace('T', ' ').slice(0, 16)
}

function lastDayOfMonth(iso: string) {
  const [year, month] = iso.split('-').map(Number)
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${iso.slice(0, 7)}-${String(last).padStart(2, '0')}`
}

function addDaysIso(iso: string, days: number) {
  const date = new Date(`${iso}T12:00:00`)
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

function roleLabel(rol: SessionUser['rol']) {
  if (rol === 'superadmin') return 'Superadministrador'
  if (rol === 'admin_empresa') return 'Administrador de empresa'
  if (rol === 'admin_edificio') return 'Administrador de edificio'
  return 'Residente'
}
