const NOMBRES: Record<string, string> = {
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
  particular: 'Pago particular',
  apartamento: 'Cargo al apartamento',
  administracion: 'Cargo a la administración',
  gastos_comunes: 'Gastos comunes',
  pendiente: 'Pendiente',
  aprobado: 'Aprobado',
  exportado: 'Exportado',
  pagado: 'Pagado',
  anulado: 'Anulado',
}

export function nombreEstado(value: unknown): string {
  const key = String(value ?? '')
  return NOMBRES[key] ?? key
}
