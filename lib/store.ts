import { create } from 'zustand'
import type { StoreState } from './types'
import { DEFAULT_YEAR, BINARY_FIELDS as F, FIELDS_PER_VESSEL as STRIDE } from './constants'
import { loadYear } from './data-loader'
import { compareFleets } from './comparison'

export const useStore = create<StoreState>((set, get) => ({
  year: DEFAULT_YEAR,
  requestedYear: null,
  loadError: null,
  requestedFrom: null,
  comparison: null,
  data: null,
  fleet: null,
  colorMode: 'co2',
  spotlight: false,
  filters: { shipTypes: new Set(), registries: new Set() },
  hoveredIndex: -1,
  autoRotate: true,
  selectedCompany: null,
  selectedVessel: null,

  setScope: (filters, company, imo) => {
    const { data } = get()
    if (!data) return
    const selectedCompany = company && data.vessels.some((v) => v.companyKey === company)
      ? company : null
    const { fleet, comparison } = compareFleets(data, filters, selectedCompany, get().comparison)
    const i = imo ? fleet.members.find((index) => data.vessels[index].imo === imo) : undefined
    set({ filters, fleet, comparison, selectedCompany, selectedVessel: i ?? null, hoveredIndex: -1,
      ...(i === undefined ? {} : { autoRotate: false }) })
  },
  setAutoRotate: (on) => set({ autoRotate: on }),
  setSpotlight: (spotlight) => set({ spotlight }),
  setYear: async (year, followImo, from = get().comparison?.from ?? null) => {
    const current = get()
    if (current.data?.release.year === year && from === (current.comparison?.from ?? null)) {
      set({ requestedYear: null, requestedFrom: null, loadError: null })
      return
    }
    const baseYear = from === 'previous' ? year - 1 : from
    const active = () => get().requestedYear === year && get().requestedFrom === from
    set({ requestedYear: year, requestedFrom: from, loadError: null })
    try {
      const [data, base] = await Promise.all([
        current.year === year && current.data ? current.data : loadYear(year),
        baseYear === null ? null : current.comparison?.base.release.year === baseYear
          ? current.comparison.base : loadYear(baseYear),
      ])
      if (!active()) return
      if (get().data && get().data !== data && typeof window !== 'undefined') {
        const { prepareOverview } = await import('./placement')
        await prepareOverview(data)
      }
      const state = get()
      if (!active()) return
      const { selectedCompany, selectedVessel, colorMode } = state
      let filters = state.filters
      const imo = selectedVessel === null ? null : state.data?.vessels[selectedVessel].imo
      const i = imo ? data.vessels.findIndex((v) => v.imo === imo) : -1
      let company = selectedCompany && data.vessels.some((v) => v.companyKey === selectedCompany)
        ? selectedCompany : null
      // Changing a shared link can start a new pair before its filters arrive.
      // A stale company selection must not override that link's baseline.
      if (base && (!base.release.hasCompany || !company?.startsWith('id/'))) company = null
      // Only a deliberate jump from the ship's history follows it outside the
      // current filters. Ordinary timeline playback stays within the fleet.
      if (i >= 0 && followImo && followImo === imo) {
        const registry = data.buffer[i * STRIDE + F.registry]
        const type = data.buffer[i * STRIDE + F.type]
        if (filters.registries.size && !filters.registries.has(registry)) {
          filters = { ...filters, registries: new Set([registry]) }
        }
        if (filters.shipTypes.size && !filters.shipTypes.has(type)) {
          filters = { ...filters, shipTypes: new Set([type]) }
        }
        if (company !== data.vessels[i].companyKey) company = null
      }
      const scope = compareFleets(data, filters, company, base && from !== null ? { from, base } : null)
      set({
        year, data, filters, requestedYear: null, requestedFrom: null, loadError: null, hoveredIndex: -1,
        ...scope, selectedCompany: company,
        selectedVessel: i >= 0 && scope.fleet.members.includes(i) ? i : null,
        colorMode: !data.release.hasEts && colorMode === 'ets' ? 'co2' : colorMode,
      })
    } catch (error) {
      if (!active()) return
      console.error(error)
      set({ requestedYear: null, loadError: year })
    }
  },
  setColorMode: (mode) => {
    if (mode !== 'ets' || get().data?.release.hasEts) set({ colorMode: mode })
  },
  setFilters: (partial) => {
    const state = get()
    const { data, selectedVessel, selectedCompany } = state
    const filters = { ...state.filters, ...partial }
    const scope = data ? compareFleets(data, filters, selectedCompany, state.comparison) : null
    set({ filters, hoveredIndex: -1, ...scope,
      selectedVessel: selectedVessel !== null && scope?.fleet.members.includes(selectedVessel)
        ? selectedVessel : null })
  },
  setHovered: (index) => set({ hoveredIndex: index }),
  setSelectedCompany: (company) => {
    const { data, filters, comparison } = get()
    set({ selectedCompany: company, selectedVessel: null, hoveredIndex: -1,
      ...(data && compareFleets(data, filters, company, comparison)) })
  },
  setSelectedVessel: (index) => set({
    selectedVessel: index, hoveredIndex: -1,
    ...(index === null ? {} : { autoRotate: false }),
  }),
}))
