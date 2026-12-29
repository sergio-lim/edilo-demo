export const ESTADOS = [
  'pendiente_presupuesto',
  'pendiente_aprobacion',
  'pendiente_confirmacion',
  'cambio_propuesto',
  'confirmada',
  'en_ejecucion',
  'finalizada',
  'rechazada',
  'cancelada',
  'vencida',
  'no_realizada',
] as const

export type Estado = (typeof ESTADOS)[number]

export const FINALES: Estado[] = ['finalizada', 'rechazada', 'cancelada', 'vencida', 'no_realizada']

export function estadoInicial(tipoPrecio: string, requiereAprobacion: boolean): Estado {
  if (tipoPrecio === 'presupuesto') return 'pendiente_presupuesto'
  if (requiereAprobacion) return 'pendiente_aprobacion'
  return 'pendiente_confirmacion'
}

export function etiquetaEstado(estado: string): string {
  const labels: Record<string, string> = {
    pendiente_presupuesto: 'Pendiente de presupuesto',
    pendiente_aprobacion: 'Pendiente de aprobación',
    pendiente_confirmacion: 'Pendiente de confirmación',
    cambio_propuesto: 'Cambio propuesto',
    confirmada: 'Confirmada',
    en_ejecucion: 'En ejecución',
    finalizada: 'Finalizada',
    rechazada: 'Rechazada',
    cancelada: 'Cancelada',
    vencida: 'Vencida',
    no_realizada: 'No realizada',
  }
  return labels[estado] ?? estado
}

const TRANSICIONES: Record<string, { desde: Estado[]; hacia: Estado | 'dinamico' }> = {
  cargar_presupuesto: { desde: ['pendiente_presupuesto'], hacia: 'pendiente_presupuesto' },
  aceptar_presupuesto: { desde: ['pendiente_presupuesto'], hacia: 'dinamico' },
  rechazar_presupuesto: { desde: ['pendiente_presupuesto'], hacia: 'rechazada' },
  aprobar: { desde: ['pendiente_aprobacion'], hacia: 'pendiente_confirmacion' },
  rechazar_aprobacion: { desde: ['pendiente_aprobacion'], hacia: 'rechazada' },
  confirmar: { desde: ['pendiente_confirmacion'], hacia: 'confirmada' },
  rechazar: { desde: ['pendiente_confirmacion', 'pendiente_presupuesto'], hacia: 'rechazada' },
  proponer: { desde: ['pendiente_confirmacion', 'confirmada'], hacia: 'cambio_propuesto' },
  aceptar_propuesta: { desde: ['cambio_propuesto'], hacia: 'confirmada' },
  rechazar_propuesta: { desde: ['cambio_propuesto'], hacia: 'dinamico' },
  cancelar: {
    desde: ['pendiente_presupuesto', 'pendiente_aprobacion', 'pendiente_confirmacion', 'cambio_propuesto', 'confirmada'],
    hacia: 'cancelada',
  },
  iniciar: { desde: ['confirmada'], hacia: 'en_ejecucion' },
  finalizar: { desde: ['confirmada', 'en_ejecucion'], hacia: 'finalizada' },
  no_realizada: { desde: ['confirmada', 'en_ejecucion'], hacia: 'no_realizada' },
}

export function assertTransicion(accion: string, desde: string): void {
  const regla = TRANSICIONES[accion]
  if (!regla || !regla.desde.includes(desde as Estado)) {
    throw new Error('Esa acción no corresponde al estado actual de la solicitud')
  }
}
