import { describe, expect, it } from 'vitest'
import { hhmmOf, minutesOf, weekdayOf, zonedLocalToUtc } from '../server/tiempo'

describe('cálculo de turnos', () => {
  it('arma inicios cada intervalo mientras el turno entra en la franja', () => {
    const duracion = 120
    const intervalo = 120
    const desde = minutesOf('08:00')
    const hasta = minutesOf('22:00')
    const horas: string[] = []
    for (let start = desde; start + duracion <= hasta; start += intervalo) horas.push(hhmmOf(start))
    expect(horas).toEqual(['08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00'])
  })

  it('convierte un horario de Montevideo a UTC', () => {
    const inicio = zonedLocalToUtc('2027-01-10', '12:00', 'America/Montevideo')
    expect(inicio.toISOString()).toBe('2027-01-10T15:00:00.000Z')
    expect(weekdayOf('2027-01-10')).toBe(0)
  })
})
