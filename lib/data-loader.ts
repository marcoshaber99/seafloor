import { BINARY_FIELDS as F, FIELDS_PER_VESSEL as STRIDE, HEADER_BYTES, MAGIC,
  HISTORY, REGISTRIES, RELEASES, SHIP_TYPES, VERSION } from './constants'
import type { Release, VesselMeta, YearData } from './types'

async function readFile(url: string, hash: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Failed to load ' + url + ' (' + response.status + ')')
  const bytes = await response.arrayBuffer()
  // Web Crypto is available on localhost and HTTPS. LAN previews still get structural checks.
  if (globalThis.crypto?.subtle) {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    if (Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('') !== hash) {
      throw new Error('Checksum mismatch for ' + url)
    }
  }
  return bytes
}

export async function unpackYear(bytes: ArrayBuffer) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}

export function decodeYear(release: Release, bytes: ArrayBuffer, metadata: ArrayBuffer): YearData {
  const { count, year, revision } = release
  if (bytes.byteLength !== HEADER_BYTES + count * STRIDE * Float64Array.BYTES_PER_ELEMENT) {
    throw new Error('Unexpected data size for ' + year)
  }
  const header = new DataView(bytes, 0, HEADER_BYTES)
  const expected = [MAGIC, VERSION, count, STRIDE, year, revision, 0, 0]
  if (expected.some((value, i) => header.getUint32(i * 4, true) !== value)) {
    throw new Error('Invalid data header for ' + year)
  }
  const index = JSON.parse(new TextDecoder().decode(metadata))
  if (index?.version !== VERSION || index.year !== year || index.revision !== revision ||
      !Array.isArray(index.rows) || index.rows.length !== count) {
    throw new Error('Mismatched index for ' + year)
  }

  const buffer = new Float64Array(bytes, HEADER_BYTES)
  const vessels: VesselMeta[] = []
  let unmapped = 0
  let co2 = 0
  for (let i = 0; i < count; i++) {
    const offset = i * STRIDE
    const type = SHIP_TYPES[buffer[offset + F.type]]
    const registryInfo = REGISTRIES[buffer[offset + F.registry]]
    const lat = buffer[offset + F.lat]
    const lng = buffer[offset + F.lng]
    const unplaced = registryInfo?.iso === 'XX'
    if (unplaced) unmapped++
    const validPosition = unplaced
      ? Number.isNaN(lat) && Number.isNaN(lng)
      : Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    const total = buffer[offset + F.co2]
    const ets = buffer[offset + F.ets]
    const row = index.rows[i]
    if (!type || !registryInfo || !validPosition || !Number.isFinite(total) || total <= 0 ||
        !(release.hasEts ? Number.isFinite(ets) : Number.isNaN(ets)) ||
        !Array.isArray(row) || row.length !== 9) {
      throw new Error('Invalid vessel record in ' + year)
    }
    const [imo, name, registry, companyId, company, verifier, technical, line, issues] = row
    if (typeof imo !== 'string' || !/^\d{7}$/.test(imo) || (i && imo <= vessels[i - 1].imo) ||
        typeof name !== 'string' || !name || !Number.isInteger(line) || line < 4 ||
        !Array.isArray(issues) || (!release.hasCompany && (company !== null || companyId !== null)) ||
        [registry, companyId, company, verifier, technical].some((v) => v !== null && typeof v !== 'string')) {
      throw new Error('Invalid vessel metadata in ' + year)
    }
    const companyKey = companyId ? 'id/' + companyId : company ? year + '/name/' + company : null
    vessels.push({ imo, name, type, registry, country: registryInfo.country, companyId,
      company, companyKey, verifier, technical, row: line, issues })
    co2 += total
  }
  if (unmapped !== release.unmapped || Math.abs(co2 - release.co2) > 1e-5) {
    throw new Error('Annual reconciliation failed for ' + year)
  }
  return { release, buffer, vessels }
}

const cache = new Map<number, YearData>()
const pending = new Map<number, Promise<YearData>>()

export async function loadYear(year: number): Promise<YearData> {
  const release = RELEASES.find((r) => r.year === year)
  if (!release) throw new Error('Unavailable reporting year ' + year)
  const cached = cache.get(year)
  if (cached) {
    cache.delete(year)
    cache.set(year, cached)
    return cached
  }
  const existing = pending.get(year)
  if (existing) return existing

  const base = '/data/' + release.base
  const request = Promise.all([
    readFile(base + '.bin', release.binaryHash).then(unpackYear),
    readFile(base + '.json', release.indexHash),
  ]).then(([bytes, metadata]) => {
    const data = decodeYear(release, bytes, metadata)
    cache.set(year, data)
    if (cache.size > 3) cache.delete(cache.keys().next().value!)
    return data
  }).finally(() => pending.delete(year))
  pending.set(year, request)
  return request
}

export type HistoryRow = [year: number, co2: number, row: number, name: string, registry: string]
export async function loadHistory(imo: string): Promise<HistoryRow[]> {
  const hash = HISTORY.hashes[Number(imo) % HISTORY.hashes.length]
  const bytes = await readFile('/data/history-' + hash.slice(0, 16) + '.json', hash)
  const rows = JSON.parse(new TextDecoder().decode(bytes))[imo]
  if (!Array.isArray(rows) || !rows.length) throw new Error('No matching ship history')
  return rows
}
