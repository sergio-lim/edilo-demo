'use client'

import type { LucideIcon } from 'lucide-react'
import { Bell, LogOut } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { ReactNode } from 'react'
import type { SessionUser } from '../types'
import { Wordmark } from './BrandMark'

export type NavItem = {
  id: string
  label: string
  shortLabel: string
  icon: LucideIcon
}

export function AppShell({
  user,
  roleLabel,
  contextLabel,
  nav,
  active,
  onNavigate,
  title,
  subtitle,
  action,
  onLogout,
  children,
}: {
  user: SessionUser
  roleLabel: string
  contextLabel?: string
  nav: NavItem[]
  active: string
  onNavigate: (id: string) => void
  title: string
  subtitle?: string
  action?: ReactNode
  onLogout: () => void
  children: ReactNode
}) {
  const [sinLeer, setSinLeer] = useState(0)
  useEffect(() => {
    if (user.rol === 'residente' || user.rol === 'superadmin') return
    api<{ notificaciones: { leida_en: string | null }[] }>('notificaciones')
      .then((data) => setSinLeer(data.notificaciones.filter((item) => !item.leida_en).length))
      .catch(() => undefined)
  }, [user.id, user.rol, active])
  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-sand">
      <aside className="hidden h-full w-64 shrink-0 flex-col bg-ink text-white lg:flex">
        <div className="px-5 pt-6 pb-5">
          <Wordmark />
          <p className="mt-4 inline-flex rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold tracking-[0.14em] text-white/80">
            {roleLabel}
          </p>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3">
          {nav.map((item) => {
            const Icon = item.icon
            const selected = item.id === active
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold ${
                  selected ? 'bg-white text-ink' : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={1.75} />
                {item.label}
              </button>
            )
          })}
        </nav>
        <div className="mt-auto border-t border-white/10 px-4 py-4">
          <p className="truncate text-sm font-bold">{user.nombre}</p>
          <p className="truncate text-xs text-white/60">{user.email}</p>
          <button
            type="button"
            onClick={onLogout}
            className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-white/80 hover:text-white"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
            Salir
          </button>
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 bg-ink px-4 py-3 text-white lg:hidden">
          <div className="min-w-0">
            <Wordmark />
            <p className="mt-1 truncate text-xs text-white/70">{contextLabel || roleLabel}</p>
          </div>
          <div className="flex items-center gap-2">
            {user.rol !== 'residente' && user.rol !== 'superadmin' && (
              <button type="button" aria-label="Avisos" onClick={() => onNavigate('avisos')} className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10">
                <Bell className="h-4 w-4" strokeWidth={1.75} />
                {sinLeer > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-amber-300 px-1 text-[10px] font-extrabold text-ink">{sinLeer}</span>}
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              aria-label="Salir"
              title="Salir"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </header>

        <header className="hidden items-center justify-between gap-4 border-b border-slate-200 bg-white px-8 py-5 lg:flex">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-3">
            {user.rol !== 'residente' && user.rol !== 'superadmin' && (
              <button type="button" aria-label="Avisos" onClick={() => onNavigate('avisos')} className="relative inline-flex h-10 items-center gap-2 rounded-xl border px-3 font-bold">
                <Bell className="h-4 w-4" strokeWidth={1.75} />
                Avisos
                {sinLeer > 0 && <span className="rounded-full bg-ink px-2 text-xs text-white">{sinLeer}</span>}
              </button>
            )}
            {action}
          </div>
        </header>

        <div className="border-b border-slate-200 bg-white px-4 py-4 lg:hidden">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
              {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
            </div>
          </div>
          {action && <div className="mt-3">{action}</div>}
        </div>

        <main className="mx-auto min-h-0 w-full max-w-6xl flex-1 overflow-y-auto px-4 py-5 pb-6 lg:px-8 lg:py-8">{children}</main>

        <nav className="z-30 shrink-0 border-t border-slate-200 bg-white/95 shadow-[0_-8px_24px_rgba(11,31,58,0.06)] backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-lg gap-1 overflow-x-auto px-1 py-1.5">
            {nav.map((item) => {
              const Icon = item.icon
              const selected = item.id === active
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`flex min-h-14 min-w-16 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-bold ${
                    selected ? 'text-ink' : 'text-slate-500'
                  }`}
                >
                  <span className={`inline-flex h-7 w-10 items-center justify-center rounded-full ${selected ? 'bg-[#0B1F3A]/8' : ''}`}>
                    <Icon className="h-4 w-4" strokeWidth={selected ? 2.2 : 1.75} />
                  </span>
                  {item.shortLabel}
                </button>
              )
            })}
          </div>
        </nav>
      </div>
    </div>
  )
}
