import type { InputHTMLAttributes, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export function Field({
  label,
  value,
  onChange,
  type = 'text',
  icon: Icon,
  placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
  icon?: LucideIcon
  placeholder?: string
}) {
  return (
    <label className="block">
      <span className="text-sm font-bold text-ink">{label}</span>
      <span
        className="mt-1.5 rounded-xl border border-slate-200 bg-white px-3.5 transition focus-within:border-[#1E4D8C] focus-within:ring-4 focus-within:ring-[#1E4D8C]/15"
        style={{ display: 'flex', alignItems: 'center', gap: 12 }}
      >
        {Icon && <Icon className="h-5 w-5 shrink-0 text-navy" strokeWidth={1.75} style={{ flex: '0 0 auto' }} />}
        <input
          type={type}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          className="min-w-0 flex-1 bg-transparent py-3.5 text-lg text-ink outline-none"
          style={{ width: '100%', minWidth: 0 }}
        />
      </span>
    </label>
  )
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-lg text-ink outline-none transition focus:border-[#1E4D8C] focus:ring-4 focus:ring-[#1E4D8C]/15 ${props.className ?? ''}`}
    />
  )
}

export function PrimaryButton({
  children,
  onClick,
  type = 'button',
  disabled,
}: {
  children: ReactNode
  onClick?: () => void
  type?: 'button' | 'submit'
  disabled?: boolean
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 py-3 text-lg font-bold text-white transition hover:bg-navy disabled:opacity-40"
    >
      {children}
    </button>
  )
}

export function SecondaryButton({
  children,
  onClick,
  type = 'button',
}: {
  children: ReactNode
  onClick?: () => void
  type?: 'button' | 'submit'
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-lg font-bold text-ink transition hover:border-[#1E4D8C] hover:bg-wash"
    >
      {children}
    </button>
  )
}

export function DangerButton({
  children,
  onClick,
}: {
  children: ReactNode
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-rose-200 bg-white px-4 py-3 text-lg font-bold text-rose-700 transition hover:bg-rose-50"
    >
      {children}
    </button>
  )
}

export function ErrorText({ message }: { message: string }) {
  if (!message) return null
  return <p className="text-base font-bold text-rose-700">{message}</p>
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card-surface rounded-2xl ${className}`}>{children}</div>
}

export function EmptyState({ text }: { text: string }) {
  return <p className="card-surface rounded-2xl px-5 py-6 text-base text-muted">{text}</p>
}

export function KpiCard({
  label,
  value,
  icon: Icon,
}: {
  label: string
  value: string
  icon: LucideIcon
}) {
  return (
    <article className="card-surface rounded-2xl p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-muted">{label}</p>
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B1F3A]/8 text-ink">
          <Icon className="h-4 w-4" strokeWidth={1.75} />
        </span>
      </div>
      <p className="mt-3 text-3xl font-extrabold tracking-tight tabular-nums">{value}</p>
    </article>
  )
}

export function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}
