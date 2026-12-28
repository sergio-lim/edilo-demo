'use client'

import { CalendarDays, Check, Clock, Flame, Plus, Sparkles, Users, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AppShell } from '../components/AppShell'
import { ChargeCard } from '../components/ChargeCard'
import { RejectBox } from '../components/RejectBox'
import { SlotPicker } from '../components/SlotPicker'
import { StatusPill } from '../components/StatusPill'
import { api } from '../lib/api'
import { buildingPrice, formatDateLong, formatDateShort, formatUYU, serviceName } from '../lib/format'
import type { Building, Order, Resident, ServiceId, SessionUser } from '../types'
import { Card, DangerButton, EmptyState, KpiCard, PrimaryButton, TextInput, initials } from '../ui'

type Tab = 'aprobar' | 'vecinos' | 'cobros'

export function AdminPanel({ user, onLogout }: { user: SessionUser; onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>('aprobar')
  const [building, setBuilding] = useState<Building | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [residents, setResidents] = useState<Resident[]>([])
  const [charges, setCharges] = useState<Order[]>([])
  const [total, setTotal] = useState(0)
  const [today, setToday] = useState('')
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    const home = await api<{ building: Building; orders: Order[]; residents: Resident[]; today: string }>('admin/home')
    const month = await api<{ orders: Order[]; total: number }>('admin/charges')
    setBuilding(home.building)
    setOrders(home.orders)
    setResidents(home.residents)
    setToday(home.today)
    setCharges(month.orders)
    setTotal(month.total)
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message))
  }, [])

  if (!building) return <p className="p-6 text-lg">{error || 'Cargando…'}</p>
  const waiting = orders.filter((order) => order.status === 'esperando_aprobacion')
  const pendingResidents = residents.filter((resident) => resident.resident_status === 'pendiente')
  const approvedResidents = residents.filter((resident) => resident.resident_status === 'aprobado')

  const titles: Record<Tab, { title: string; subtitle: string }> = {
    aprobar: { title: 'Pedidos para aprobar', subtitle: building.name },
    vecinos: { title: 'Propietarios', subtitle: building.address },
    cobros: { title: 'Cobros del mes', subtitle: `Total ${formatUYU(total)}` },
  }

  return (
    <AppShell
      user={user}
      roleLabel="ADMINISTRACIÓN"
      contextLabel={building.name}
      nav={[
        { id: 'aprobar', label: 'Aprobar', shortLabel: 'Aprobar', icon: Check },
        { id: 'vecinos', label: 'Vecinos', shortLabel: 'Vecinos', icon: Users },
        { id: 'cobros', label: 'Cobros', shortLabel: 'Cobros', icon: Wallet },
      ]}
      active={tab}
      onNavigate={(id) => {
        setTab(id as Tab)
        setShowForm(false)
      }}
      title={titles[tab].title}
      subtitle={titles[tab].subtitle}
      action={
        <button
          type="button"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-bold text-white"
          onClick={() => {
            setTab('aprobar')
            setShowForm(true)
          }}
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
          Nuevo pedido
        </button>
      }
      onLogout={onLogout}
    >
      {tab === 'aprobar' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
            <KpiCard label="Para aprobar" value={String(waiting.length)} icon={Clock} />
            <KpiCard label="Vecinos pendientes" value={String(pendingResidents.length)} icon={Users} />
            <KpiCard label="Cobros del mes" value={formatUYU(total)} icon={Wallet} />
          </div>
          {showForm && <AdminOrderForm building={building} today={today} onSaved={async () => { setShowForm(false); await load() }} />}
          {!building.requiresApproval ? (
            <EmptyState text="Este edificio envía los pedidos de los vecinos directo a la empresa de limpieza." />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {waiting.length === 0 && <EmptyState text="No hay pedidos esperando aprobación." />}
              {waiting.map((order) => {
                const Icon = order.service === 'barbacoa' ? Flame : Sparkles
                return (
                  <article key={order.id} className="card-surface rounded-2xl p-4">
                    <div className="flex items-start justify-between gap-3">
                      <p className="inline-flex rounded-full bg-[#0B1F3A]/8 px-2.5 py-0.5 text-sm font-bold">Apto {order.apartment}</p>
                      <StatusPill status={order.status} />
                    </div>
                    <p className="mt-3 inline-flex items-center gap-2 text-lg font-extrabold">
                      <Icon className="h-4 w-4 text-navy" strokeWidth={1.75} />
                      {serviceName(order.service)}
                    </p>
                    <p className="mt-1 text-sm text-muted">{order.neighborName}</p>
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
                    {rejectingId === order.id ? (
                      <RejectBox
                        onCancel={() => setRejectingId(null)}
                        onConfirm={async (reason) => {
                          await api('admin/orders/reject', { method: 'POST', body: JSON.stringify({ orderId: order.id, reason }) })
                          setRejectingId(null)
                          await load()
                        }}
                      />
                    ) : (
                      <div className="mt-4 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          className="rounded-xl bg-ink py-3 text-base font-bold text-white"
                          onClick={async () => {
                            await api('admin/orders/approve', { method: 'POST', body: JSON.stringify({ orderId: order.id }) })
                            await load()
                          }}
                        >
                          Aprobar
                        </button>
                        <DangerButton onClick={() => setRejectingId(order.id)}>Rechazar</DangerButton>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'vecinos' && (
        <div className="space-y-6">
          <section>
            <h2 className="text-lg font-extrabold">Pendientes de aprobación</h2>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {pendingResidents.length === 0 && <EmptyState text="No hay vecinos pendientes." />}
              {pendingResidents.map((resident) => (
                <ResidentCard key={resident.id} resident={resident} onChange={load} />
              ))}
            </div>
          </section>
          <section>
            <h2 className="text-lg font-extrabold">Aprobados</h2>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {approvedResidents.map((resident) => (
                <article key={resident.id} className="card-surface flex items-center gap-3 rounded-2xl p-4">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-ink text-sm font-extrabold text-white">
                    {initials(resident.name)}
                  </span>
                  <div>
                    <p className="font-extrabold">{resident.name}</p>
                    <p className="text-sm text-muted">
                      Apto {resident.apartment} · {resident.phone}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'cobros' && (
        <section>
          <div className="mb-4 flex items-center justify-between rounded-2xl bg-white px-4 py-3 card-surface">
            <p className="text-sm font-semibold text-muted">Total del mes</p>
            <p className="text-2xl font-extrabold tabular-nums">{formatUYU(total)}</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {charges.length === 0 && <EmptyState text="No hay cobros este mes." />}
            {charges.map((order) => (
              <ChargeCard key={order.id} order={order} />
            ))}
          </div>
        </section>
      )}
    </AppShell>
  )
}

function ResidentCard({ resident, onChange }: { resident: Resident; onChange: () => Promise<void> }) {
  return (
    <article className="card-surface rounded-2xl p-4">
      <div className="flex items-center gap-3">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-ink text-sm font-extrabold text-white">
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
            await api('admin/residents/status', { method: 'POST', body: JSON.stringify({ userId: resident.id, status: 'aprobado' }) })
            await onChange()
          }}
        >
          Aprobar
        </button>
        <DangerButton
          onClick={async () => {
            await api('admin/residents/status', { method: 'POST', body: JSON.stringify({ userId: resident.id, status: 'rechazado' }) })
            await onChange()
          }}
        >
          Rechazar
        </DangerButton>
      </div>
    </article>
  )
}

function AdminOrderForm({ building, today, onSaved }: { building: Building; today: string; onSaved: () => Promise<void> }) {
  const [apartment, setApartment] = useState('')
  const [neighborName, setNeighborName] = useState('')
  const [service, setService] = useState<ServiceId>('barbacoa')
  const [date, setDate] = useState(today)
  const [time, setTime] = useState('')
  const [taken, setTaken] = useState<string[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    if (!date) return
    api<{ taken: string[] }>(`slots?buildingId=${building.id}&service=${service}&date=${date}`)
      .then((data) => setTaken(data.taken))
      .catch((err: Error) => setError(err.message))
  }, [building.id, service, date])

  return (
    <Card className="p-5">
      <form
        className="space-y-4"
        onSubmit={async (event) => {
          event.preventDefault()
          setError('')
          try {
            await api('admin/orders', {
              method: 'POST',
              body: JSON.stringify({ apartment, neighborName, service, date, time }),
            })
            await onSaved()
          } catch (err) {
            setError(err instanceof Error ? err.message : 'No se pudo enviar')
          }
        }}
      >
        <h2 className="text-xl font-extrabold">Nuevo pedido para un vecino</h2>
        <TextInput value={apartment} onChange={(event) => setApartment(event.target.value)} placeholder="Apartamento" />
        <TextInput value={neighborName} onChange={(event) => setNeighborName(event.target.value)} placeholder="Nombre del vecino" />
        <select
          value={service}
          onChange={(event) => {
            setService(event.target.value as ServiceId)
            setTime('')
          }}
          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-lg"
        >
          <option value="barbacoa">Limpieza de barbacoa</option>
          <option value="salon">Limpieza de salón</option>
        </select>
        <p className="text-lg font-extrabold tabular-nums">Precio: {formatUYU(buildingPrice(building, service))}</p>
        <SlotPicker today={today} date={date} time={time} onDate={(value) => { setDate(value); setTime('') }} onTime={setTime} isTaken={(slot) => taken.includes(slot)} />
        {time && (
          <p className="text-base">
            {formatDateLong(date)} · {time}
          </p>
        )}
        {error && <p className="text-base font-bold text-rose-700">{error}</p>}
        <PrimaryButton type="submit" disabled={!time}>
          Enviar pedido
        </PrimaryButton>
      </form>
    </Card>
  )
}
