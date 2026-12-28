import type { OrderStatus, ServiceId } from '../types'

export function formatUYU(amount: number): string {
  return `$ ${amount.toLocaleString('es-UY')}`
}

export function serviceName(service: ServiceId): string {
  return service === 'barbacoa' ? 'Limpieza de barbacoa' : 'Limpieza de salón'
}

export function statusLabel(status: OrderStatus): string {
  switch (status) {
    case 'esperando_aprobacion':
      return 'Esperando aprobación'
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

export function formatDateShort(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Intl.DateTimeFormat('es-UY', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(year, month - 1, day))
}

export function formatDateLong(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const label = new Intl.DateTimeFormat('es-UY', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(year, month - 1, day))
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function weekdayShort(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Intl.DateTimeFormat('es-UY', { weekday: 'short' }).format(
    new Date(year, month - 1, day),
  )
}

export function dayNumber(isoDate: string): string {
  return String(Number(isoDate.slice(8, 10)))
}

export function monthShort(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Intl.DateTimeFormat('es-UY', { month: 'short' }).format(new Date(year, month - 1, day))
}

export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  date.setDate(date.getDate() + days)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function upcomingDates(fromIso: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => addDays(fromIso, index))
}

export function startOfWeek(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const weekday = date.getDay()
  const diff = weekday === 0 ? -6 : 1 - weekday
  date.setDate(date.getDate() + diff)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function weekDates(isoDate: string): string[] {
  const start = startOfWeek(isoDate)
  return Array.from({ length: 7 }, (_, index) => addDays(start, index))
}

export function buildingPrice(
  building: { priceBarbacoa: number; priceSalon: number },
  service: ServiceId,
): number {
  return service === 'barbacoa' ? building.priceBarbacoa : building.priceSalon
}
