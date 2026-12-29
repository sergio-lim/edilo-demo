'use client'

import { Lock, Mail, ShieldCheck, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Wordmark } from './components/BrandMark'
import { api } from './lib/api'
import type { SessionUser } from './types'
import { ErrorText, Field, PrimaryButton, SecondaryButton } from './ui'
import { Panel } from './views/Panel'

const DEMO = [
  { id: 'superadmin', label: 'Superadmin' },
  { id: 'admin_empresa', label: 'Empresa Este' },
  { id: 'admin_empresa_sur', label: 'Empresa Sur' },
  { id: 'admin_edificio', label: 'Edificio' },
  { id: 'residente', label: 'Residente' },
  { id: 'residente_pendiente', label: 'Pendiente' },
]

export function AppClient() {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [ready, setReady] = useState(false)
  const [needsSuperadmin, setNeedsSuperadmin] = useState(false)
  const [recover, setRecover] = useState(false)

  async function refresh() {
    const data = await api<{ user: SessionUser | null }>('auth/me')
    setUser(data.user)
    const setup = await api<{ needsSuperadmin: boolean }>('auth/setup-status')
    setNeedsSuperadmin(setup.needsSuperadmin)
    setReady(true)
  }

  async function logout() {
    await api('auth/logout', { method: 'POST', body: '{}' })
    await refresh()
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('token') || params.get('codigo') || params.get('edificio')) {
      window.location.replace(`/registro${window.location.search}`)
      return
    }
    refresh().catch(() => setReady(true))
  }, [])

  if (!ready) return <p className="p-6 text-lg font-bold">Cargando EDILO…</p>
  if (!user) {
    return <LoginScreen needsSuperadmin={needsSuperadmin} recover={recover} onRecover={setRecover} onDone={refresh} />
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-sand">
      {user.esDemo && <DemoBar onChange={refresh} />}
      {user.rol !== 'superadmin' && user.empresaEstado === 'suspendida' ? (
        <p className="p-6 text-lg font-bold">La empresa está suspendida. No se puede operar hasta que EDILO la reactive.</p>
      ) : (
        <Panel key={user.id} user={user} onLogout={logout} />
      )}
    </div>
  )
}

function LoginScreen({
  needsSuperadmin,
  recover,
  onRecover,
  onDone,
}: {
  needsSuperadmin: boolean
  recover: boolean
  onRecover: (value: boolean) => void
  onDone: () => Promise<void>
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  return (
    <main className="min-h-dvh overflow-y-auto bg-sand lg:grid lg:grid-cols-[46%_54%]">
      <section className="bg-ink px-6 py-10 text-white lg:px-12">
        <Wordmark />
        <h1 className="mt-10 max-w-md text-4xl font-extrabold tracking-tight">Servicios para edificios, en un solo lugar.</h1>
        <p className="mt-3 max-w-md text-white/75">El residente pide, la empresa confirma y el mes cierra con los cargos listos.</p>
      </section>
      <section className="px-4 py-8 lg:flex lg:items-center lg:justify-center">
        <div className="card-surface mx-auto w-full max-w-md rounded-3xl p-6">
          <h2 className="text-3xl font-extrabold">{needsSuperadmin ? 'Crear superadministrador' : recover ? 'Recuperar contraseña' : 'Entrar'}</h2>
          <form
            className="mt-6 space-y-4"
            onSubmit={async (event) => {
              event.preventDefault()
              setBusy(true)
              setError('')
              setInfo('')
              try {
                if (needsSuperadmin) {
                  await api('auth/setup-superadmin', { method: 'POST', body: JSON.stringify({ nombre, email, password }) })
                  await onDone()
                } else if (recover) {
                  const data = await api<{ mensaje: string }>('auth/recuperar', { method: 'POST', body: JSON.stringify({ email }) })
                  setInfo(data.mensaje)
                } else {
                  await api('auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })
                  await onDone()
                }
              } catch (err) {
                setError(err instanceof Error ? err.message : 'No se pudo entrar')
              } finally {
                setBusy(false)
              }
            }}
          >
            {needsSuperadmin && <Field label="Nombre" value={nombre} onChange={setNombre} icon={UserRound} />}
            <Field label="Correo" value={email} onChange={setEmail} type="email" icon={Mail} />
            {!recover && <Field label="Contraseña" value={password} onChange={setPassword} type="password" icon={Lock} />}
            <ErrorText message={error} />
            {info && <p className="font-bold text-navy">{info}</p>}
            <PrimaryButton type="submit" disabled={busy}>{needsSuperadmin ? 'Crear cuenta' : recover ? 'Enviar enlace' : 'Entrar'}</PrimaryButton>
          </form>
          {!needsSuperadmin && (
            <button type="button" className="mt-4 text-sm font-bold text-navy" onClick={() => onRecover(!recover)}>
              {recover ? 'Volver al ingreso' : 'Olvidé mi contraseña'}
            </button>
          )}
          <div className="mt-6">
            <SecondaryButton
              onClick={async () => {
                setError('')
                try {
                  await api('demo/start', { method: 'POST', body: JSON.stringify({ perfil: 'superadmin' }) })
                  await onDone()
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'No se pudo abrir el modo demo')
                }
              }}
            >
              <ShieldCheck className="h-5 w-5" />
              Probar en Modo Demo
            </SecondaryButton>
          </div>
        </div>
      </section>
    </main>
  )
}

function DemoBar({ onChange }: { onChange: () => Promise<void> }) {
  return (
    <div className="flex h-12 items-center gap-2 bg-[#08172B] px-3 text-white">
      <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[11px] font-extrabold text-ink">DEMO</span>
      <select
        aria-label="Cambiar perfil de demo"
        className="min-w-0 flex-1 rounded-lg bg-white/10 px-2 py-1.5 text-sm font-semibold"
        onChange={async (event) => {
          await api('demo/start', { method: 'POST', body: JSON.stringify({ perfil: event.target.value }) })
          await onChange()
        }}
        defaultValue="superadmin"
      >
        {DEMO.map((item) => (
          <option key={item.id} value={item.id} className="text-ink">{item.label}</option>
        ))}
      </select>
      <button
        type="button"
        className="rounded-lg bg-white/10 px-2 py-1 text-xs font-bold"
        onClick={async () => {
          if (!window.confirm('¿Reiniciar la demo?')) return
          await api('demo/reset', { method: 'POST', body: '{}' })
          await api('demo/start', { method: 'POST', body: JSON.stringify({ perfil: 'superadmin' }) })
          await onChange()
        }}
      >
        Reiniciar
      </button>
    </div>
  )
}
