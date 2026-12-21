'use client'

import { useRef } from 'react'
import { Info, X } from 'lucide-react'
import { useStore } from '@/lib/store'
import { RELEASES, SOURCE } from '@/lib/constants'
import { changePct, formatCount, formatCO2 } from '@/lib/format'
import type { Comparison } from '@/lib/comparison'
import type { Fleet, Release } from '@/lib/types'

function change(current: number, prior: number) {
  return (current / prior - 1).toLocaleString('en-US', {
    style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 2,
  })
}

function YearNotes({ release }: { release: Release }) {
  const prior = RELEASES.find((r) => r.year === release.year - 1)
  const { year, matched, full, count, partial, unmapped, unmappedCo2 } = release
  return (
    <>
      <h2 id="year-notes" className="text-lg font-semibold text-white">{year} reporting scope</h2>
      <p className="font-mono text-xs text-sky-200">THETIS-MRV · v{release.revision} · {release.generated}</p>
      <p>These figures cover the entire year before filters. Of {formatCount(full)} full reports,
        {' '}{formatCount(count)} had positive CO₂ and {formatCount(full - count)} reported zero.
        {partial > 0 && <> We keep {formatCount(partial)} partial reports separate to avoid double counting.</>}
      </p>
      <p>Each dot represents one ship. Groups sit near the registry inferred from each ship’s reported port of registry.
        Larger groups contain more ships. In the annual view, the highest emitters sit near the centre of each group.
        We separate neighbouring groups for readability. Actual ship positions and routes are unavailable.
        The totals include {formatCount(unmapped)} unmapped vessels ({formatCO2(unmappedCo2)} CO₂).</p>
      {prior && matched && (
        <div className="space-y-2 border-y border-white/10 py-3">
          <h3 className="font-medium text-white">CO₂ change since {prior.year}</h3>
          <div className="flex justify-between">All reports <span className="font-mono">{change(release.co2, prior.co2)}</span></div>
          <div className="flex justify-between">{formatCount(matched.count)} returning ships
            <span className="font-mono">{change(matched.current, matched.prior)}</span>
          </div>
          <p>Returning ships have the same IMO number and positive CO₂ in both years.
            {year === 2025 && ' Reporting expanded in 2025 to include additional offshore and general cargo ships.'}
            {' '}Changes in coverage and fleet composition affect the comparison.</p>
        </div>
      )}
      <p>{release.hasEts
        ? 'ETS CO₂ is the quantity reported under Directive 2003/87/EC in tonnes. The workbook gives no price or payment. Company names refer to full reports and responsibility may change during the year.'
        : 'These reports identify verifiers. Company and ETS fields are unavailable for this year.'}</p>
      <a className="inline-block text-sky-200 underline underline-offset-4" href={SOURCE} target="_blank" rel="noopener noreferrer">
        View EMSA publications ↗
      </a>
    </>
  )
}

