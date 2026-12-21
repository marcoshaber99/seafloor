import manifest from '@/public/data/manifest.json'

export const RELEASES = manifest.years
export const YEARS = RELEASES.map((r) => r.year)
export const DEFAULT_YEAR = YEARS[YEARS.length - 1]
export const MAX_VESSELS = Math.max(...RELEASES.map((r) => r.count))
export const REGISTRIES = manifest.registries
export const SHIP_TYPES = manifest.shipTypes
export const SOURCE = manifest.source
export const GLOBE_RADIUS = 100
export const HEADER_BYTES = 32
export const MAGIC = 0x53464c52
export const VERSION = 3

export const SHORT_TYPE_LABELS = [
  'Bulk carrier',
  'Chemical tanker',
  'Combination',
  'Container',
  'Container/Ro-ro',
  'Gas carrier',
  'General cargo',
  'LNG carrier',
  'Oil tanker',
  'Other',
  'Offshore',
  'Passenger',
  'Cruise',
  'Reefer',
  'Ro-pax',
  'Ro-ro',
  'Vehicle carrier',
] as const

export const BINARY_FIELDS = {
  lat: 0, lng: 1, co2: 2, ets: 3, fuel: 4, hours: 5, kg_per_nm: 6,
  between: 7, departing: 8, arriving: 9, at_berth: 10, within_ports: 11,
  ch4: 12, n2o: 13, co2e: 14, type: 15, registry: 16,
} as const
export const FIELDS_PER_VESSEL = Object.keys(BINARY_FIELDS).length

if (manifest.version !== VERSION || manifest.binary !== 'gzip-float64-le' ||
    manifest.fields.join() !== Object.keys(BINARY_FIELDS).join() ||
    manifest.metadata.join() !== 'imo,name,registry,company_id,company,verifier,technical,row,issues' ||
    SHIP_TYPES.length !== SHORT_TYPE_LABELS.length) {
  throw new Error('Unsupported Seafloor data format')
}

export const HISTORY = manifest.history
