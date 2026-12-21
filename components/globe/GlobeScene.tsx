'use client'

import { Canvas, useThree } from '@react-three/fiber'
import { Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { PerspectiveCamera } from 'three'
import { ChangeLabel } from './ChangeLabel'
import { changePct, formatCount } from '@/lib/format'
import { ArrowLeft } from 'lucide-react'
import { ProjectLabels, RegistryLabels } from './RegistryLabels'
import { registryGroups } from '@/lib/registries'
import { GlobeCore } from './GlobeCore'
import { VesselLayer } from './VesselLayer'
import { CameraController } from './CameraController'
import { useGlobeContext } from './useGlobeContext'
import { useStore } from '@/lib/store'
import { latLngToVec3 } from '@/lib/geo'
import { placeFleet } from '@/lib/placement'
import { REGISTRIES } from '@/lib/constants'
import type { Ranking } from '@/lib/fleet'

const initialPosition = latLngToVec3(26, -27, 336).toArray()

function Framing() {
  const camera = useThree((s) => s.camera)
  const { width, height } = useThree((s) => s.size)
  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return
    // On compact screens the controls sit above and below the globe.
    const available = width < 768 ? Math.max(.55, 1 - 310 / height) : .8
    const vertical = Math.max(.39, .347 * height / width, .312 / available)
    camera.setFocalLength(camera.getFilmHeight() / (2 * vertical))
  }, [width, height, camera])
  return null
}

export default function GlobeScene({ cleanView, ranking }: { cleanView: boolean; ranking: Ranking | null }) {
  const { canvas, generation, lost, retry } = useGlobeContext()
  const saved = useRef<Set<number> | null>(null)
  const layer = useRef<SVGSVGElement>(null)
  const label = useRef<HTMLDivElement>(null)
  const [preview, setPreview] = useState<number | null>(null)
  const comparison = useStore((s) => s.comparison)
  const data = useStore((s) => s.data)
  const fleet = useStore((s) => s.fleet)
  const mode = useStore((s) => s.colorMode)
  const spotlight = useStore((s) => s.spotlight)
  const selected = useStore((s) => s.selectedVessel !== null)
  const registry = fleet?.registry ?? null
  const placement = useMemo(() => data && fleet && ranking
    ? placeFleet(data, fleet, ranking.order, comparison, mode) : null, [data, fleet, ranking, comparison, mode])
  const frame = useMemo(() => data && fleet && placement && ranking
    ? { data, fleet, placement, mode, comparison, leaders: ranking.leaders } : null,
    [data, fleet, placement, mode, ranking, comparison])
  const groups = useMemo(() => data && fleet && fleet.registry === null
    ? registryGroups(data, fleet, comparison, placement?.positions)
    : [], [data, fleet, comparison, placement])
  const radial = !lost && !cleanView && !selected && comparison && placement?.roots && placement.centre
  const annotate = !lost && !selected && !cleanView && registry === null
  useLayoutEffect(() => {
    if (registry === null) saved.current = null
  }, [registry])
  const back = useCallback(() => {
    const state = useStore.getState()
    if (state.selectedVessel !== null) state.setSelectedVessel(null)
    state.setFilters({ registries: saved.current ?? new Set() })
    saved.current = null
  }, [])

  return <>
    <Canvas
      key={generation} ref={canvas} style={{ visibility: lost ? 'hidden' : 'visible' }}
      role="img" aria-label="EU shipping emissions by inferred registry"
      camera={{ position: initialPosition, fov: 43, near: 1, far: 900 }}
      dpr={[1, 1.75]} flat frameloop="demand"
      gl={{ antialias: true, alpha: false }}
      onPointerMissed={() => useStore.getState().setSelectedVessel(null)}
    >
      <Framing />
      <color attach="background" args={['#020407']} />
      <Suspense fallback={null}>
        <GlobeCore ranked={registry !== null} />
        <VesselLayer frame={frame} preview={annotate ? preview : null}
          spotlight={!comparison && spotlight && ranking?.share != null && (fleet?.count ?? 0) > 1} />
        {radial && <ChangeLabel centre={radial} layer={label} />}
        {annotate && <ProjectLabels groups={groups} layer={layer} />}
      </Suspense>
      <CameraController placement={placement} back={back} paused={annotate && preview !== null} />
    </Canvas>
    {lost && <div role="status" className="absolute inset-0 grid place-items-center text-sm text-sky-100">
      {generation === 0 ? 'Restoring globe…' :
        <button type="button" className="rounded-lg border border-white/20 px-4 py-2" onClick={retry}>Restore globe</button>}
    </div>}
    {radial && comparison && fleet && (
      <div ref={label} className="pointer-events-none absolute top-0 left-0 whitespace-nowrap opacity-0 drop-shadow-lg motion-safe:transition-opacity">
        <div key={comparison.base.release.year + '-' + data?.release.year} className="intro-panel flex flex-col items-center" style={{ '--intro-y': '0px', '--intro-delay': '.38s' } as React.CSSProperties}>
          <span className="text-[18px] text-white/70 md:text-[13px]">CO₂ change</span>
          <span className={'font-mono text-[30px] tracking-tight md:text-[28px] ' + (fleet.co2 < comparison.priorTotal ? 'text-[#7decff]' : fleet.co2 > comparison.priorTotal ? 'text-[#ffaf70]' : 'text-white')}>
            {changePct(fleet.co2, comparison.priorTotal)}
          </span>
          <span className="text-[17px] text-white/75 md:text-[12px]">{formatCount(fleet.count)} in both years</span>
        </div>
      </div>
    )}
    {annotate && <RegistryLabels groups={groups} layer={layer} onPreview={setPreview} onFocusGroup={(id) => {
      const state = useStore.getState()
      saved.current = state.filters.registries
      state.setFilters({ registries: new Set([id]) })
    }} />}
    {!cleanView && registry !== null && (
      <div className={'pointer-events-none absolute justify-center md:inset-x-0 md:top-[max(68px,11%)] ' +
        (comparison ? 'max-md:left-3 max-md:top-2 max-md:w-[calc(50vw-0.8rem)] max-md:max-w-44 ' :
          'max-md:inset-x-0 max-md:top-[max(144px,21%)] ') + (selected ? 'hidden md:flex' : 'flex')}>
        <button type="button" onClick={back} aria-label="Return to globe" title="Return to globe · Esc"
          className="group pointer-events-auto flex max-w-full flex-col items-center gap-1 px-1 py-1 text-white drop-shadow-lg md:px-4">
          <span className="flex max-w-full items-center gap-2 text-sm font-medium">
            <ArrowLeft size={15} className="shrink-0 text-sky-200 motion-safe:transition-transform group-hover:-translate-x-1" />
            <span className="truncate">{REGISTRIES[registry].country}</span>
          </span>
          <span className={'text-[11px] text-sky-100/80 ' + (comparison ? 'max-md:hidden' : '')}>{comparison ? (!fleet?.count ? 'No ships in both years' : comparison.base.release.year + ' → ' + data?.release.year)
            : !fleet?.count ? 'No matching reports'
            : fleet.count === 1 ? 'One ship' : 'Highest ' + (mode === 'ets' ? 'ETS CO₂' : 'CO₂') + ' at centre'}</span>
        </button>
      </div>
    )}
  </>
}
