const LABELS: Record<string, string> = {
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

const STYLES: Record<string, string> = {
  pendiente_presupuesto: 'bg-violet-50 text-violet-900',
  pendiente_aprobacion: 'bg-orange-50 text-orange-900',
  pendiente_confirmacion: 'bg-amber-50 text-amber-900',
  cambio_propuesto: 'bg-sky-50 text-sky-900',
  confirmada: 'bg-[#0B1F3A] text-white',
  en_ejecucion: 'bg-blue-50 text-blue-900',
  finalizada: 'bg-emerald-50 text-emerald-900',
  rechazada: 'bg-rose-50 text-rose-900',
  cancelada: 'bg-slate-100 text-slate-700',
  vencida: 'bg-slate-200 text-slate-800',
  no_realizada: 'bg-amber-100 text-yellow-950',
}

export function StatusPill({ status }: { status: string }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-sm font-bold ${STYLES[status] ?? 'bg-slate-100 text-slate-700'}`}>
      {LABELS[status] ?? status}
    </span>
  )
}
