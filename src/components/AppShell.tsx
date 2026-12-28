'use client'

import type { LucideIcon } from 'lucide-react'
import { LogOut } from 'lucide-react'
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
          <p className="truncate text-sm font-bold">{user.name}</p>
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
          <button
            type="button"
            onClick={onLogout}
            aria-label="Salir"
            title="Salir"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </header>

        <header className="hidden items-center justify-between gap-4 border-b border-slate-200 bg-white px-8 py-5 lg:flex">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          </div>
          {action}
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
          <div className={`mx-auto grid max-w-lg px-1 py-1.5 ${nav.length === 5 ? 'grid-cols-5' : nav.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {nav.map((item) => {
              const Icon = item.icon
              const selected = item.id === active
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-bold ${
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
