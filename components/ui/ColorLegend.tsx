'use client'

import { ChangeKey } from './ChangeKey'
import { useStore } from '@/lib/store'
import { CO2_COLORS, SHIP_TYPE_COLORS } from '@/lib/color'
import { SHORT_TYPE_LABELS } from '@/lib/constants'
import type { ColorMode } from '@/lib/types'
import type { Ranking } from '@/lib/fleet'
import { formatCO2, formatCount } from '@/lib/format'

const MODES: { mode: ColorMode; label: string }[] = [
  { mode: 'co2', label: 'CO\u2082' },
  { mode: 'ets', label: 'ETS CO₂' },
  { mode: 'shipType', label: 'Type' },
]

function toRgb(r: number, g: number, b: number): string {
  return `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`
}

const GRADIENT = `linear-gradient(to right, ${CO2_COLORS.map(
  (c) => `${toRgb(c.r, c.g, c.b)} ${(c.t * 100).toFixed(0)}%`,
).join(', ')})`

export function ColorLegend({ ranking }: { ranking: Ranking | null }) {
  const etsDisabled = useStore((s) => !s.data?.release.hasEts)
  const colorMode = useStore((s) => s.colorMode)
  const setColorMode = useStore((s) => s.setColorMode)
  const spotlight = useStore((s) => s.spotlight)
  const setSpotlight = useStore((s) => s.setSpotlight)
  const comparison = useStore((s) => s.comparison)
  if (comparison) return <ChangeKey comparison={comparison} />
  const measure = colorMode === 'ets' ? 'ETS CO₂' : 'CO₂'

  return (
    <div
      className="intro-panel pointer-events-none fixed right-3 top-3 z-50 md:bottom-24 md:right-6 md:top-auto"
      style={{ '--intro-delay': '0.55s', '--intro-y': '-8px' } as React.CSSProperties}
    >
      <div className="pointer-events-auto rounded-lg bg-[#03080c]/65 px-1.5 py-2 md:px-3 md:py-3 backdrop-blur-md">
        {/* Mode toggle */}
        <div className="flex items-center gap-0.5 rounded-lg bg-white/[0.04] p-0.5">
          {MODES.map(({ mode, label }) => {
            const isActive = colorMode === mode
            const isDisabled = mode === 'ets' && etsDisabled

            return (
              <button
                key={mode}
                onClick={() => !isDisabled && setColorMode(mode)}
                aria-pressed={isActive}
                disabled={isDisabled}
                className={`rounded-md px-1 py-1.5 text-[10px] md:px-3 md:text-xs font-medium transition-all duration-200 ${
                  isActive
                    ? 'bg-white/15 text-white'
                    : isDisabled
                      ? 'cursor-not-allowed text-white/15'
                      : 'text-white/65 hover:text-white'
                }`}
                title={isDisabled ? 'ETS data available from 2024' : undefined}
              >
                {label}
              </button>
            )
          })}
        </div>

        {/* Legend */}
        <div className="mt-3">
          {colorMode === 'shipType' ? (
            <ShipTypeLegend />
          ) : (
            <GradientLegend mode={colorMode} />
          )}
        </div>
        {ranking && ranking.order.length > 1 && ranking.share !== null && (
          <button type="button" aria-pressed={spotlight} onClick={() => setSpotlight(!spotlight)}
            title={'Highlight the ' + formatCount(ranking.count) + ' highest emitters by ' + measure +
              ' · ' + formatCount(ranking.count - ranking.mapped) + ' off map'}
            className="group mt-2.5 block w-full border-t border-white/10 pt-2 text-[10px] text-white/75 hover:text-white md:text-[11px]">
            <span className="flex items-center justify-between gap-1">
              <span className="flex items-center gap-1.5">
                <span className={'size-2 rounded-full border ' + (spotlight ? 'border-[#ffb15e] bg-[#ffb15e]' : 'border-white/60 group-hover:border-white')} />
                {ranking.order.length % 10 === 0 || ranking.order.length >= 100
                  ? 'Top 10%' : 'Top ' + ranking.count}
              </span>
              <span className="font-mono text-[#ffcd91]">{(ranking.share * 100).toFixed(1)}% <span className="font-sans text-white/70">of {measure}</span></span>
            </span>
            <span className="mt-1.5 block h-1 overflow-hidden rounded-sm bg-white/10">
              <span className="block h-full bg-[#ffb15e] motion-safe:transition-[width] motion-safe:duration-500"
                style={{ width: ranking.share * 100 + '%' }} />
            </span>
            {spotlight && <span className="mt-1.5 block font-mono text-[10px] text-white/80">
              {formatCount(ranking.count)} {ranking.count === 1 ? 'ship' : 'ships'} · {formatCO2(ranking.total)}
              {ranking.count > ranking.mapped && <span className="block text-white/60">
                {formatCount(ranking.count - ranking.mapped)} off map
              </span>}
            </span>}
          </button>
        )}
      </div>
    </div>
  )
}

function GradientLegend({ mode }: { mode: 'co2' | 'ets' }) {
  const minLabel = '0 t'
  const maxLabel = '125K+ t'

  return (
    <div>
      <div
        className="h-1 w-full rounded-sm"
        style={{ background: GRADIENT }}
      />
      <div className="relative mt-1 flex justify-between font-mono text-[10px] text-white/70">
        <span>{minLabel}</span>
        <span className="absolute left-[45%] -translate-x-1/2">5.9K</span>
        <span>{maxLabel}</span>
      </div>
      <span className="sr-only">{mode === 'ets' ? 'Reported ETS CO₂' : 'Reported CO₂'} in tonnes</span>
    </div>
  )
}

function ShipTypeLegend() {
  return (
    <div className="grid grid-cols-2 gap-x-2 gap-y-1 max-md:grid-cols-1 max-md:max-h-24 max-md:overflow-y-auto md:gap-x-4">
      {SHORT_TYPE_LABELS.map((label, i) => {
        const [r, g, b] = SHIP_TYPE_COLORS[i]
        return (
          <div key={i} className="flex items-center gap-1.5">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: toRgb(r, g, b) }}
            />
            <span className="text-[10px] leading-tight text-white/70">
              {label}
            </span>
          </div>
        )
      })}
    </div>
  )
}
