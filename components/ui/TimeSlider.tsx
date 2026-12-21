'use client'

import { useState, useEffect, useCallback } from 'react'
import { ArrowLeftRight, RotateCw } from 'lucide-react'
import { useStore } from '@/lib/store'
import { RELEASES, YEARS } from '@/lib/constants'
import { link, parseRoute } from '@/lib/atlas'

const PLAY_INTERVAL = 3000
const firstCompanyPair = RELEASES.find((r, i) => r.hasCompany && RELEASES[i - 1]?.hasCompany)?.year ?? Infinity

export function TimeSlider() {
  const year = useStore((s) => s.year)
  const setYear = useStore((s) => s.setYear)
  const pending = useStore((s) => s.requestedYear)
  const error = useStore((s) => s.loadError)
  const autoRotate = useStore((s) => s.autoRotate)
  const setAutoRotate = useStore((s) => s.setAutoRotate)
  const comparison = useStore((s) => s.comparison)
  const company = useStore((s) => s.selectedCompany)
  const requestedFrom = useStore((s) => s.requestedFrom)
  const from = comparison?.from
  const firstEnd = typeof from === 'number' ? from + 1 : YEARS[1]
  const earliest = comparison ? company ? Math.max(firstCompanyPair, firstEnd) : firstEnd : YEARS[0]
  const canStep = earliest < YEARS[YEARS.length - 1]
  const canCompare = !company || (year >= firstCompanyPair && company.startsWith('id/'))
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setAutoRotate(false)
    let incoming: ReturnType<typeof parseRoute> | undefined
    const read = () => {
      setPlaying(false)
      const selection = parseRoute(location.hash)
      incoming = selection
      void setYear(selection.year, undefined, selection.from ?? null).then(() => {
        if (selection === incoming) sync()
      })
    }
    const sync = () => {
      const state = useStore.getState()
      if (!state.data || state.requestedYear || state.loadError) return
      if (incoming && incoming.year === state.year) {
        const { filters, company, imo } = incoming
        incoming = undefined
        state.setScope(filters, company, imo)
        return
      }
      incoming = undefined
      const hash = link({
        year: state.year, from: state.comparison?.from, filters: state.filters, company: state.selectedCompany ?? undefined,
        imo: state.selectedVessel === null ? undefined : state.data.vessels[state.selectedVessel].imo,
      })
      if (location.hash !== hash) history.replaceState(history.state, '', location.pathname + location.search + hash)
    }
    const unsubscribe = useStore.subscribe((next, old) => {
      if (next.comparison?.from !== old.comparison?.from || next.selectedCompany !== old.selectedCompany ||
          next.selectedVessel !== old.selectedVessel) setPlaying(false)
      if (next.comparison !== old.comparison || next.data !== old.data || next.filters !== old.filters || next.selectedVessel !== old.selectedVessel ||
          next.selectedCompany !== old.selectedCompany) sync()
    })
    read()
    window.addEventListener('hashchange', read)
    return () => {
      incoming = undefined
      unsubscribe()
      window.removeEventListener('hashchange', read)
    }
  }, [setYear, setAutoRotate])

  const step = useCallback(
    (dir: 1 | -1) => {
      const years = YEARS.filter((y) => y >= earliest)
      if (years.length < 2) return
      const idx = years.indexOf(pending ?? year)
      const next = (idx + dir + years.length) % years.length
      setYear(years[next])
    },
    [year, pending, setYear, earliest],
  )

  // Auto-advance
  useEffect(() => {
    if (!canStep || !playing || pending || error) return
    const id = setInterval(() => step(1), PLAY_INTERVAL)
    return () => clearInterval(id)
  }, [playing, step, pending, error, canStep])

  // Keyboard navigation
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.target as HTMLElement).closest?.('dialog')) return
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      if (e.key === ' ' && ['BUTTON', 'SUMMARY'].includes(tag)) return

      if (e.key.toLowerCase() === 'c' && !e.repeat && !pending && (comparison || canCompare)) {
        setPlaying(false)
        void setYear(Math.max(YEARS[1], year), undefined, comparison ? null : 'previous')
      }
      if (!canStep) return
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        step(1)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        step(-1)
      } else if (e.key === ' ') {
        e.preventDefault()
        setPlaying((p) => !p)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [step, comparison, canStep, canCompare, setYear, year, pending])

  return (
    <div
      className="intro-panel pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center md:bottom-8"
      style={{ '--intro-delay': '0.55s', '--intro-y': '8px' } as React.CSSProperties}
    >
      {(pending || error) && (
        <div role="status" className="pointer-events-auto absolute bottom-full mb-2 rounded-xl bg-black/90 px-4 py-2 text-xs text-white/80">
          {error ? (
            <>Couldn’t load {requestedFrom ? 'comparison' : error}. <button className="ml-1 underline" onClick={() => setYear(error, undefined, requestedFrom)}>Retry</button></>
          ) : <>Loading {requestedFrom ? 'comparison' : pending}…</>}
        </div>
      )}
      <div
        className="pointer-events-auto flex max-w-[calc(100vw-1rem)] items-center rounded-xl bg-[#040b11]/75 p-1.5 backdrop-blur-md md:px-2 md:bg-[#03080c]/50"
        role="group"
        aria-label="Reporting year"
      >
        <div className="flex items-center">
          <button
            disabled={!canStep}
            onClick={() => setPlaying((p) => !p)}
            className={`mr-1.5 hidden disabled:opacity-30 h-9 w-9 shrink-0 md:flex items-center justify-center rounded-lg transition-colors duration-200 ${
              playing
                ? 'bg-sky-200/10 text-sky-100'
                : 'text-white/65 hover:bg-white/10 hover:text-white'
            }`}
            aria-label={playing ? 'Pause' : 'Play'}
          >
            {playing ? (
              <svg width="12" height="14" viewBox="0 0 12 14" fill="none">
                <rect x="1" y="1" width="3" height="12" rx="0.75" fill="currentColor" />
                <rect x="8" y="1" width="3" height="12" rx="0.75" fill="currentColor" />
              </svg>
            ) : (
              <svg width="12" height="14" viewBox="0 0 12 14" fill="none">
                <path d="M1 1.5V12.5L11 7L1 1.5Z" fill="currentColor" />
              </svg>
            )}
          </button>

          <button
            onClick={() => setAutoRotate(!autoRotate)}
            className={`mr-0.5 flex h-9 w-7 shrink-0 md:mr-3 md:w-9 items-center justify-center rounded-lg transition-colors duration-200 ${
              autoRotate
                ? 'bg-sky-200/10 text-sky-100'
                : 'text-white/65 hover:bg-white/10 hover:text-white'
            }`}
            aria-label={autoRotate ? 'Stop rotation' : 'Start rotation'}
          >
            <RotateCw size={14} strokeWidth={2} />
          </button>

          <div className="mr-3 hidden h-5 w-px bg-white/10 md:block" />
        </div>

        {/* Year buttons */}
        <div className="relative flex min-w-0 items-center">
          {comparison && <span aria-hidden="true" className="pointer-events-none absolute bottom-2 h-px translate-y-1/2 bg-sky-200/50"
            style={{
              left: ((YEARS.indexOf(comparison.base.release.year) + .5) * 100 / YEARS.length) + '%',
              right: ((YEARS.length - YEARS.indexOf(year) - .5) * 100 / YEARS.length) + '%',
            }} />}
          {YEARS.map((y) => {
            const isActive = y === year
            const isBase = y === comparison?.base.release.year

            return (
              <button
                key={y}
                aria-pressed={isActive}
                disabled={y < earliest}
                title={isBase ? 'Starting year' : comparison && y >= earliest ? 'Compare through ' + y : undefined}
                onClick={() => { setPlaying(false); void setYear(y) }}
                className={`relative flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-lg px-[.8vw] py-1.5 transition-colors duration-200 enabled:cursor-pointer md:px-2 lg:px-3 ${
                  isActive
                    ? 'text-sky-100'
                    : isBase ? 'text-sky-200'
                      : 'text-white/60 enabled:hover:text-white enabled:hover:bg-white/5 disabled:opacity-30'
                }`}
              >
                <span
                  className={`font-mono text-[clamp(9px,2.75vw,12px)] tabular-nums tracking-wide md:text-sm ${
                    isActive ? 'font-semibold' : 'font-normal'
                  }`}
                >
                  {y}
                </span>
                <span className="flex h-1 items-center justify-center">
                  {isActive ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-sky-200" />
                  ) : isBase ? (
                    <span className="h-1.5 w-1.5 rounded-full border border-sky-200 bg-[#040b11]" />
                  ) : pending === y ? (
                    <span className="h-1 w-1 rounded-full animate-pulse bg-white/70" />
                  ) : null}
                </span>
              </button>
            )
          })}
        </div>
        <button type="button" aria-label="Compare years" aria-pressed={!!comparison}
          disabled={!!pending || (!comparison && !canCompare)}
          title={!canCompare && !comparison ? 'Company ID comparisons require 2025 and 2024' : 'Compare CO₂ for the same ships · C'}
          className={'ml-1 flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-1.5 text-xs font-medium transition-colors enabled:cursor-pointer disabled:opacity-40 md:ml-2 md:px-2 ' +
            (comparison ? 'bg-sky-200/15 text-sky-100' : 'text-white/65 hover:bg-sky-200/10 hover:text-sky-100')}
          onClick={() => {
            setPlaying(false)
            void setYear(Math.max(YEARS[1], year), undefined, comparison ? null : 'previous')
          }}>
          <ArrowLeftRight size={15} strokeWidth={1.6} />
          <span className="hidden md:inline">Compare</span>
        </button>
      </div>
    </div>
  )
}
