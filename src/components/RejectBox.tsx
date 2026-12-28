import { useEffect, useRef, useState } from 'react'

const SUGGESTIONS = [
  'No hay personal ese día',
  'Horario no disponible',
  'El espacio no está disponible',
]

export function RejectBox({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void
  onConfirm: (reason: string) => void
}) {
  const [reason, setReason] = useState('')
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    boxRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [])

  return (
    <div ref={boxRef} className="mt-4 rounded-2xl border border-rose-100 bg-rose-50/70 p-4">
      <p className="text-base font-extrabold">¿Por qué se rechaza?</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => setReason(suggestion)}
            className={`rounded-full px-3 py-2 text-sm font-bold ${
              reason === suggestion ? 'bg-ink text-white' : 'border border-slate-200 bg-white text-ink'
            }`}
          >
            {suggestion}
          </button>
        ))}
      </div>
      <label className="mt-3 block">
        <span className="sr-only">Motivo</span>
        <input
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Ej: No hay personal ese día"
          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-base outline-none focus:border-[#1E4D8C] focus:ring-4 focus:ring-[#1E4D8C]/15"
        />
      </label>
      <button
        type="button"
        disabled={!reason.trim()}
        onClick={() => onConfirm(reason.trim())}
        className="mt-3 w-full rounded-xl bg-ink py-3 text-base font-bold text-white disabled:opacity-40"
      >
        Confirmar rechazo
      </button>
      <button type="button" onClick={onCancel} className="mt-2 w-full py-2 text-base font-bold text-muted">
        Cancelar
      </button>
    </div>
  )
}
