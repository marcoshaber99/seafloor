'use client'

import { useEffect, useMemo, useState } from 'react'
import { useStore } from '@/lib/store'
import { rankFleet } from '@/lib/fleet'
import dynamic from 'next/dynamic'
import { TimeSlider } from '@/components/ui/TimeSlider'
import { StatsOverlay } from '@/components/ui/StatsOverlay'
import { SearchBar } from '@/components/ui/SearchBar'
import { VesselCard } from '@/components/ui/VesselCard'
import { ColorLegend } from '@/components/ui/ColorLegend'
import { FilterPanel } from '@/components/ui/FilterPanel'
import { GithubLink } from '@/components/ui/GithubLink'

const GlobeScene = dynamic(() => import('@/components/globe/GlobeScene'), {
  ssr: false,
  loading: () => <div className="h-screen w-screen bg-black" />,
})

export default function Home() {
  const data = useStore((s) => s.data)
  const fleet = useStore((s) => s.fleet)
  const metric = useStore((s) => !s.comparison && s.colorMode === 'ets' ? 'ets' : 'co2')
  const ranking = useMemo(() => data && fleet ? rankFleet(data, fleet, metric) : null, [data, fleet, metric])
  const [cleanView, setCleanView] = useState(false)
  useEffect(() => {
    function toggle(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat ||
          (event.target as HTMLElement).closest?.('input, textarea, select, dialog, [contenteditable]')) return
      if (event.key.toLowerCase() === 'h') setCleanView((hidden) => !hidden)
      if (event.key === 'Escape') setCleanView(false)
    }
    window.addEventListener('keydown', toggle)
    return () => window.removeEventListener('keydown', toggle)
  }, [])

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-black">
      <GlobeScene cleanView={cleanView} ranking={ranking} />
      <div className="globe-reveal" />
      <div hidden={cleanView}>
        <div className="intro-panel pointer-events-none fixed inset-x-3 bottom-20 z-[70] flex items-center gap-2 md:left-auto md:right-6 md:top-5 md:bottom-auto md:gap-1"
          style={{ '--intro-delay': '0.55s', '--intro-y': '-8px' } as React.CSSProperties}>
          <SearchBar />
          <FilterPanel />
        </div>
        <StatsOverlay />
        <VesselCard ranking={ranking} />
        <ColorLegend ranking={ranking} />
        <TimeSlider />
        <GithubLink />
      </div>
    </main>
  )
}
