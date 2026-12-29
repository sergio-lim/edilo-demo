import { describe, expect, it } from 'vitest'
import { assertTransicion, estadoInicial } from '../server/maquina'

describe('máquina de estados', () => {
  it('calcula el estado inicial en el orden presupuesto, aprobación, confirmación', () => {
    expect(estadoInicial('presupuesto', true)).toBe('pendiente_presupuesto')
    expect(estadoInicial('fijo', true)).toBe('pendiente_aprobacion')
    expect(estadoInicial('fijo', false)).toBe('pendiente_confirmacion')
  })

  it('acepta transiciones válidas y rechaza las demás', () => {
    expect(() => assertTransicion('confirmar', 'pendiente_confirmacion')).not.toThrow()
    expect(() => assertTransicion('confirmar', 'confirmada')).toThrow()
    expect(() => assertTransicion('finalizar', 'cancelada')).toThrow()
  })
})
