'use client'

import { Building2, CalendarCheck, LogOut, Lock, Mail, RotateCcw, ShieldCheck, UserRound, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Wordmark } from './components/BrandMark'
import { api } from './lib/api'
import type { Role, SessionUser } from './types'
import { ErrorText, Field, PrimaryButton, SecondaryButton } from './ui'
import { AdminPanel } from './views/AdminPanel'
import { CompanyView } from './views/CompanyView'
import { OwnerView } from './views/OwnerView'
import { ResidentApp } from './views/ResidentApp'

const DEMO_ROLES: { id: Role; label: string; short: string }[] = [
  { id: 'owner', label: 'Dueño', short: 'Dueño' },
  { id: 'company', label: 'Empresa', short: 'Empresa' },
  { id: 'admin', label: 'Admin', short: 'Admin' },
  { id: 'resident', label: 'Vecino', short: 'Vecino' },
]

export function AppClient() {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [ready, setReady] = useState(false)
  const [needsOwner, setNeedsOwner] = useState(false)

  async function refresh() {
    const data = await api<{ user: SessionUser | null }>('auth/me')
    setUser(data.user)
    const setup = await api<{ needsOwner: boolean }>('auth/setup-status')
    setNeedsOwner(setup.needsOwner)
    setReady(true)
  }

  async function logout() {
    await api('auth/logout', { method: 'POST', body: '{}' })
    await refresh()
  }

  useEffect(() => {
    const buildingId = new URLSearchParams(window.location.search).get('edificio')
    if (buildingId) {
      window.location.replace(`/registro?edificio=${encodeURIComponent(buildingId)}`)
      return
    }
    refresh().catch(() => setReady(true))
  }, [])

  if (!ready) {
    return <p className="p-6 text-lg font-bold">Cargando EDILO…</p>
  }

  if (!user) {
    return <LoginScreen needsOwner={needsOwner} onDone={refresh} />
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-sand">
      {user.isDemo && <DemoBar role={user.role} onChange={refresh} />}
      {user.role !== 'owner' && user.companyStatus === 'suspendida' ? (
        <p className="mx-auto max-w-xl p-6 text-lg font-bold">
          La empresa está suspendida. No se puede operar hasta que EDILO la reactive.
        </p>
      ) : (
        <>
          {user.role === 'owner' && <OwnerView user={user} onLogout={logout} />}
          {user.role === 'company' && <CompanyView user={user} onLogout={logout} />}
          {user.role === 'admin' && <AdminPanel user={user} onLogout={logout} />}
          {user.role === 'resident' && <ResidentApp user={user} onLogout={logout} />}
        </>
      )}
    </div>
  )
}

