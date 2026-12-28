'use client'

import { QRCodeSVG } from 'qrcode.react'
import {
  Building2,
  CalendarDays,
  Check,
  ClipboardList,
  Clock,
  Download,
  Flame,
  Plus,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { AppShell } from '../components/AppShell'
import { ChargeCard } from '../components/ChargeCard'
import { RejectBox } from '../components/RejectBox'
import { StatusPill } from '../components/StatusPill'
import { api } from '../lib/api'
import {
  addDays,
  dayNumber,
  formatDateLong,
  formatDateShort,
  formatUYU,
  serviceName,
  startOfWeek,
  weekDates,
  weekdayShort,
} from '../lib/format'
import { downloadXlsx } from '../lib/xlsx'
import type { Building, Employee, Order, Resident, SessionUser } from '../types'
import { Card, DangerButton, EmptyState, Field, KpiCard, PrimaryButton, TextInput, initials } from '../ui'

type Tab = 'pedidos' | 'calendario' | 'cobros' | 'edificios' | 'empleados'

type AdminUser = {
  id: string
  name: string
  email: string
  building_id: string
}

type Home = {
  buildings: Building[]
  employees: Employee[]
  orders: Order[]
  residents: Resident[]
  admins: AdminUser[]
  today: string
}

const NAV = [
  { id: 'pedidos', label: 'Pedidos', shortLabel: 'Pedidos', icon: ClipboardList },
  { id: 'calendario', label: 'Calendario', shortLabel: 'Agenda', icon: CalendarDays },
  { id: 'cobros', label: 'Cobros del mes', shortLabel: 'Cobros', icon: Wallet },
  { id: 'edificios', label: 'Edificios y QR', shortLabel: 'Edificios', icon: Building2 },
  { id: 'empleados', label: 'Empleados', shortLabel: 'Equipo', icon: Users },
]

const TITLES: Record<Tab, { title: string; subtitle: string }> = {
  pedidos: { title: 'Pedidos', subtitle: 'Confirmá, asigná o rechazá los pedidos nuevos.' },
  calendario: { title: 'Calendario', subtitle: 'La semana de trabajos, día por día.' },
  cobros: { title: 'Cobros del mes', subtitle: 'Lo hecho este mes, listo para Excel.' },
  edificios: { title: 'Edificios y QR', subtitle: 'Precios, aprobación y registro de vecinos.' },
  empleados: { title: 'Empleados', subtitle: 'Quién puede ir a cada trabajo.' },
}

export function CompanyView({ user, onLogout }: { user: SessionUser; onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>('pedidos')
  const [home, setHome] = useState<Home | null>(null)
  const [error, setError] = useState('')

  async function load() {
    setHome(await api<Home>('company/home'))
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message))
  }, [])

  if (!home) return <p className="p-6 text-lg">{error || 'Cargando…'}</p>

  const pending = home.orders.filter((order) => order.status === 'pendiente').length
  const confirmed = home.orders.filter((order) => order.status === 'confirmado').length

  return (
    <AppShell
      user={user}
      roleLabel="EMPRESA DE LIMPIEZA"
      contextLabel={user.companyName ?? 'Empresa de limpieza'}
      nav={NAV}
      active={tab}
      onNavigate={(id) => setTab(id as Tab)}
      title={TITLES[tab].title}
      subtitle={TITLES[tab].subtitle}
      onLogout={onLogout}
    >
      {tab === 'pedidos' && (
        <div className="mb-5 grid grid-cols-2 gap-4">
          <KpiCard label="Pendientes" value={String(pending)} icon={Clock} />
          <KpiCard label="Confirmados" value={String(confirmed)} icon={Check} />
        </div>
      )}
      {tab === 'pedidos' && <Pedidos home={home} reload={load} />}
      {tab === 'calendario' && <Calendario home={home} reload={load} />}
      {tab === 'cobros' && <Cobros buildings={home.buildings} />}
      {tab === 'edificios' && <Edificios home={home} reload={load} />}
      {tab === 'empleados' && <Empleados employees={home.employees} reload={load} />}
    </AppShell>
  )
}

