'use client'

import { Bell, ChevronRight, Flame, Home, Info, Receipt, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { SlotPicker } from '../components/SlotPicker'
import { StatusPill } from '../components/StatusPill'
import { Wordmark } from '../components/BrandMark'
import { api } from '../lib/api'
import { buildingPrice, formatDateLong, formatDateShort, formatUYU, serviceName } from '../lib/format'
import type { Building, Order, ServiceId, SessionUser } from '../types'

type Step = 'home' | 'orders' | 'book' | 'confirm' | 'done' | 'avisos'

export function ResidentApp({ user, onLogout }: { user: SessionUser; onLogout: () => void }) {
  const [building, setBuilding] = useState<Building | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [unread, setUnread] = useState(0)
  const [today, setToday] = useState('')
  const [status, setStatus] = useState(user.residentStatus)
  const [step, setStep] = useState<Step>('home')
  const [service, setService] = useState<ServiceId | null>(null)
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [taken, setTaken] = useState<string[]>([])
  const [notices, setNotices] = useState<{ id: string; message: string; read_at: string | null }[]>([])
  const [error, setError] = useState('')

  async function load() {
    const home = await api<{
      building: Building
      orders: Order[]
      unread: number
      today: string
      residentStatus: string
    }>('resident/home')
    setBuilding(home.building)
    setOrders(home.orders)
    setUnread(home.unread)
    setToday(home.today)
    setDate((current) => current || home.today)
    setStatus(home.residentStatus)
  }

  async function openNotices() {
    const data = await api<{ notifications: { id: string; message: string; read_at: string | null }[] }>('notifications')
    setNotices(data.notifications)
    await api('notifications/read', { method: 'POST', body: '{}' })
    setUnread(0)
    setStep('avisos')
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message))
  }, [])

  useEffect(() => {
    if (!building || !service || !date) return
    api<{ taken: string[] }>(`slots?buildingId=${building.id}&service=${service}&date=${date}`)
      .then((data) => setTaken(data.taken))
      .catch((err: Error) => setError(err.message))
  }, [building, service, date])

  const showTabs = step === 'home' || step === 'orders' || step === 'avisos'

  return (
    <div className="flex min-h-0 flex-1 justify-center overflow-hidden bg-sand lg:px-6 lg:py-6">
      <div className="flex h-full min-h-0 w-full flex-col bg-sand lg:max-w-[430px] lg:overflow-hidden lg:rounded-[2rem] lg:border lg:border-slate-200 lg:shadow-xl">
        {status === 'pendiente' || status === 'rechazado' || !building ? (
          <main className="px-5 py-8">
            <Wordmark tone="dark" />
            {status === 'pendiente' && (
              <>
                <h1 className="mt-6 text-3xl font-extrabold">Cuenta pendiente</h1>
                <p className="mt-3 text-base">
                  Tu registro está esperando aprobación. Cuando la administración o la empresa te apruebe, vas a poder pedir la limpieza.
                </p>
                <button
                  type="button"
                  className="mt-6 w-full rounded-xl bg-ink py-3.5 text-lg font-bold text-white"
                  onClick={() => load().catch((err: Error) => setError(err.message))}
                >
                  Revisar de nuevo
                </button>
              </>
            )}
            {status === 'rechazado' && (
              <>
                <h1 className="mt-6 text-3xl font-extrabold">Registro rechazado</h1>
                <p className="mt-3 text-base">La administración no aprobó esta cuenta, así que no se pueden hacer pedidos.</p>
              </>
            )}
            {!building && status !== 'pendiente' && status !== 'rechazado' && <p className="mt-6 text-lg">{error || 'Cargando…'}</p>}
            {error && status === 'pendiente' && <p className="mt-3 text-base font-bold text-rose-700">{error}</p>}
            <button type="button" className="mt-6 text-sm font-bold text-navy" onClick={onLogout}>
              Salir
            </button>
          </main>
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {step === 'home' && (
                <HomeScreen
                  user={user}
                  building={building}
                  unread={unread}
                  onBook={(item) => {
                    setService(item)
                    setTime('')
                    setStep('book')
                  }}
                  onNotices={openNotices}
                />
              )}
              {step === 'orders' && <OrdersScreen orders={orders} />}
              {step === 'avisos' && <NoticesScreen notices={notices} />}
              {step === 'done' && (
                <main className="px-5 py-8">
                  <h1 className="text-3xl font-extrabold">Pedido enviado</h1>
                  <button
                    type="button"
                    className="mt-6 w-full rounded-xl bg-ink py-3.5 text-lg font-bold text-white"
                    onClick={() => {
                      setStep('orders')
                      load()
                    }}
                  >
                    Ver mis pedidos
                  </button>
                </main>
              )}
              {step === 'book' && service && (
                <main className="px-5 py-5">
                  <StepProgress current={2} />
                  <button type="button" className="mt-4 text-sm font-bold text-navy" onClick={() => setStep('home')}>
                    Volver
                  </button>
                  <h1 className="mt-2 text-3xl font-extrabold">{serviceName(service)}</h1>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums">{formatUYU(buildingPrice(building, service))}</p>
                  <div className="mt-5">
                    <SlotPicker
                      today={today}
                      date={date}
                      time={time}
                      onDate={(value) => {
                        setDate(value)
                        setTime('')
                      }}
                      onTime={setTime}
                      isTaken={(slot) => taken.includes(slot)}
                    />
                  </div>
                </main>
              )}
              {step === 'confirm' && service && time && (
                <main className="px-5 py-5 pb-8">
                  <StepProgress current={3} />
                  <button type="button" className="mt-4 text-sm font-bold text-navy" onClick={() => setStep('book')}>
                    Volver
                  </button>
                  <h1 className="mt-2 text-3xl font-extrabold">Revisá tu pedido</h1>
                  <article className="card-surface mt-4 rounded-2xl p-5">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0B1F3A]/8 text-ink">
                        {service === 'barbacoa' ? <Flame className="h-5 w-5" strokeWidth={1.75} /> : <Sparkles className="h-5 w-5" strokeWidth={1.75} />}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-muted">Servicio</p>
                        <p className="text-lg font-extrabold">{serviceName(service)}</p>
                      </div>
                    </div>
                    <div className="my-4 border-t border-dashed border-slate-300" />
                    <p className="text-sm font-semibold text-muted">Fecha y hora</p>
                    <p className="text-lg font-extrabold">
                      {formatDateLong(date)} · {time}
                    </p>
                    <div className="my-4 border-t border-dashed border-slate-300" />
                    <p className="text-sm font-semibold text-muted">Precio</p>
                    <p className="text-3xl font-extrabold tabular-nums">{formatUYU(buildingPrice(building, service))}</p>
                  </article>
                  <p className="mt-4 flex items-start gap-2 rounded-2xl bg-[#0B1F3A]/8 px-4 py-3 text-base font-bold text-ink">
                    <Info className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.75} />
                    Se cobra en los gastos comunes del apto {user.apartment}
                  </p>
                  {error && <p className="mt-3 text-base font-bold text-rose-700">{error}</p>}
                </main>
              )}
            </div>

            {(step === 'book' || step === 'confirm') && (
              <div className="shrink-0 border-t border-slate-200 bg-white px-5 py-3">
                {step === 'book' && (
                  <button
                    type="button"
                    disabled={!time}
                    className="w-full rounded-xl bg-ink py-3.5 text-lg font-bold text-white disabled:opacity-40"
                    onClick={() => setStep('confirm')}
                  >
                    Continuar
                  </button>
                )}
                {step === 'confirm' && service && time && (
                  <button
                    type="button"
                    className="w-full rounded-xl bg-ink py-3.5 text-lg font-bold text-white"
                    onClick={async () => {
                      setError('')
                      try {
                        await api('resident/orders', { method: 'POST', body: JSON.stringify({ service, date, time }) })
                        setStep('done')
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'No se pudo confirmar')
                      }
                    }}
                  >
                    Confirmar pedido
                  </button>
                )}
              </div>
            )}

            {showTabs && (
              <nav className="grid shrink-0 grid-cols-3 border-t border-slate-200 bg-white px-2 py-1.5">
                {[
                  { id: 'home' as const, label: 'Inicio', icon: Home },
                  { id: 'orders' as const, label: 'Mis pedidos', icon: Receipt },
                  { id: 'avisos' as const, label: 'Avisos', icon: Bell },
                ].map((item) => {
                  const Icon = item.icon
                  const selected = step === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => (item.id === 'avisos' ? openNotices() : setStep(item.id))}
                      className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${selected ? 'text-ink' : 'text-slate-500'}`}
                    >
                      <span className={`inline-flex h-7 w-10 items-center justify-center rounded-full ${selected ? 'bg-[#0B1F3A]/8' : ''}`}>
                        <Icon className="h-4 w-4" strokeWidth={selected ? 2.2 : 1.75} />
                      </span>
                      {item.label}
                      {item.id === 'avisos' && unread > 0 && (
                        <span className="absolute top-1 right-6 h-2.5 w-2.5 rounded-full bg-amber-500" />
                      )}
                    </button>
                  )
                })}
              </nav>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function HomeScreen({
  user,
  building,
  unread,
  onBook,
  onNotices,
}: {
  user: SessionUser
  building: Building
  unread: number
  onBook: (service: ServiceId) => void
  onNotices: () => void
}) {
  return (
    <main>
      <header className="rounded-b-[2rem] bg-ink px-5 pt-5 pb-8 text-white">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-white/70">Hola, {user.name.split(' ')[0]}</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight">{building.name}</h1>
            <p className="mt-2 inline-flex rounded-full bg-white/10 px-2.5 py-1 text-sm font-bold">Apto {user.apartment}</p>
          </div>
          <button
            type="button"
            onClick={onNotices}
            aria-label="Avisos"
            className="relative inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10"
          >
            <Bell className="h-5 w-5" strokeWidth={1.75} />
            {unread > 0 && <span className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-amber-400" />}
          </button>
        </div>
      </header>
      <div className="px-5 pt-5">
        <h2 className="text-lg font-extrabold">¿Qué necesitás limpiar?</h2>
        <div className="mt-3 space-y-3">
          {(['barbacoa', 'salon'] as ServiceId[]).map((item) => {
            const Icon = item === 'barbacoa' ? Flame : Sparkles
            return (
              <button
                key={item}
                type="button"
                onClick={() => onBook(item)}
                className="card-surface flex w-full items-center gap-3 rounded-2xl p-4 text-left"
              >
                <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-navy">
                  <Icon className="h-6 w-6" strokeWidth={1.75} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-extrabold">{serviceName(item)}</span>
                  <span className="block text-sm text-muted">Después de tu evento</span>
                  <span className="mt-1 block text-lg font-extrabold tabular-nums">{formatUYU(buildingPrice(building, item))}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-navy" strokeWidth={1.75} />
              </button>
            )
          })}
        </div>
      </div>
    </main>
  )
}

function OrdersScreen({ orders }: { orders: Order[] }) {
  return (
    <main className="px-5 py-5">
      <h1 className="text-2xl font-extrabold">Mis pedidos</h1>
      <div className="mt-4 space-y-3">
        {orders.length === 0 && <p className="card-surface rounded-2xl p-5 text-base text-muted">Todavía no tenés pedidos.</p>}
        {orders.map((order) => {
          const Icon = order.service === 'barbacoa' ? Flame : Sparkles
          return (
            <article key={order.id} className="card-surface rounded-2xl p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="inline-flex items-center gap-2 text-base font-extrabold">
                  <Icon className="h-4 w-4 text-navy" strokeWidth={1.75} />
                  {serviceName(order.service)}
                </p>
                <StatusPill status={order.status} />
              </div>
              <p className="mt-2 text-sm text-muted">
                {formatDateShort(order.date)} · {order.time}
              </p>
              <p className="mt-1 text-lg font-extrabold tabular-nums">{formatUYU(order.price)}</p>
              {order.status === 'confirmado' && order.employeeName && <p className="mt-2 text-sm">Va {order.employeeName}</p>}
              {order.status === 'rechazado' && order.rejectionReason && (
                <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-sm font-bold text-rose-800">Motivo: {order.rejectionReason}</p>
              )}
            </article>
          )
        })}
      </div>
    </main>
  )
}

function NoticesScreen({ notices }: { notices: { id: string; message: string; read_at: string | null }[] }) {
  return (
    <main className="px-5 py-5">
      <h1 className="text-2xl font-extrabold">Avisos</h1>
      <div className="mt-4 space-y-3">
        {notices.length === 0 && <p className="card-surface rounded-2xl p-5 text-base text-muted">No tenés avisos.</p>}
        {notices.map((notice) => (
          <article key={notice.id} className="card-surface rounded-2xl p-4 text-base">
            {notice.message}
          </article>
        ))}
      </div>
    </main>
  )
}

function StepProgress({ current }: { current: 1 | 2 | 3 }) {
  const steps = ['Servicio', 'Fecha y hora', 'Confirmar']
  return (
    <ol className="grid grid-cols-3 gap-2">
      {steps.map((label, index) => {
        const step = (index + 1) as 1 | 2 | 3
        const active = step <= current
        return (
          <li key={label} className={`rounded-full px-2 py-1.5 text-center text-[11px] font-bold ${active ? 'bg-ink text-white' : 'bg-white text-muted'}`}>
            {step} {label}
          </li>
        )
      })}
    </ol>
  )
}
