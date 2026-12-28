import { statusLabel } from '../lib/format'
import type { OrderStatus } from '../types'

const STYLES: Record<OrderStatus, string> = {
  esperando_aprobacion: 'bg-amber-50 text-amber-900',
  pendiente: 'bg-sky-50 text-sky-900',
  confirmado: 'bg-teal-50 text-teal-900',
  hecho: 'bg-emerald-50 text-emerald-900',
  rechazado: 'bg-rose-50 text-rose-900',
}

const DOTS: Record<OrderStatus, string> = {
  esperando_aprobacion: 'bg-amber-500',
  pendiente: 'bg-sky-500',
  confirmado: 'bg-teal-600',
  hecho: 'bg-emerald-600',
  rechazado: 'bg-rose-600',
}

function compactLabel(status: OrderStatus) {
  switch (status) {
    case 'esperando_aprobacion':
      return 'Espera'
    case 'pendiente':
      return 'Pendiente'
    case 'confirmado':
      return 'Confirmado'
    case 'hecho':
      return 'Hecho'
    case 'rechazado':
      return 'Rechazado'
  }
}

export function StatusPill({ status, compact = false }: { status: OrderStatus; compact?: boolean }) {
  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full font-bold ${compact ? 'px-1.5 py-0.5 text-[10px] leading-tight' : 'px-2.5 py-1 text-sm'} ${STYLES[status]}`}>
      <span className={`shrink-0 rounded-full ${compact ? 'h-1.5 w-1.5' : 'h-2 w-2'} ${DOTS[status]}`} />
      <span className={compact ? 'whitespace-normal' : ''}>{compact ? compactLabel(status) : statusLabel(status)}</span>
    </span>
  )
}
