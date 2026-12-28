export const TIME_SLOTS = ['10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '21:00', '22:00']

export function montevideoToday(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' })
}

export function montevideoMonth(): string {
  return montevideoToday().slice(0, 7)
}

export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day + days))
  return date.toISOString().slice(0, 10)
}
