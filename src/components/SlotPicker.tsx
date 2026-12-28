import { Lock } from 'lucide-react'
import { TIME_SLOTS } from '../types'
import { dayNumber, monthShort, upcomingDates, weekdayShort } from '../lib/format'

export function SlotPicker({
  today,
  date,
  time,
  onDate,
  onTime,
  isTaken,
}: {
  today: string
  date: string
  time: string
  onDate: (value: string) => void
  onTime: (value: string) => void
  isTaken: (slot: string) => boolean
}) {
  const dates = upcomingDates(today, 14)

  return (
    <div className="space-y-5">
      <div>
        <p className="text-lg font-extrabold">¿Qué día termina el evento?</p>
        <p className="mt-1 text-sm text-muted">Deslizá para ver más días</p>
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {dates.map((item) => {
            const selected = date === item
            return (
              <button
                key={item}
                type="button"
                onClick={() => onDate(item)}
                className={`flex h-[4.75rem] w-16 shrink-0 flex-col items-center justify-center rounded-2xl border text-sm font-bold ${
                  selected ? 'border-ink bg-ink text-white' : 'border-slate-200 bg-white text-ink'
                }`}
              >
                <span className="capitalize opacity-80">{weekdayShort(item)}</span>
                <span className="text-2xl leading-none tabular-nums">{dayNumber(item)}</span>
                <span className="mt-0.5 text-xs capitalize opacity-80">{monthShort(item)}</span>
              </button>
            )
          })}
        </div>
      </div>
      <div>
        <p className="text-lg font-extrabold">¿A qué hora termina?</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TIME_SLOTS.map((slot) => {
            const taken = isTaken(slot)
            const selected = time === slot
            return (
              <button
                key={slot}
                type="button"
                disabled={taken}
                aria-label={taken ? `${slot} · Ocupado` : slot}
                onClick={() => onTime(slot)}
                className={`flex min-h-14 flex-col items-center justify-center rounded-2xl border px-2 py-2 text-base font-extrabold tabular-nums ${
                  taken
                    ? 'border-slate-200 bg-slate-100 text-slate-400'
                    : selected
                      ? 'border-ink bg-ink text-white'
                      : 'border-slate-200 bg-white text-ink hover:border-[#1E4D8C]'
                }`}
              >
                <span className={taken ? 'line-through' : ''}>{slot}</span>
                {taken && (
                  <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold">
                    <Lock className="h-3 w-3" strokeWidth={2} />
                    Ocupado
                  </span>
                )}
                {!taken && <span className="text-xs font-semibold opacity-70">{selected ? 'Elegido' : 'Disponible'}</span>}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
