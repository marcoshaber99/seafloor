import { BINARY_FIELDS as F, FIELDS_PER_VESSEL as STRIDE, REGISTRIES } from './constants'
import type { Filters, Fleet, YearData } from './types'

export function matchesFilters(data: YearData, i: number, filters: Filters) {
  const { shipTypes, registries } = filters
  const offset = i * STRIDE
  return (!shipTypes.size || shipTypes.has(data.buffer[offset + F.type])) &&
    (!registries.size || registries.has(data.buffer[offset + F.registry]))
}

// The same pass determines both the totals and the exact instance-to-record mapping.
export function selectFleet(data: YearData, filters: Filters, company: string | null): Fleet {
  let count = 0, co2 = 0, ets = 0, visible = 0
  const members = new Uint32Array(data.vessels.length)
  const mapped = new Uint32Array(data.vessels.length)
  for (let i = 0; i < data.vessels.length; i++) {
    if (company && data.vessels[i].companyKey !== company) continue
    if (!matchesFilters(data, i, filters)) continue
    const offset = i * STRIDE
    members[count++] = i
    co2 += data.buffer[offset + F.co2]
    if (data.release.hasEts) ets += data.buffer[offset + F.ets]
    if (Number.isFinite(data.buffer[offset + F.lat])) mapped[visible++] = i
  }
  const single = filters.registries.size === 1 ? [...filters.registries][0] : null
  const registry = single !== null && REGISTRIES[single].iso !== 'XX' ? single : null
  return { count, co2, members: members.subarray(0, count), ets: data.release.hasEts ? ets : null,
    mapped: mapped.subarray(0, visible), registry }
}

// Include off-map reports. Only the displayed dots require coordinates.
export function rankFleet(data: YearData, fleet: Fleet, metric: 'co2' | 'ets') {
  const field = F[metric]
  const value = (i: number) => data.buffer[i * STRIDE + field]
  const order = fleet.members.slice().sort((i, j) => value(j) - value(i) || i - j)
  const ranks = new Uint32Array(data.vessels.length)
  for (let j = 0; j < order.length; j++) ranks[order[j]] = j + 1
  const count = Math.ceil(order.length / 10)
  let total = 0, mapped = 0
  const leaders = new Uint8Array(data.vessels.length)
  for (let j = 0; j < count; j++) {
    const i = order[j]
    leaders[i] = 1
    total += value(i)
    if (Number.isFinite(data.buffer[i * STRIDE + F.lat])) mapped++
  }
  const sum = fleet[metric] ?? 0
  return { order, ranks, leaders, count, mapped, total, share: sum > 0 ? total / sum : null }
}

export type Ranking = ReturnType<typeof rankFleet>
