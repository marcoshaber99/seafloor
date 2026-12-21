'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'
import { ShipHistory } from './ShipHistory'
import type { Ranking } from '@/lib/fleet'
import { X } from 'lucide-react'
import { useStore } from '@/lib/store'
import { BINARY_FIELDS as F, FIELDS_PER_VESSEL } from '@/lib/constants'
import { changePct, formatCO2, formatCount, signedCO2 } from '@/lib/format'

function Measure({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-white/65">{label}</dt>
      <dd className="font-mono">{Number.isFinite(value) ? formatCO2(value) : '—'}</dd>
    </div>
  )
}

function placeCard(node: HTMLElement, x: number, y: number) {
  const left = x + 20 + node.offsetWidth < window.innerWidth ? x + 20 : x - node.offsetWidth - 20
  const top = Math.min(y + 16, window.innerHeight - node.offsetHeight - 12)
  node.style.transform = 'translate(' + Math.max(12, left) + 'px,' + Math.max(12, top) + 'px)'
}

export function VesselCard({ ranking }: { ranking: Ranking | null }) {
  const mode = useStore((s) => s.colorMode)
  const pointer = useRef({ x: 0, y: 0 })
  const hovered = useStore((s) => s.hoveredIndex)
  const selected = useStore((s) => s.selectedVessel)
  const data = useStore((s) => s.data)
  const comparison = useStore((s) => s.comparison)
  const card = useRef<HTMLElement>(null)
  const pinned = selected !== null
  const i = selected ?? hovered
  const ship = data?.vessels[i]

  useEffect(() => {
    if (pinned) return
    const move = (event: PointerEvent) => {
      pointer.current.x = event.clientX
      pointer.current.y = event.clientY
      if (card.current) placeCard(card.current, event.clientX, event.clientY)
    }
    window.addEventListener('pointermove', move, true)
    return () => window.removeEventListener('pointermove', move, true)
  }, [pinned])

  useLayoutEffect(() => {
    if (!pinned && card.current) placeCard(card.current, pointer.current.x, pointer.current.y)
  }, [pinned, hovered])

  if (!ship || !data) return null
  const offset = i * FIELDS_PER_VESSEL
  const value = (key: keyof typeof F) => data.buffer[offset + F[key]]
  const estimatedNm = value('kg_per_nm') > 0 ? 1000 * value('co2') / value('kg_per_nm') : null
  const { year, revision, hasEts } = data.release

  const metric = mode === 'ets' && !comparison ? 'ets' : 'co2'
  const prior = comparison?.base.vessels[comparison.priorIndex[i]]
  const start = comparison?.base.release.year
  const delta = comparison?.delta[i] ?? 0
  const change = comparison && prior && (
    <div className={'flex items-baseline justify-between gap-1 font-mono ' +
      (delta > 0 ? 'text-[#ffab70]' : delta < 0 ? 'text-[#76e6ff]' : 'text-white')}>
      <span>{signedCO2(delta)} CO₂</span><span>{changePct(value('co2'), comparison.before[i])}</span>
    </div>
  )
  const rank = ranking && ranking.ranks[i] > 0 && (
    <span className="font-mono text-[10px] text-sky-200">
      #{formatCount(ranking.ranks[i])} of {formatCount(ranking.order.length)}
    </span>
  )

  if (!pinned) return (
    <aside ref={card} aria-label="Vessel summary"
      className="pointer-events-none fixed left-0 top-0 z-[65] hidden w-56 rounded-lg border border-white/10 bg-[#040c12]/95 px-3 py-2.5 text-xs text-white shadow-xl md:block">
      <div className="truncate font-medium">{ship.name}</div>
      <div className="mt-0.5 truncate text-[11px] text-white/65">{ship.type} · {ship.country}</div>
      {comparison && prior ? <div className="mt-2">
        {change}
        <div className="mt-1 flex justify-between font-mono text-[10px] text-white/75">
          <span>{start} · {formatCO2(comparison.before[i])}</span>
          <span>{year} · {formatCO2(value('co2'))}</span>
        </div>
      </div> : <div className="mt-2 flex items-baseline justify-between gap-1">
        <span className="font-mono text-[11px]">{formatCO2(value(metric))} {metric === 'ets' ? 'ETS' : 'CO₂'}</span>
        {rank}
      </div>}
    </aside>
  )

  return (
    <aside key={ship.imo} aria-label="Vessel report"
      className="dark-scroll fixed right-3 bottom-32 z-[60] max-h-[calc(100dvh-18rem)] w-[min(320px,calc(100vw-1.5rem))] overflow-y-auto rounded-xl border border-white/10 bg-[#050e14]/95 px-4 py-3 text-xs text-white shadow-2xl backdrop-blur-md md:right-6 md:bottom-auto md:top-20 md:max-h-[calc(100dvh-12rem)]">
      <div className="flex items-start gap-2">
        <h2 className="min-w-0 flex-1 text-[15px] font-semibold leading-snug wrap-break-word">{ship.name}</h2>
        <span className="mt-0.5 font-mono text-[11px] text-white/60">IMO {ship.imo}</span>
        <button aria-label="Close vessel report" className="p-0.5 text-white/75 hover:text-white"
            onClick={() => useStore.getState().setSelectedVessel(null)}><X size={14} /></button>
      </div>
      <p className="mt-1 text-white/65">{ship.type} · {ship.country}</p>
      {ship.company && <p className="mt-1 text-sky-200/90">{ship.company}</p>}
      {prior && (prior.name !== ship.name || prior.country !== ship.country) &&
        <p className="mt-1 text-white/65">{start} · {prior.name} · {prior.country}</p>}
      {prior?.company && prior.companyId !== ship.companyId &&
        <p className="mt-1 text-white/65">{start} · {prior.company}</p>}
      {change && <div className="mt-3 border-t border-white/10 pt-2">{change}</div>}
      <dl className="mt-3 space-y-1 border-t border-white/10 pt-2">
        {comparison && prior && <Measure label={start + ' total CO₂'} value={comparison.before[i]} />}
        <Measure label={year + ' total CO₂'} value={value('co2')} />
        {hasEts && <Measure label="Reported ETS CO₂" value={value('ets')} />}
      </dl>
      <div className="mt-1 flex items-baseline justify-between text-white/65">
        <span>{metric === 'ets' ? 'ETS CO₂' : 'CO₂'} rank in this fleet</span>{rank}
      </div>
      <ShipHistory imo={ship.imo} year={year} />
      {ship.issues.includes('ets_above_co2') &&
        <p className="mt-2 text-amber-200">The source reports ETS CO₂ above total CO₂.</p>}
      <div className="mt-3 space-y-1 border-t border-white/10 pt-2 text-white/70">
        <p>Port of registry · {ship.registry || 'Unavailable'}</p>
        <p>{Number.isNaN(value('lat')) ? 'Registry unmapped' : 'Inferred registry · ' + ship.country}</p>
        {ship.company && <p>Reporting company ID · {ship.companyId ?? 'Unavailable'}</p>}
        {ship.verifier && <p>Verifier · {ship.verifier}</p>}
      </div>
      <details className="mt-3 border-t border-white/10 pt-2">
        <summary className="cursor-pointer text-sky-200">Operations and emissions</summary>
        <dl className="mt-3 space-y-1.5">
          <Measure label="Fuel consumed" value={value('fuel')} />
          <div className="flex justify-between">
            <dt className="text-white/65">Time at sea</dt>
            <dd className="font-mono">{ship.issues.includes('excess_hours') ? 'Exceeds year' :
              Number.isFinite(value('hours')) ? formatCount(value('hours')) + ' h' : '—'}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-white/65">Estimated distance</dt>
            <dd className="font-mono">{estimatedNm ? formatCount(estimatedNm) + ' nmi' : '—'}</dd>
          </div>
          {hasEts && (
            <>
              <Measure label="Methane (CH₄)" value={value('ch4')} />
              <Measure label="Nitrous oxide (N₂O)" value={value('n2o')} />
              <Measure label="Total CO₂ equivalent" value={value('co2e')} />
            </>
          )}
        </dl>
        <h3 className="mt-3 mb-2 font-semibold">CO₂ by voyage and port</h3>
        <dl className="space-y-1">
          <Measure label="Between covered ports" value={value('between')} />
          <Measure label="Departing" value={value('departing')} />
          <Measure label="Arriving" value={value('arriving')} />
          <Measure label="At berth" value={value('at_berth')} />
          {hasEts && <Measure label="Within ports" value={value('within_ports')} />}
        </dl>
        <p className="mt-2 text-[11px] leading-relaxed text-white/60">
          Distance uses the reported CO₂ per nautical mile. Port figures can overlap.
        </p>
        {ship.technical && <p className="mt-2 text-white/70">Technical efficiency · {ship.technical}</p>}
      </details>
      <p className="mt-3 font-mono text-[10px] text-white/55">THETIS-MRV · {year} v{revision} · Full report row {ship.row}</p>
      {comparison && prior && <p className="font-mono text-[10px] text-white/55">THETIS-MRV · {start} v{comparison.base.release.revision} · Full report row {prior.row}</p>}
    </aside>
  )
}