export function StatsOverlay() {
  const release = useStore((s) => s.data?.release)
  const fleet = useStore((s) => s.fleet)
  const comparison = useStore((s) => s.comparison)
  const selected = useStore((s) => s.selectedVessel !== null)
  const ets = useStore((s) => s.colorMode === 'ets')
  const notes = useRef<HTMLDialogElement>(null)
  if (!release || !fleet) return null
  const mapped = fleet.mapped.length
  const showEts = ets && fleet.ets !== null
  return (
    <>
      <section
        aria-label="Fleet totals"
        className={'intro-panel pointer-events-none fixed left-3 z-50 w-[calc(50vw-0.8rem)] max-w-44 rounded-lg bg-[#03080c]/65 px-2 py-2 text-white backdrop-blur-md md:left-5 md:top-4 md:w-52 md:max-w-none md:px-3 md:py-3 lg:bg-transparent lg:backdrop-blur-none lg:drop-shadow-[0_1px_4px_#000] ' +
          (comparison && fleet.registry !== null && !selected ? 'top-10' : 'top-3')}
        style={{ '--intro-delay': '0.55s', '--intro-y': '-8px' } as React.CSSProperties}
      >
        <button onClick={() => notes.current?.showModal()} aria-label="Reporting scope and sources"
          className="pointer-events-auto flex w-full cursor-pointer items-center justify-between gap-1 pb-1.5 text-left text-[11px] font-medium text-white/85 hover:text-white md:justify-start md:gap-2.5 md:text-[13px]">
          {comparison ? 'CO₂ · ' + comparison.base.release.year + ' → ' + release.year : 'EU shipping · ' + release.year} <Info size={14} className="shrink-0 text-sky-200/85" />
        </button>
        {comparison ? <ChangeTotals fleet={fleet} comparison={comparison} /> : (
          <div aria-live="polite">
            <p className="flex flex-wrap items-baseline gap-x-1.5 text-[10px] text-white/75 md:gap-x-2 md:text-xs">
              <span className="font-mono text-[15px] leading-tight font-medium tracking-tight whitespace-nowrap text-white md:text-[24px]">
                {formatCO2(ets && fleet.ets !== null ? fleet.ets : fleet.co2)}
              </span>
              {showEts ? 'ETS CO₂' : 'CO₂'}
            </p>
            <p className="mt-1 text-[10px] text-white/80 md:mt-2 md:text-xs">
              {formatCount(fleet.count)} {fleet.count === 1 ? 'ship' : 'ships'}
              {fleet.count > mapped && <span className="whitespace-nowrap text-white/65"> · {formatCount(fleet.count - mapped)} off map</span>}
            </p>
            <p className="mt-0.5 text-[10px] text-sky-200/80 md:text-xs">By inferred registry</p>
          </div>
        )}
      </section>
      <dialog ref={notes} aria-labelledby="year-notes"
        className="dark-scroll m-auto max-h-[85dvh] w-[min(90vw,27rem)] space-y-3 overflow-y-auto rounded-2xl border border-white/15 bg-[#081324] p-6 text-sm leading-relaxed text-white/75 shadow-2xl backdrop:bg-black/65">
        <button onClick={() => notes.current?.close()} aria-label="Close reporting notes"
          className="float-right rounded-md p-1 text-white hover:bg-white/10"><X size={16} /></button>
        {!comparison && <div className="space-y-2 border-b border-white/10 pb-3">
          <h3 className="font-medium text-white">Current selection</h3>
          <p>{formatCount(mapped)} mapped · {formatCount(fleet.count - mapped)} off map</p>
          <p>{formatCO2(fleet.co2)} reported CO₂{fleet.ets !== null && ' · ' + formatCO2(fleet.ets) + ' ETS CO₂'}</p>
        </div>}
        {comparison && <div className="space-y-2 border-b border-white/10 pb-3">
          <h3 className="font-medium text-white">Comparing {comparison.base.release.year} and {release.year}</h3>
          <p>All ships includes every positive full report matching the filters in its own year. The second percentage uses only IMO numbers present in both groups. The dots show those ships at their later registry.</p>
          <p>{formatCount(comparison.earlier.count - fleet.count)} ships appear only in the earlier group and {formatCount(comparison.later.count - fleet.count)} only in the later group. Coverage, company, registry and activity can change.</p>
          <p>In a single registry, arc width follows ship count. Spoke length shows absolute change on a cube-root scale capped at 50,000 tonnes. Ships with higher average emissions sit near the middle of each arc.</p>
        </div>}
        <YearNotes release={release} />
      </dialog>
    </>
  )
}

function ChangeTotals({ fleet, comparison }: { fleet: Fleet; comparison: Comparison }) {
  const { earlier, later, priorTotal } = comparison
  return (
    <dl aria-live="polite" className="mt-1 space-y-2 md:mt-2 md:space-y-3">
      <ChangeRow label="All ships" a={earlier.co2} b={later.co2} />
      <ChangeRow label={formatCount(fleet.count) + (fleet.count === 1 ? ' ship' : ' ships') + ' in both years'} a={priorTotal} b={fleet.co2} />
      {fleet.count > fleet.mapped.length && <div className="text-[10px] text-sky-200/80 md:text-xs">
        <dt className="sr-only">Unmapped</dt><dd>{formatCount(fleet.count - fleet.mapped.length)} off map</dd>
      </div>}
    </dl>
  )
}

function ChangeRow({ label, a, b }: { label: string; a: number; b: number }) {
  return (
    <div>
      <dt className="text-[10px] text-white/70 md:text-xs">{label}</dt>
      <dd className={'font-mono text-sm leading-tight tracking-tight md:my-0.5 md:text-[22px] ' +
        (!a || a === b ? 'text-white' : a > b ? 'text-[#76e6ff]' : 'text-[#ffab70]')}>{changePct(b,a)}</dd>
      <dd className="font-mono text-[9px] text-white/65 md:text-[11px]">{formatCO2(a)} → {formatCO2(b)}</dd>
    </div>
  )
}
