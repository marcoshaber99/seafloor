'use client'

import { useEffect, useState } from 'react'
import { YEARS } from '@/lib/constants'
import { co2Ramp } from '@/lib/color'
import { formatCO2 } from '@/lib/format'
import { loadHistory, type HistoryRow } from '@/lib/data-loader'
import { useStore } from '@/lib/store'

export function ShipHistory({ imo, year }: { imo: string; year: number }) {
  const [history, setHistory] = useState<HistoryRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [preview, setPreview] = useState<number | null>(null)
  const start = useStore((s) => s.comparison?.base.release.year)

  useEffect(() => {
    let current = true
    loadHistory(imo).then(
      (rows) => { if (current) setHistory(rows) },
      () => { if (current) setFailed(true) },
    )
    return () => { current = false }
  }, [imo, attempt])

  if (failed) return (
    <button className="mt-3 py-1 text-sky-200" onClick={() => {
      setFailed(false)
      setAttempt(attempt + 1)
    }}>Couldn’t load history · Retry</button>
  )
  if (!history) return <div role="status" className="mt-3 h-24 text-white/60">Loading CO₂ history…</div>

  const peak = Math.max(...history.map((row) => row[1]))
  const focus = preview ?? year
  const reading = history.find((row) => row[0] === focus)
  const current = history.find((row) => row[0] === year)
  const previous = history.find((row) => row[0] === (start ?? year - 1))
  const change = current && previous && previous[1] > 0
    ? (current[1] / previous[1] - 1).toLocaleString('en-US', {
        style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 1,
      }) : null

  return (
    <section aria-label="Annual reported CO₂ by IMO" className="mt-3 border-t border-white/10 pt-2">
      <div className="flex items-center justify-between gap-1 text-[11px]">
        <h3 className="text-white/75">Reported CO₂</h3>
        <span className="font-mono text-sky-100">{focus} · {reading ? formatCO2(reading[1]) : 'No report'}</span>
      </div>
      <div className="mt-2 grid grid-cols-8 gap-0.5" onPointerLeave={() => setPreview(null)}>
        {YEARS.map((y) => {
          const row = history.find((r) => r[0] === y)
          const value = row?.[1]
          const active = y === focus || y === start
          const text = value === undefined ? 'No full report' : formatCO2(value)
          const action = value ? ' · Open annual report' : ''
          const rgb = co2Ramp(value ?? 0).map((v) => Math.round(v * 255)).join(' ')
          return (
            <button type="button" key={y} aria-current={y === year ? 'date' : undefined}
              aria-label={y + ' · ' + text + action}
              aria-disabled={!value} title={y + ' · ' + text + (row ? ' · ' + row[3] + ' · ' + row[4] : '') + action}
              onPointerEnter={() => setPreview(y)}
              onFocus={() => setPreview(y)} onBlur={() => setPreview(null)}
              onClick={() => { if (value) void useStore.getState().setYear(y, imo, null) }}
              className={'flex flex-col items-center rounded-sm py-1 font-mono text-[10px] ' +
                (value ? 'cursor-pointer ' : 'cursor-default ') + (active ? 'bg-white/10 text-white' : 'text-white/60')}>
              <span className="flex h-12 w-full items-end justify-center border-b border-white/15">
                {value ? (
                  <span className="w-[54%] rounded-t-[2px]" style={{
                    height: Math.max(2, 100 * value / peak) + '%', background: 'rgb(' + rgb + ')',
                    opacity: active ? 1 : .68,
                  }} />
                ) : <span className="pb-0.5">{value === 0 ? '0' : '–'}</span>}
              </span>
              <span className={'mt-1 ' + (y === year || y === start ? 'font-bold text-sky-200' : '')}>{String(y).slice(2)}</span>
            </button>
          )
        })}
      </div>
      <div className="mt-1 flex justify-between gap-1 text-[10px] text-white/60">
        <span>{start ? 'Select a bar for its annual report' : change ? change + ' vs ' + (year - 1) : 'Same IMO across years'}</span>
        {history.length < YEARS.length && <span>– No full report</span>}
      </div>
    </section>
  )
}
