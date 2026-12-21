'use client'

import { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import { Search } from 'lucide-react'
import { matchesFilters } from '@/lib/fleet'
import { useStore } from '@/lib/store'

interface CompanyResult {
  kind: 'company'
  key: string
  id: string | null
  aliases: Set<string>
  name: string
  count: number
}

interface VesselResult {
  kind: 'vessel'
  index: number
  name: string
  type: string
  imo: string
}

type SearchResult = CompanyResult | VesselResult

export function SearchBar() {
  const index = useStore((s) => s.data)
  const comparison = useStore((s) => s.comparison)
  const filters = useStore((s) => s.filters)
  const selectedCompany = useStore((s) => s.selectedCompany)
  const setSelectedCompany = useStore((s) => s.setSelectedCompany)
  const setSelectedVessel = useStore((s) => s.setSelectedVessel)

  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIdx, setActiveIdx] = useState(-1)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const companies = useMemo(() => {
    if (!index?.release.hasCompany || (comparison && !comparison.base.release.hasCompany)) return []
    const map = new Map<string, CompanyResult>()
    for (const [i, v] of index.vessels.entries()) {
      if (!v.companyKey || !v.company || (comparison && !v.companyId)) continue
      const item = map.get(v.companyKey) ?? {
        kind: 'company', key: v.companyKey, id: v.companyId, name: v.company, aliases: new Set<string>(), count: 0,
      }
      item.aliases.add(v.company.toLowerCase())
      if (comparison) {
        const prior = comparison.base.vessels[comparison.priorIndex[i]]
        if (prior?.companyKey === v.companyKey) {
          item.count++
          if (prior.company) item.aliases.add(prior.company.toLowerCase())
        }
      } else if (matchesFilters(index, i, filters)) item.count++
      map.set(v.companyKey, item)
    }
    return [...map.values()].sort((a, b) => b.count - a.count)
  }, [index, filters, comparison])

  const results = useMemo<SearchResult[]>(() => {
    const q = query.trim()
    if (!q || !index) return []
    const ql = q.toLowerCase()

    const companyMatches = companies
      .filter((c) => c.count && (c.id?.toLowerCase().includes(ql) ||
        [...c.aliases].some((alias) => alias.includes(ql))))
      .slice(0, 5)

    const isNumeric = /^\d+$/.test(q)
    const vesselMatches: VesselResult[] = []
    for (let i = 0; i < index.vessels.length && vesselMatches.length < 5; i++) {
      if (comparison ? comparison.priorIndex[i] === -1 : !matchesFilters(index, i, filters)) continue
      const v = index.vessels[i]
      const prior = comparison?.base.vessels[comparison.priorIndex[i]]
      const nameMatch = v.name.toLowerCase().includes(ql) || prior?.name.toLowerCase().includes(ql)
      const imoMatch = isNumeric && v.imo.startsWith(q)
      if (nameMatch || imoMatch) {
        vesselMatches.push({
          kind: 'vessel',
          index: i,
          name: v.name,
          type: v.type,
          imo: v.imo,
        })
      }
    }

    return [...companyMatches, ...vesselMatches]
  }, [query, companies, index, filters, comparison])

  const companyCount = useMemo(
    () => results.filter((r) => r.kind === 'company').length,
    [results],
  )

  const selectCompany = useCallback(
    (key: string) => {
      setSelectedCompany(key)
      setQuery('')
      setOpen(false)
      setActiveIdx(-1)
      inputRef.current?.blur()
    },
    [setSelectedCompany],
  )

  const selectVessel = useCallback(
    (vesselIndex: number) => {
      setSelectedVessel(vesselIndex)
      setQuery('')
      setOpen(false)
      setActiveIdx(-1)
      inputRef.current?.blur()
    },
    [setSelectedVessel],
  )

  const clear = useCallback(() => {
    setSelectedCompany(null)
    setQuery('')
    setOpen(false)
    setActiveIdx(-1)
  }, [setSelectedCompany])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey &&
          !(e.target as HTMLElement).closest?.('input, textarea, select, dialog, [contenteditable]') &&
          inputRef.current?.offsetWidth && !document.querySelector('[aria-expanded="true"]')) {
        e.preventDefault()
        inputRef.current.focus()
        return
      }
      if (e.key !== 'Escape' || e.defaultPrevented || (e.target as HTMLElement).closest?.('dialog') ||
        document.querySelector('[aria-expanded="true"]')) return
      const s = useStore.getState()
      if (!s.selectedCompany && s.selectedVessel === null) return
      e.preventDefault()
      if (s.selectedVessel !== null) s.setSelectedVessel(null)
      else clear()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [clear])

  const onInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIdx((i) => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIdx((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && activeIdx >= 0 && results[activeIdx]) {
      e.preventDefault()
      const r = results[activeIdx]
      if (r.kind === 'company') selectCompany(r.key)
      else selectVessel(r.index)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      if (query) {
        setQuery('')
        setOpen(false)
      } else {
        inputRef.current?.blur()
      }
    }
  }

  useEffect(() => {
    if (activeIdx >= 0 && listRef.current) {
      const items = listRef.current.querySelectorAll('[data-result]')
      const el = items[activeIdx] as HTMLElement | undefined
      el?.scrollIntoView({ block: 'nearest' })
    }
  }, [activeIdx])

  const selectionLabel = companies.find((company) => company.key === selectedCompany)?.name
  const prompt = companies.length ? 'Search ship, company or IMO' : 'Search ship or IMO'

  return (
    <div className="flex min-w-0 flex-1 justify-end md:flex-none">
      {selectionLabel ? (
        <div className="pointer-events-auto flex h-10 w-full max-w-full items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#091117]/80 px-3 backdrop-blur-md">
          <span className="max-w-[260px] truncate text-sm font-medium text-white md:max-w-[155px] lg:max-w-[260px]">
            {selectionLabel}
          </span>
          <button
            onClick={clear}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white/40 transition-colors hover:bg-white/10 hover:text-white/80"
            aria-label="Clear selection"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
              <path d="M1 1L9 9M9 1L1 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      ) : (
        <div className={'pointer-events-auto relative w-full motion-safe:transition-[width] motion-safe:duration-300 ' +
          (open || query ? 'md:w-[280px]' : 'md:w-[92px]')}>
          <div className={'relative rounded-lg border border-white/10 bg-[#091117]/85 backdrop-blur-md transition-colors ' +
            (!open && !query ? 'md:border-transparent md:bg-[#03080c]/40 md:hover:bg-white/10' : '')}>
            <Search size={15} strokeWidth={1.6} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/80" />
            {!open && !query && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-9 hidden items-center text-xs font-medium text-white/80 md:flex">Search</span>}
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setActiveIdx(-1)
                setOpen(true)
              }}
              onFocus={() => setOpen(true)}
              onBlur={() => {
                setTimeout(() => setOpen(false), 150)
              }}
              onKeyDown={onInputKeyDown}
              placeholder={prompt}
              aria-label={prompt}
              aria-keyshortcuts="/"
              title={prompt + ' · /'}
              disabled={!index}
              className={'h-[38px] w-full rounded-lg bg-transparent pr-2 pl-9 text-xs text-white placeholder-white/60 focus-visible:outline-sky-200/60 md:text-[13px] ' +
                (!open && !query ? 'md:cursor-pointer md:placeholder-transparent' : '')}
            />
          </div>

          {open && query.trim().length > 0 && (
            <div
              ref={listRef}
              className="dark-scroll absolute left-0 bottom-full mb-1.5 w-[calc(100vw-1.5rem)] max-h-[min(280px,50dvh)] md:bottom-auto md:top-full md:mt-1.5 md:w-full overflow-y-auto rounded-2xl border border-white/[0.08] bg-black/80 backdrop-blur-md md:max-h-[360px]"
            >
              {results.length > 0 ? (
                <>
                  {companyCount > 0 && (
                    <div className="px-4 pt-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-white/65">
                      Reporting companies
                    </div>
                  )}
                  {results.map((r, i) => {
                    if (r.kind === 'company') {
                      return (
                        <button
                          key={`c-${r.key}`}
                          data-result
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => selectCompany(r.key)}
                          className={`flex w-full items-baseline justify-between gap-3 px-4 py-2 text-left transition-colors ${
                            i === activeIdx
                              ? 'bg-white/10 text-white'
                              : 'text-white/70 hover:bg-white/5 hover:text-white'
                          }`}
                        >
                          <span className="min-w-0 truncate text-sm">{r.name} <span className="text-xs text-white/50">{r.id ?? 'Name only'}</span></span>
                          <span className="shrink-0 font-mono text-xs tabular-nums text-white/60">
                            {r.count}
                          </span>
                        </button>
                      )
                    }
                    return null
                  })}
                  {results.some((r) => r.kind === 'vessel') && (
                    <div className={`px-4 pb-1 text-[11px] font-medium uppercase tracking-wider text-white/65 ${companyCount > 0 ? 'mt-1 border-t border-white/[0.06] pt-2.5' : 'pt-2.5'}`}>
                      Vessels
                    </div>
                  )}
                  {results.map((r, i) => {
                    if (r.kind === 'vessel') {
                      return (
                        <button
                          key={`v-${r.imo}`}
                          data-result
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => selectVessel(r.index)}
                          className={`flex w-full items-baseline justify-between gap-3 px-4 py-2 text-left transition-colors ${
                            i === activeIdx
                              ? 'bg-white/10 text-white'
                              : 'text-white/70 hover:bg-white/5 hover:text-white'
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="truncate text-sm">{r.name}</span>
                            <span className="ml-2 text-xs text-white/60">{r.type}</span>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] tabular-nums text-white/65">
                            {r.imo}
                          </span>
                        </button>
                      )
                    }
                    return null
                  })}
                </>
              ) : (
                <div className="px-4 py-3 text-sm text-white/60">{comparison ? 'No match in both years' : 'No results found'}</div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
