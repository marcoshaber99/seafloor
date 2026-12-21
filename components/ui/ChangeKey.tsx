'use client'

import { ChevronDown } from 'lucide-react'
import { YEARS } from '@/lib/constants'
import { useStore } from '@/lib/store'
import { formatCount, signedCO2 } from '@/lib/format'
import type { Comparison } from '@/lib/comparison'

export function ChangeKey({ comparison }: { comparison: Comparison }) {
  const year = useStore((s) => s.year)
  const company = useStore((s) => s.selectedCompany)
  const fleet = useStore((s) => s.fleet)
  const { lower, higher, decrease, increase, from } = comparison
  const same = (fleet?.count ?? 0) - lower - higher
  const ranked = fleet?.registry != null
  return (
    <section aria-label="Change in reported CO₂"
      className="fixed top-3 right-3 z-50 w-[calc(50vw-1rem)] max-w-48 rounded-lg bg-[#03080c]/70 p-2 text-[10px] text-white/75 backdrop-blur-md md:top-auto md:right-6 md:bottom-24 md:w-56 md:max-w-none md:p-3 md:text-xs">
      <label className="mb-2 flex items-center justify-between border-b border-white/10 pb-2">
        From
        <span className="relative">
          <select className="cursor-pointer appearance-none rounded-md bg-white/10 py-1 pr-5 pl-2 text-white outline-sky-200"
            value={from} aria-label="Comparison starting year" disabled={!!company}
            onChange={(e) => {
              const value = e.currentTarget.value
              if (!e.currentTarget.matches(':focus-visible')) e.currentTarget.blur()
              void useStore.getState().setYear(year, undefined, value === 'previous' ? 'previous' : Number(value))
            }}>
            <option value="previous">Previous year</option>
            {YEARS.filter((y) => y < year).map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-1 -translate-y-1/2" size={12} />
        </span>
      </label>
      <dl className="space-y-1.5">
        <Side color="text-[#76e6ff]" label="Less CO₂" count={lower} tonnes={decrease} />
        <Side color="text-[#ffab70]" label="More CO₂" count={higher} tonnes={increase} />
        {same > 0 && <Side color="text-white/70" label="Unchanged" count={same} tonnes={0} />}
      </dl>
      <p className="mt-2 border-t border-white/10 pt-2 text-[10px] text-white/60 md:text-[11px]">
        {!fleet?.count ? 'No ships match in both years.' : ranked ? 'Longer lines show larger changes in tonnes.' :
          'Dots use the later registry. Select a country to keep ships registered there in both years.'}
      </p>
    </section>
  )
}

function Side({ color, label, count, tonnes }: { color: string; label: string; count: number; tonnes: number }) {
  return (
    <div>
      <dt className={'flex justify-between gap-1 ' + color}>
        <span className="flex items-center gap-1"><span className="size-1.5 rounded-full bg-current" />{label}</span>
        <span className="font-mono">{signedCO2(tonnes)}</span>
      </dt>
      <dd className="pl-2.5 text-white/60">{formatCount(count)} {count === 1 ? 'ship' : 'ships'}</dd>
    </div>
  )
}