function LoginScreen({ needsOwner, onDone }: { needsOwner: boolean; onDone: () => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  return (
    <main className="min-h-dvh overflow-y-auto bg-sand lg:grid lg:grid-cols-[46%_54%]">
      <section className="relative overflow-hidden bg-ink px-6 pt-8 pb-16 text-white lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-12 lg:pb-12">
        <div className="pointer-events-none absolute inset-0 opacity-40 [background-image:linear-gradient(rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.06)_1px,transparent_1px)] [background-size:28px_28px]" />
        <div className="pointer-events-none absolute -top-16 right-0 h-64 w-64 rounded-full bg-[#1E4D8C]/50 blur-3xl" />
        <div className="relative">
          <Wordmark />
          <h1 className="mt-8 max-w-md text-3xl font-extrabold tracking-tight lg:mt-16 lg:text-5xl">
            Limpieza de barbacoas y salones, en un solo lugar.
          </h1>
          <p className="mt-3 max-w-md text-base text-white/75 lg:text-lg">
            Pedidos claros para el edificio, la administración y la empresa de limpieza.
          </p>
        </div>
        <ul className="relative mt-8 hidden space-y-4 lg:block">
          {[
            { icon: Building2, text: 'Pedidos ordenados por edificio' },
            { icon: CalendarCheck, text: 'Aprobación opcional y calendario real' },
            { icon: Wallet, text: 'Cobros del mes listos para Excel' },
          ].map((item) => (
            <li key={item.text} className="flex items-center gap-3 text-base font-semibold">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10">
                <item.icon className="h-5 w-5" strokeWidth={1.75} />
              </span>
              {item.text}
            </li>
          ))}
        </ul>
      </section>

      <section className="relative -mt-8 px-4 pb-8 lg:mt-0 lg:flex lg:items-center lg:justify-center lg:px-10 lg:py-12">
        <div className="card-surface mx-auto w-full max-w-md rounded-3xl p-6 lg:p-8">
          <p className="text-sm font-bold tracking-[0.16em] text-navy uppercase">{needsOwner ? 'Primera vez' : 'Acceso'}</p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight">{needsOwner ? 'Crear cuenta del dueño' : 'Entrar'}</h2>
          <form
            className="mt-6 space-y-4"
            onSubmit={async (event) => {
              event.preventDefault()
              setError('')
              try {
                if (needsOwner) {
                  await api('auth/setup-owner', {
                    method: 'POST',
                    body: JSON.stringify({ name, email, password }),
                  })
                } else {
                  await api('auth/login', {
                    method: 'POST',
                    body: JSON.stringify({ email, password }),
                  })
                }
                await onDone()
              } catch (err) {
                setError(err instanceof Error ? err.message : 'No se pudo entrar')
              }
            }}
          >
            {needsOwner && <Field label="Nombre" value={name} onChange={setName} icon={UserRound} />}
            <Field label="Email" value={email} onChange={setEmail} type="email" icon={Mail} />
            <Field label="Contraseña" value={password} onChange={setPassword} type="password" icon={Lock} />
            <ErrorText message={error} />
            <PrimaryButton type="submit">{needsOwner ? 'Crear cuenta' : 'Entrar'}</PrimaryButton>
          </form>
          <div className="my-5 flex items-center gap-3 text-sm font-bold text-muted">
            <span className="h-px flex-1 bg-slate-200" />
            o
            <span className="h-px flex-1 bg-slate-200" />
          </div>
          <SecondaryButton
            onClick={async () => {
              setError('')
              try {
                await api('demo/start', { method: 'POST', body: JSON.stringify({ role: 'owner' }) })
                await onDone()
              } catch (err) {
                setError(err instanceof Error ? err.message : 'No se pudo abrir el modo demo')
              }
            }}
          >
            <ShieldCheck className="h-5 w-5" strokeWidth={1.75} />
            Probar en Modo Demo
          </SecondaryButton>
        </div>
      </section>
    </main>
  )
}

function DemoBar({ role, onChange }: { role: Role; onChange: () => Promise<void> }) {
  async function switchRole(next: Role) {
    await api('demo/start', { method: 'POST', body: JSON.stringify({ role: next }) })
    await onChange()
  }

  return (
    <div className="flex h-12 items-center gap-2 border-b border-white/10 bg-[#08172B] px-3 text-white">
      <span className="shrink-0 rounded-full bg-amber-300 px-2 py-0.5 text-[11px] font-extrabold tracking-wide text-[#0B1F3A]">DEMO</span>
      <div className="hidden min-w-0 flex-1 items-center gap-1 lg:flex">
        {DEMO_ROLES.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => switchRole(item.id)}
            className={`rounded-full px-3 py-1 text-sm font-semibold ${
              role === item.id ? 'bg-white text-ink' : 'text-white/75 hover:bg-white/10 hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <select
        aria-label="Cambiar perfil de demo"
        value={role}
        onChange={(event) => switchRole(event.target.value as Role)}
        className="min-w-0 flex-1 rounded-lg border border-white/15 bg-white/10 px-2 py-1.5 text-sm font-semibold text-white lg:hidden"
      >
        {DEMO_ROLES.map((item) => (
          <option key={item.id} value={item.id} className="text-ink">
            {item.short}
          </option>
        ))}
      </select>
      <button
        type="button"
        aria-label="Reiniciar demo"
        title="Reiniciar demo"
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10"
        onClick={async () => {
          if (!window.confirm('¿Reiniciar la demo?')) return
          await api('demo/reset', { method: 'POST', body: '{}' })
          await onChange()
        }}
      >
        <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
      </button>
      <button
        type="button"
        aria-label="Salir a login real"
        title="Salir a login real"
        className="inline-flex h-8 items-center gap-1 rounded-lg bg-white/10 px-2 text-xs font-bold"
        onClick={async () => {
          await api('auth/logout', { method: 'POST', body: '{}' })
          await onChange()
        }}
      >
        <LogOut className="h-4 w-4" strokeWidth={1.75} />
        <span className="hidden sm:inline">Salir</span>
      </button>
    </div>
  )
}
