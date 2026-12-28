'use client'

import { Building2, ClipboardList, Plus, Users, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AppShell } from '../components/AppShell'
import { api } from '../lib/api'
import { formatUYU } from '../lib/format'
import type { SessionUser } from '../types'
import { Card, EmptyState, ErrorText, Field, KpiCard, PrimaryButton, initials } from '../ui'

type Company = {
  id: string
  name: string
  email: string
  phone: string
  status: string
  building_count: number
}

type Tab = 'resumen' | 'empresas'

export function OwnerView({ user, onLogout }: { user: SessionUser; onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>('resumen')
  const [summary, setSummary] = useState({ companies: 0, buildings: 0, ordersThisMonth: 0, amountThisMonth: 0 })
  const [companies, setCompanies] = useState<Company[]>([])
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [created, setCreated] = useState<{ email: string; initialPassword: string } | null>(null)
  const [error, setError] = useState('')

  async function load() {
    const [nextSummary, nextCompanies] = await Promise.all([
      api<typeof summary>('owner/summary'),
      api<{ companies: Company[] }>('owner/companies'),
    ])
    setSummary(nextSummary)
    setCompanies(nextCompanies.companies)
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message))
  }, [])

  return (
    <AppShell
      user={user}
      roleLabel="DUEÑO DE EDILO"
      nav={[
        { id: 'resumen', label: 'Resumen', shortLabel: 'Resumen', icon: ClipboardList },
        { id: 'empresas', label: 'Empresas', shortLabel: 'Empresas', icon: Building2 },
      ]}
      active={tab}
      onNavigate={(id) => setTab(id as Tab)}
      title={tab === 'resumen' ? 'Resumen' : 'Empresas'}
      subtitle={tab === 'resumen' ? 'El mes en curso, de un vistazo.' : 'Alta, estado y edificios de cada empresa.'}
      action={
        <button
          type="button"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-bold text-white"
          onClick={() => {
            setTab('empresas')
            setShowForm(true)
          }}
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
          Nueva empresa
        </button>
      }
      onLogout={onLogout}
    >
      <ErrorText message={error} />
      {tab === 'resumen' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <KpiCard label="Empresas" value={String(summary.companies)} icon={Building2} />
            <KpiCard label="Edificios" value={String(summary.buildings)} icon={Users} />
            <KpiCard label="Pedidos del mes" value={String(summary.ordersThisMonth)} icon={ClipboardList} />
            <KpiCard label="Total del mes" value={formatUYU(summary.amountThisMonth)} icon={Wallet} />
          </div>
          <section>
            <h2 className="text-lg font-extrabold">Empresas</h2>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              {companies.map((company) => (
                <CompanyCard key={company.id} company={company} onChanged={load} />
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'empresas' && (
        <div className="space-y-4">
          {created && (
            <Card className="p-5">
              <p className="text-lg font-extrabold">Cuenta creada</p>
              <p className="mt-2 text-base">Email: {created.email}</p>
              <p className="text-base font-extrabold">Contraseña inicial: {created.initialPassword}</p>
              <p className="mt-2 text-base text-muted">Compartila ahora. No se vuelve a mostrar.</p>
            </Card>
          )}
          {showForm && (
            <Card className="p-5">
              <form
                className="space-y-4"
                onSubmit={async (event) => {
                  event.preventDefault()
                  setError('')
                  try {
                    const result = await api<{ email: string; initialPassword: string }>('owner/companies', {
                      method: 'POST',
                      body: JSON.stringify({ name, email, phone, password }),
                    })
                    setCreated(result)
                    setName('')
                    setEmail('')
                    setPhone('')
                    setPassword('')
                    setShowForm(false)
                    await load()
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'No se pudo crear')
                  }
                }}
              >
                <h2 className="text-xl font-extrabold">Nueva empresa</h2>
                <Field label="Nombre" value={name} onChange={setName} />
                <Field label="Email" value={email} onChange={setEmail} type="email" />
                <Field label="Teléfono" value={phone} onChange={setPhone} />
                <Field label="Contraseña inicial (opcional)" value={password} onChange={setPassword} type="password" />
                <PrimaryButton type="submit">Crear empresa y usuario</PrimaryButton>
              </form>
            </Card>
          )}
          {companies.length === 0 && <EmptyState text="Todavía no hay empresas." />}
          <div className="grid gap-4 md:grid-cols-2">
            {companies.map((company) => (
              <CompanyCard key={company.id} company={company} onChanged={load} />
            ))}
          </div>
        </div>
      )}
    </AppShell>
  )
}

function CompanyCard({ company, onChanged }: { company: Company; onChanged: () => Promise<void> }) {
  const active = company.status === 'activa'
  return (
    <article className="card-surface rounded-2xl p-5">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-extrabold text-white">
          {initials(company.name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-lg font-extrabold">{company.name}</p>
          <p className="truncate text-sm text-muted">{company.email}</p>
          <p className="text-sm text-muted">{company.phone}</p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-sm font-semibold">
          {company.building_count} {company.building_count === 1 ? 'edificio' : 'edificios'}
        </p>
        <span className={`rounded-full px-2.5 py-1 text-sm font-bold ${active ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
          {active ? 'Activa' : 'Suspendida'}
        </span>
      </div>
      <button
        type="button"
        className="mt-4 w-full rounded-xl bg-ink py-3 text-base font-bold text-white"
        onClick={async () => {
          await api('owner/companies/status', {
            method: 'POST',
            body: JSON.stringify({
              companyId: company.id,
              status: active ? 'suspendida' : 'activa',
            }),
          })
          await onChanged()
        }}
      >
        {active ? 'Suspender' : 'Activar'}
      </button>
    </article>
  )
}
