import type { Baseline, Comparison } from './comparison'
import type { RELEASES } from './constants'

export type Release = (typeof RELEASES)[number]

export interface YearData {
  release: Release
  buffer: Float64Array
  vessels: VesselMeta[]
}

export interface VesselMeta {
  imo: string
  name: string
  type: string
  registry: string | null
  country: string
  companyId: string | null
  company: string | null
  companyKey: string | null
  verifier: string | null
  technical: string | null
  row: number
  issues: string[]
}

export type ColorMode = 'co2' | 'ets' | 'shipType'

export interface Filters {
  shipTypes: Set<number>
  registries: Set<number>
}

export interface Fleet {
  count: number
  co2: number
  ets: number | null
  members: Uint32Array
  mapped: Uint32Array
  registry: number | null
}

export interface StoreState {
  year: number
  requestedYear: number | null
  loadError: number | null
  requestedFrom: Baseline | null
  comparison: Comparison | null
  data: YearData | null
  fleet: Fleet | null
  colorMode: ColorMode
  spotlight: boolean
  filters: Filters
  hoveredIndex: number
  autoRotate: boolean
  selectedCompany: string | null
  selectedVessel: number | null

  setScope: (filters: Filters, company?: string, imo?: string) => void
  setAutoRotate: (on: boolean) => void
  setYear: (year: number, followImo?: string, from?: Baseline | null) => Promise<void>
  setColorMode: (mode: ColorMode) => void
  setSpotlight: (enabled: boolean) => void
  setFilters: (filters: Partial<Filters>) => void
  setHovered: (index: number) => void
  setSelectedCompany: (company: string | null) => void
  setSelectedVessel: (index: number | null) => void
}
