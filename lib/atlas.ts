import { DEFAULT_YEAR, REGISTRIES, SHIP_TYPES, YEARS } from './constants'
import type { Baseline } from './comparison'
import type { Filters } from './types'

type Selection = {
  year: number
  from?: Baseline
  filters: Filters
  company?: string
  imo?: string
}

export function link({ year, filters, company, imo, from }: Selection) {
  const params = new URLSearchParams()
  if (year !== DEFAULT_YEAR) params.set('year', String(year))
  if (from) params.set('from', String(from))
  if (filters.shipTypes.size) params.set('types', [...filters.shipTypes].join(','))
  if (filters.registries.size) params.set('registry', [...filters.registries].map((id) => REGISTRIES[id].iso).join(','))
  if (company) params.set('company', company)
  if (imo) params.set('imo', imo)
  return params.size ? '#globe?' + params : ''
}

export function parseRoute(hash: string): Selection {
  // Old links to individual reports also open directly on the globe.
  const params = new URLSearchParams(hash.split('?')[1])
  const date = Number(params.get('year'))
  const year = YEARS.includes(date) ? date : DEFAULT_YEAR
  const types = (params.get('types') || '').split(',').filter(Boolean).map(Number)
  const codes = (params.get('registry') || '').split(',')
  const start = params.get('from')
  const from = start === 'previous' && year > YEARS[0] ? 'previous'
    : YEARS.includes(Number(start)) && Number(start) < year ? Number(start) : undefined
  return {
    ...(from ? { from } : {}),
    year, imo: params.get('imo') || undefined, company: params.get('company') || undefined,
    filters: {
      shipTypes: new Set(types.filter((id) => !!SHIP_TYPES[id])),
      registries: new Set(codes.map((code) => REGISTRIES.findIndex((r) => r.iso === code)).filter((id) => id >= 0)),
    },
  }
}
