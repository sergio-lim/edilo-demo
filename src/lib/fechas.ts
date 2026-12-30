export function formatoPedido(value: unknown, zona = 'America/Montevideo'): string {
  if (!value) return ''
  const date = new Date(String(value))
  if (Number.isNaN(date.getTime())) return String(value)
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('es-UY', {
      timeZone: zona,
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

export function horaEnZona(value: unknown, zona = 'America/Montevideo'): string {
  const date = new Date(String(value))
  return new Intl.DateTimeFormat('es-UY', {
    timeZone: zona,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date)
}

export function fechaEnZona(value: unknown, zona = 'America/Montevideo'): string {
  return new Date(String(value)).toLocaleDateString('en-CA', { timeZone: zona })
}
