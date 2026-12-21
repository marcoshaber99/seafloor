import { BINARY_FIELDS as F, FIELDS_PER_VESSEL as S } from './constants'
import { selectFleet } from './fleet'
import type { Filters, Fleet, YearData } from './types'

export type Baseline = 'previous' | number
export type Comparison = {
  from: Baseline
  base: YearData
  earlier: Fleet
  later: Fleet
  priorIndex: Int32Array
  before: Float64Array
  delta: Float64Array
  priorTotal: number
  lower: number
  higher: number
  decrease: number
  increase: number
}

// Apply the same predicates to each year's own records before matching IMO.
// Membership in a registry, ship type or reporting company can change.
export function compareFleets(data: YearData, filters: Filters, company: string | null,
  source: Pick<Comparison, 'from' | 'base'> | null) {
  const later = selectFleet(data, filters, company)
  if (!source || (company && (!company.startsWith('id/') ||
      !source.base.release.hasCompany || !data.release.hasCompany))) {
    return { fleet: later, comparison: null }
  }
  const { base, from } = source
  if (base.release.year >= data.release.year) throw new RangeError('Choose an earlier reporting year')
  const earlier = selectFleet(base, filters, company)
  const priorIndex = new Int32Array(data.vessels.length).fill(-1)
  const before = new Float64Array(data.vessels.length).fill(NaN)
  const delta = new Float64Array(data.vessels.length).fill(NaN)
  const members = new Uint32Array(later.count)
  const mapped = new Uint32Array(later.mapped.length)
  let count = 0, visible = 0, co2 = 0, ets = 0, priorTotal = 0, k = 0
  let lower = 0, higher = 0, decrease = 0, increase = 0
  const old = earlier.members
  for (const i of later.members) {
    const imo = data.vessels[i].imo
    while (k < old.length && base.vessels[old[k]].imo < imo) k++
    if (k === old.length) break
    if (base.vessels[old[k]].imo !== imo) continue
    const row = i * S
    priorIndex[i] = old[k++]
    const a = base.buffer[priorIndex[i] * S + F.co2]
    const b = data.buffer[row + F.co2]
    const change = b - a
    before[i] = a
    delta[i] = change
    priorTotal += a
    co2 += b
    if (data.release.hasEts) ets += data.buffer[row + F.ets]
    if (change < 0) { lower++; decrease += change }
    if (change > 0) { higher++; increase += change }
    members[count++] = i
    if (Number.isFinite(data.buffer[row + F.lat])) mapped[visible++] = i
  }
  const fleet: Fleet = { count, co2, ets: data.release.hasEts ? ets : null, registry: later.registry,
    members: members.subarray(0, count), mapped: mapped.subarray(0, visible) }
  const comparison: Comparison = { from, base, earlier, later, priorIndex, before, delta, priorTotal,
    lower, higher, decrease, increase }
  return { fleet, comparison }
}

// Distance encodes the absolute difference in tonnes on a fixed, compressed scale.
export const CHANGE_CAP = 50000
export function changeSize(delta: number) {
  return Math.cbrt(Math.min(1, Math.abs(delta) / CHANGE_CAP))
}

export function changeColor(delta: number): [number, number, number] {
  const t = changeSize(delta)
  if (delta === 0) return [.69, .74, .79]
  if (delta < 0) return [.12 + .51 * t, .52 + .48 * t, .88 + .10 * t]
  return [1, .32 + .55 * t, .19 + .27 * t]
}