function Pedidos({ home, reload }: { home: Home; reload: () => Promise<void> }) {
  const pending = home.orders.filter((order) => order.status === 'pendiente')
  const confirmed = home.orders.filter((order) => order.status === 'confirmado')
  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-lg font-extrabold">Pedidos nuevos</h2>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          {pending.length === 0 && <EmptyState text="No hay pedidos pendientes." />}
          {pending.map((order) => (
            <OrderActions key={order.id} order={order} employees={home.employees} reload={reload} />
          ))}
        </div>
      </section>
      <section>
        <h2 className="text-lg font-extrabold">Confirmados</h2>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          {confirmed.length === 0 && <EmptyState text="No hay pedidos confirmados." />}
          {confirmed.map((order) => (
            <article key={order.id} className="card-surface rounded-2xl p-4">
              <OrderHead order={order} />
              <button
                type="button"
                className="mt-4 w-full rounded-xl bg-ink py-3 text-base font-bold text-white"
                onClick={async () => {
                  await api('company/orders/done', { method: 'POST', body: JSON.stringify({ orderId: order.id }) })
                  await reload()
                }}
              >
                Marcar como Hecho
              </button>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}

function OrderActions({
  order,
  employees,
  reload,
}: {
  order: Order
  employees: Employee[]
  reload: () => Promise<void>
}) {
  const [mode, setMode] = useState<'idle' | 'confirm' | 'reject'>('idle')
  return (
    <article className="card-surface rounded-2xl p-4">
      <OrderHead order={order} />
      {mode === 'confirm' && (
        <div className="mt-4 space-y-2">
          <p className="text-base font-extrabold">¿Quién va?</p>
          {employees.map((employee) => (
            <button
              key={employee.id}
              type="button"
              className="w-full rounded-xl bg-ink py-3 text-base font-bold text-white"
              onClick={async () => {
                await api('company/orders/confirm', {
                  method: 'POST',
                  body: JSON.stringify({ orderId: order.id, employeeId: employee.id }),
                })
                await reload()
              }}
            >
              {employee.name}
            </button>
          ))}
          {employees.length === 0 && <p className="text-base">Primero cargá un empleado.</p>}
        </div>
      )}
      {mode === 'reject' && (
        <RejectBox
          onCancel={() => setMode('idle')}
          onConfirm={async (reason) => {
            await api('company/orders/reject', {
              method: 'POST',
              body: JSON.stringify({ orderId: order.id, reason }),
            })
            await reload()
          }}
        />
      )}
      {mode === 'idle' && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" className="rounded-xl bg-ink py-3 text-base font-bold text-white" onClick={() => setMode('confirm')}>
            Confirmar
          </button>
          <DangerButton onClick={() => setMode('reject')}>Rechazar</DangerButton>
        </div>
      )}
    </article>
  )
}

function Calendario({ home, reload }: { home: Home; reload: () => Promise<void> }) {
  const [weekStart, setWeekStart] = useState(startOfWeek(home.today))
  const days = weekDates(weekStart)
  const weekOrders = home.orders.filter(
    (order) => days.includes(order.date) && order.status !== 'rechazado' && order.status !== 'esperando_aprobacion',
  )
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {formatDateLong(days[0])} al {formatDateLong(days[6])}
        </p>
        <div className="flex gap-2">
          <button type="button" className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold" onClick={() => setWeekStart(addDays(weekStart, -7))}>
            Anterior
          </button>
          <button type="button" className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold" onClick={() => setWeekStart(addDays(weekStart, 7))}>
            Siguiente
          </button>
        </div>
      </div>

      <div className="mt-4 hidden gap-3 lg:grid lg:grid-cols-7">
        {days.map((day) => (
          <div key={day} className="card-surface min-h-48 rounded-2xl p-3">
            <p className="text-sm font-extrabold capitalize">
              {weekdayShort(day)} {dayNumber(day)}
            </p>
            <div className="mt-2 space-y-2">
              {weekOrders.filter((order) => order.date === day).length === 0 && <p className="text-xs text-muted">Sin trabajos</p>}
              {weekOrders
                .filter((order) => order.date === day)
                .map((order) => (
                  <CalendarJob key={order.id} order={order} reload={reload} compact />
                ))}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 space-y-3 lg:hidden">
        {days.map((day) => (
          <div key={day} className="card-surface rounded-2xl p-4">
            <p className="text-lg font-extrabold capitalize">
              {weekdayShort(day)} {dayNumber(day)}
            </p>
            <div className="mt-3 space-y-3">
              {weekOrders.filter((order) => order.date === day).length === 0 && <p className="text-sm text-muted">Sin trabajos</p>}
              {weekOrders
                .filter((order) => order.date === day)
                .map((order) => (
                  <CalendarJob key={order.id} order={order} reload={reload} />
                ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function CalendarJob({ order, reload, compact = false }: { order: Order; reload: () => Promise<void>; compact?: boolean }) {
  const Icon = order.service === 'barbacoa' ? Flame : Sparkles
  return (
    <article className="rounded-xl bg-wash p-3">
      <p className="text-sm font-extrabold tabular-nums">{order.time}</p>
      <p className={`font-bold ${compact ? 'text-xs' : 'text-sm'}`}>{order.buildingName}</p>
      <p className="text-xs text-muted">
        Apto {order.apartment} · {order.neighborName}
      </p>
      <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold">
        <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
        {serviceName(order.service)}
      </p>
      <p className="text-xs text-muted">{order.employeeName ?? 'Sin asignar'}</p>
      <div className="mt-2">
        <StatusPill status={order.status} compact={compact} />
      </div>
      {order.status === 'confirmado' && (
        <button
          type="button"
          className="mt-2 w-full rounded-lg bg-ink py-2 text-xs font-bold text-white"
          onClick={async () => {
            await api('company/orders/done', { method: 'POST', body: JSON.stringify({ orderId: order.id }) })
            await reload()
          }}
        >
          Hecho
        </button>
      )}
    </article>
  )
}

function Cobros({ buildings }: { buildings: Building[] }) {
  const [filter, setFilter] = useState('todos')
  const [orders, setOrders] = useState<Order[]>([])
  const [total, setTotal] = useState(0)
  const [downloaded, setDownloaded] = useState(false)

  useEffect(() => {
    const query = filter === 'todos' ? 'company/charges' : `company/charges?buildingId=${encodeURIComponent(filter)}`
    api<{ orders: Order[]; total: number }>(query).then((data) => {
      setOrders(data.orders)
      setTotal(data.total)
    })
  }, [filter])

  return (
    <section>
      <div className="card-surface flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-end lg:justify-between">
        <label className="block min-w-0 flex-1">
          <span className="text-sm font-bold">Edificio</span>
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-base"
          >
            <option value="todos">Todos los edificios</option>
            {buildings.map((building) => (
              <option key={building.id} value={building.id}>
                {building.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <p className="rounded-xl bg-[#0B1F3A]/8 px-4 py-3 text-lg font-extrabold tabular-nums">Total {formatUYU(total)}</p>
          <button
            type="button"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-ink px-4 py-3 text-base font-bold text-white"
            onClick={() => {
              downloadXlsx('cobros.xlsx', [
                ['Edificio', 'Apto', 'Vecino', 'Servicio', 'Fecha', 'Precio'],
                ...orders.map((order) => [
                  order.buildingName ?? '',
                  order.apartment,
                  order.neighborName,
                  serviceName(order.service),
                  formatDateShort(order.date),
                  order.price,
                ]),
              ])
              setDownloaded(true)
            }}
          >
            <Download className="h-4 w-4" strokeWidth={1.75} />
            Descargar Excel
          </button>
        </div>
      </div>
      {downloaded && <p className="mt-3 text-sm font-bold">Excel descargado.</p>}
      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {orders.length === 0 && <EmptyState text="No hay cobros este mes." />}
        {orders.map((order) => (
          <ChargeCard key={order.id} order={order} buildingName={order.buildingName} />
        ))}
      </div>
    </section>
  )
}

function Edificios({ home, reload }: { home: Home; reload: () => Promise<void> }) {
  const pending = home.residents.filter((resident) => resident.resident_status === 'pendiente')
  return (
    <section className="space-y-6">
      {pending.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-extrabold">Vecinos pendientes</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {pending.map((resident) => (
              <article key={resident.id} className="card-surface rounded-2xl p-4">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-ink text-sm font-extrabold text-white">
                    {initials(resident.name)}
                  </span>
                  <div>
                    <p className="font-extrabold">{resident.name}</p>
                    <p className="text-sm text-muted">
                      Apto {resident.apartment} · {resident.email}
                    </p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    className="rounded-xl bg-ink py-2.5 text-sm font-bold text-white"
                    onClick={async () => {
                      await api('company/residents/status', { method: 'POST', body: JSON.stringify({ userId: resident.id, status: 'aprobado' }) })
                      await reload()
                    }}
                  >
                    Aprobar
                  </button>
                  <DangerButton
                    onClick={async () => {
                      await api('company/residents/status', { method: 'POST', body: JSON.stringify({ userId: resident.id, status: 'rechazado' }) })
                      await reload()
                    }}
                  >
                    Rechazar
                  </DangerButton>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {home.buildings.map((building) => (
          <BuildingCard
            key={building.id}
            building={building}
            admin={home.admins.find((item) => item.building_id === building.id)}
            reload={reload}
          />
        ))}
      </div>
      <BuildingForm onSaved={reload} />
    </section>
  )
}

function BuildingCard({
  building,
  admin,
  reload,
}: {
  building: Building
  admin?: AdminUser
  reload: () => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [adminName, setAdminName] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [message, setMessage] = useState('')
  const qr = typeof window === 'undefined' ? '' : `${window.location.origin}/registro?edificio=${building.id}`
  return (
    <article className="card-surface rounded-2xl p-5">
      <h3 className="text-xl font-extrabold">{building.name}</h3>
      <p className="mt-1 text-sm text-muted">{building.address}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <span className="rounded-full bg-wash px-3 py-1 text-sm font-bold tabular-nums">Barbacoa {formatUYU(building.priceBarbacoa)}</span>
        <span className="rounded-full bg-wash px-3 py-1 text-sm font-bold tabular-nums">Salón {formatUYU(building.priceSalon)}</span>
      </div>
      <p className="mt-4 text-sm font-extrabold">Aprobación admin</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {([true, false] as const).map((value) => (
          <button
            key={String(value)}
            type="button"
            className={`rounded-xl py-2.5 text-sm font-bold ${
              building.requiresApproval === value ? 'bg-ink text-white' : 'border border-slate-200 bg-white'
            }`}
            onClick={async () => {
              await api('company/buildings', {
                method: 'POST',
                body: JSON.stringify({
                  id: building.id,
                  name: building.name,
                  address: building.address,
                  priceBarbacoa: building.priceBarbacoa,
                  priceSalon: building.priceSalon,
                  requiresApproval: value,
                }),
              })
              await reload()
            }}
          >
            {value ? 'Sí' : 'No'}
          </button>
        ))}
      </div>
      <div className="mt-4 inline-flex rounded-2xl border border-slate-200 bg-white p-3">
        <QRCodeSVG value={qr} size={132} />
      </div>
      <p className="mt-2 break-all text-xs text-muted">{qr}</p>
      <button
        type="button"
        className="mt-4 w-full rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-bold"
        onClick={() => setEditing((value) => !value)}
      >
        {editing ? 'Cerrar edición' : 'Editar'}
      </button>
      {editing && <BuildingForm building={building} onSaved={async () => { setEditing(false); await reload() }} />}
      {admin ? (
        <p className="mt-4 text-sm">
          Administración: {admin.name} · {admin.email}
        </p>
      ) : (
        <form
          className="mt-4 space-y-3"
          onSubmit={async (event) => {
            event.preventDefault()
            setMessage('')
            try {
              await api('company/admins', {
                method: 'POST',
                body: JSON.stringify({ buildingId: building.id, name: adminName, email: adminEmail, password: adminPassword }),
              })
              setMessage('Administración creada.')
              setAdminName('')
              setAdminEmail('')
              setAdminPassword('')
              await reload()
            } catch (err) {
              setMessage(err instanceof Error ? err.message : 'No se pudo crear')
            }
          }}
        >
          <p className="text-sm font-extrabold">Crear usuario de administración</p>
          <TextInput value={adminName} onChange={(event) => setAdminName(event.target.value)} placeholder="Nombre" />
          <TextInput value={adminEmail} onChange={(event) => setAdminEmail(event.target.value)} placeholder="Email" />
          <TextInput value={adminPassword} onChange={(event) => setAdminPassword(event.target.value)} placeholder="Contraseña" type="password" />
          <PrimaryButton type="submit">Crear administración</PrimaryButton>
          {message && <p className="text-sm font-bold">{message}</p>}
        </form>
      )}
    </article>
  )
}

function BuildingForm({ building, onSaved }: { building?: Building; onSaved: () => Promise<void> }) {
  const [name, setName] = useState(building?.name ?? '')
  const [address, setAddress] = useState(building?.address ?? '')
  const [priceBarbacoa, setPriceBarbacoa] = useState(String(building?.priceBarbacoa ?? 1800))
  const [priceSalon, setPriceSalon] = useState(String(building?.priceSalon ?? 2500))
  const [requiresApproval, setRequiresApproval] = useState(building?.requiresApproval ?? false)
  return (
    <Card className="p-5">
      <form
        className="space-y-4"
        onSubmit={async (event) => {
          event.preventDefault()
          await api('company/buildings', {
            method: 'POST',
            body: JSON.stringify({
              id: building?.id,
              name,
              address,
              priceBarbacoa: Number(priceBarbacoa),
              priceSalon: Number(priceSalon),
              requiresApproval,
            }),
          })
          if (!building) {
            setName('')
            setAddress('')
          }
          await onSaved()
        }}
      >
        <h2 className="flex items-center gap-2 text-xl font-extrabold">
          {!building && <Plus className="h-5 w-5" strokeWidth={1.75} />}
          {building ? 'Editar edificio' : 'Nuevo edificio'}
        </h2>
        <Field label="Nombre" value={name} onChange={setName} />
        <Field label="Dirección" value={address} onChange={setAddress} />
        <Field label="Precio barbacoa" value={priceBarbacoa} onChange={setPriceBarbacoa} />
        <Field label="Precio salón" value={priceSalon} onChange={setPriceSalon} />
        <p className="text-sm font-extrabold">¿La administración tiene que aprobar los pedidos?</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className={`rounded-xl py-3 text-base font-bold ${requiresApproval ? 'bg-ink text-white' : 'border border-slate-200 bg-white'}`}
            onClick={() => setRequiresApproval(true)}
          >
            Sí
          </button>
          <button
            type="button"
            className={`rounded-xl py-3 text-base font-bold ${!requiresApproval ? 'bg-ink text-white' : 'border border-slate-200 bg-white'}`}
            onClick={() => setRequiresApproval(false)}
          >
            No
          </button>
        </div>
        <PrimaryButton type="submit">Guardar edificio</PrimaryButton>
      </form>
    </Card>
  )
}

function Empleados({ employees, reload }: { employees: Employee[]; reload: () => Promise<void> }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  return (
    <section className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
      <div className="space-y-3">
        {employees.length === 0 && <EmptyState text="Todavía no hay empleados." />}
        {employees.map((employee) => (
          <article key={employee.id} className="card-surface flex items-center gap-3 rounded-2xl p-4">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-ink text-sm font-extrabold text-white">
              {initials(employee.name)}
            </span>
            <div>
              <p className="font-extrabold">{employee.name}</p>
              <p className="text-sm text-muted">{employee.phone}</p>
            </div>
          </article>
        ))}
      </div>
      <Card className="h-fit p-5">
        <form
          className="space-y-3"
          onSubmit={async (event) => {
            event.preventDefault()
            await api('company/employees', { method: 'POST', body: JSON.stringify({ name, phone }) })
            setName('')
            setPhone('')
            await reload()
          }}
        >
          <h2 className="text-lg font-extrabold">Agregar empleado</h2>
          <Field label="Nombre" value={name} onChange={setName} />
          <Field label="Teléfono" value={phone} onChange={setPhone} />
          <PrimaryButton type="submit">Agregar empleado</PrimaryButton>
        </form>
      </Card>
    </section>
  )
}

function OrderHead({ order }: { order: Order }) {
  const Icon = order.service === 'barbacoa' ? Flame : Sparkles
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-base font-extrabold">{order.buildingName}</p>
          <p className="mt-1 inline-flex rounded-full bg-[#0B1F3A]/8 px-2.5 py-0.5 text-sm font-bold">Apto {order.apartment}</p>
        </div>
        <StatusPill status={order.status} />
      </div>
      <p className="mt-3 inline-flex items-center gap-2 text-base font-extrabold">
        <Icon className="h-4 w-4 text-navy" strokeWidth={1.75} />
        {serviceName(order.service)}
      </p>
      <p className="mt-2 text-sm text-muted">
        {order.neighborName}
        {order.source === 'administracion' ? ' · Pedido de administración' : ''}
      </p>
      <div className="mt-2 flex flex-wrap gap-2 text-sm font-semibold">
        <span className="inline-flex items-center gap-1 rounded-full bg-wash px-2.5 py-1">
          <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.75} />
          {formatDateShort(order.date)}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-wash px-2.5 py-1 tabular-nums">
          <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
          {order.time}
        </span>
      </div>
      <p className="mt-3 text-xl font-extrabold tabular-nums">{formatUYU(order.price)}</p>
      {order.employeeName && <p className="mt-1 text-sm">Va {order.employeeName}</p>}
    </>
  )
}
