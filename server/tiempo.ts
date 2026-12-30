export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day + days))
  return date.toISOString().slice(0, 10)
}

export function weekdayOf(isoDate: string): number {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

export function todayInZone(timeZone: string, now = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone })
}

export function periodOf(date: Date, timeZone: string): string {
  return todayInZone(timeZone, date).slice(0, 7)
}

export function zonedLocalToUtc(isoDate: string, hhmm: string, timeZone: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number)
  const [hour, minute] = hhmm.split(':').map(Number)
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0)
  let instant = wallAsUtc - offsetMs(new Date(wallAsUtc), timeZone)
  instant = wallAsUtc - offsetMs(new Date(instant), timeZone)
  return new Date(instant)
}

export function formatoPedido(value: Date | string, timeZone: string): string {
  const date = value instanceof Date ? value : new Date(value)
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('es-UY', {
      timeZone,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value.replace('.', '')]),
  )
  return `${parts.weekday} ${parts.day} ${parts.month}, ${parts.hour}:${parts.minute}`
}

export function formatInZone(date: Date, timeZone: string): { fecha: string; hora: string } {
  const fecha = date.toLocaleDateString('en-CA', { timeZone })
  const hora = date.toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  return { fecha, hora }
}

export function minutesOf(hhmm: string): number {
  const [hour, minute] = hhmm.slice(0, 5).split(':').map(Number)
  return hour * 60 + minute
}

export function hhmmOf(total: number): string {
  const hour = Math.floor(total / 60)
  const minute = total % 60
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

function offsetMs(date: Date, timeZone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  )
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  )
  return asUtc - date.getTime()
}
