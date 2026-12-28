import { Calendar, Flame, Sparkles, UserRound } from 'lucide-react'
import { formatDateShort, formatUYU, serviceName } from '../lib/format'
import type { ServiceId } from '../types'

export function ChargeCard({
  order,
  buildingName,
}: {
  order: {
    apartment: string
    neighborName: string
    service: ServiceId
    date: string
    price: number
  }
  buildingName?: string
}) {
  const ServiceIcon = order.service === 'barbacoa' ? Flame : Sparkles
  return (
    <article className="card-surface flex h-full flex-col rounded-2xl p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {buildingName && <p className="truncate text-base font-extrabold">{buildingName}</p>}
          <p className="mt-1 inline-flex rounded-full bg-[#0B1F3A]/8 px-2.5 py-0.5 text-sm font-bold text-ink">Apto {order.apartment}</p>
        </div>
        <p className="shrink-0 text-2xl font-extrabold tabular-nums">{formatUYU(order.price)}</p>
      </div>
      <div className="mt-4 space-y-2 text-sm text-muted">
        <p className="flex items-center gap-2">
          <UserRound className="h-4 w-4 shrink-0 text-navy" strokeWidth={1.75} />
          <span className="truncate text-ink">{order.neighborName}</span>
        </p>
        <p className="flex items-center gap-2">
          <ServiceIcon className="h-4 w-4 shrink-0 text-navy" strokeWidth={1.75} />
          <span className="text-ink">{serviceName(order.service)}</span>
        </p>
        <p className="flex items-center gap-2">
          <Calendar className="h-4 w-4 shrink-0 text-navy" strokeWidth={1.75} />
          <span className="tabular-nums text-ink">{formatDateShort(order.date)}</span>
        </p>
      </div>
    </article>
  )
}
