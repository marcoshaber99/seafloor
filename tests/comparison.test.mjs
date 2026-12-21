import { markerOpacity, sampleMarker } from '../lib/marker-motion'
import { expect, test } from 'bun:test'
import { Vector3 } from 'three'
import { RELEASES, BINARY_FIELDS as F, FIELDS_PER_VESSEL as S } from '../lib/constants'
import { decodeYear, unpackYear } from '../lib/data-loader'
import { link, parseRoute } from '../lib/atlas'
import { changeSize, compareFleets } from '../lib/comparison'
import { changePct } from '../lib/format'
import { registryGroups } from '../lib/registries'
import { rankFleet } from '../lib/fleet'
import { INNER_RADIUS, placeFleet } from '../lib/placement'
import { createVesselGeometry, writeInstances } from '../lib/instances'

async function annual(r) {
  const file = (suffix) => Bun.file('public/data/' + r.base + suffix).arrayBuffer()
  return decodeYear(r, await unpackYear(await file('.bin')), await file('.json'))
}

function pair(data, base, query = '') {
  const { filters, company } = parseRoute('#globe?' + query)
  return compareFleets(data, filters, company ?? null, { from: base.release.year, base })
}

test('all seven adjacent pairs reconcile with the independent pipeline totals', async () => {
  let base = await annual(RELEASES[0])
  for (const r of RELEASES.slice(1)) {
    const data = await annual(r)
    const { fleet, comparison: c } = pair(data, base)
    expect(fleet.count).toBe(r.matched.count)
    expect(fleet.co2).toBeCloseTo(r.matched.current, 4)
    expect(c.priorTotal).toBeCloseTo(r.matched.prior, 4)
    expect(c.later.co2).toBeCloseTo(r.co2, 4)
    expect(c.earlier.co2).toBeCloseTo(base.release.co2, 4)
    expect(c.decrease + c.increase).toBeCloseTo(fleet.co2 - c.priorTotal, 4)
    expect(c.higher + c.lower + fleet.members.filter(i => c.delta[i] === 0).length).toBe(fleet.count)
    expect(fleet.members.every(i => data.vessels[i].imo === base.vessels[c.priorIndex[i]].imo)).toBe(true)
    expect(c.delta.filter(Number.isFinite).length).toBe(fleet.count)
    base = data
  }
})

test('a pinned year respects registry and type in both years, even after reflagging', async () => {
  const [base, data] = await Promise.all([annual(RELEASES[0]), annual(RELEASES.at(-1))])
  const pt = pair(data, base, 'registry=PT')
  const c = pt.comparison
  expect([c.earlier.count, c.later.count, pt.fleet.count, c.lower, c.higher]).toEqual([201, 760, 92, 64, 28])
  expect(changePct(c.later.co2, c.earlier.co2)).toBe('+128.58%')
  expect(changePct(pt.fleet.co2, c.priorTotal)).toBe('−24.94%')
  expect(pair(data, base, 'registry=PT&types=3').fleet.count).toBe(46)
  expect(pair(data, base, 'company=id/1535947').comparison).toBeNull()
  const world = pair(data, base)
  expect(world.fleet.count).toBe(6579)
  expect(world.fleet.mapped.length).toBe(6280)
  const groups = registryGroups(data, world.fleet, world.comparison)
  expect(groups.find(g => g.iso === 'PT').inBoth).toBe(pt.fleet.count)
  expect(groups.find(g => g.iso === 'PT').count).toBeGreaterThan(pt.fleet.count)
  expect(() => pair(base, data)).toThrow()
  expect(changePct(0, 0)).toEqual('—')
})

test('company comparisons require a common published ID and matching IMOs', async () => {
  const [base, data] = await Promise.all(RELEASES.slice(-2).map(annual))
  const { fleet, comparison: c } = pair(data, base, 'company=id/1535947')
  expect([c.earlier.count, c.later.count, fleet.count]).toEqual([374, 437, 318])
  expect(fleet.members.every(i => data.vessels[i].companyId === '1535947' &&
    base.vessels[c.priorIndex[i]].companyId === '1535947')).toBe(true)
  expect(pair(data, base, 'company=2025/name/example').comparison).toBeNull()
})

test('spokes map one-to-one to pickable ships, on the globe, with fixed scale and colour', async () => {
  const [base, data] = await Promise.all(RELEASES.slice(-2).map(annual))
  const { fleet, comparison: c } = pair(data, base, 'registry=LR')
  const { order, leaders } = rankFleet(data, fleet, 'co2')
  const placement = placeFleet(data, fleet, order, c)
  const { centre } = placement
  const axis = centre.clone().normalize()
  const geometry = createVesselGeometry()
  expect(writeInstances(geometry, { data, fleet, mode: 'ets', placement, leaders, comparison: c })).toBe(1510)
  const { instancePosition, instanceRoot, instanceColor } = geometry.attributes
  const v = new Vector3()
  for (const [j, i] of fleet.mapped.entries()) {
    v.fromBufferAttribute(instanceRoot, j)
    expect(v.length()).toBeCloseTo(100.5, 4)
    expect(v.projectOnPlane(axis).length()).toBeCloseTo(INNER_RADIUS, 4)
    v.fromBufferAttribute(instancePosition, j)
    expect(v.length()).toBeCloseTo(100.5, 4)
    expect(v.projectOnPlane(axis).length()).toBeCloseTo(INNER_RADIUS + 11.6 * changeSize(c.delta[i]), 4)
    expect(instanceColor.getX(j) > instanceColor.getZ(j)).toBe(c.delta[i] > 0)
    expect(c.delta[i]).toBe(data.buffer[i * S + F.co2] - base.buffer[c.priorIndex[i] * S + F.co2])
  }
  expect(changeSize(0)).toBe(0)
  expect(changeSize(-6250)).toBe(.5)
  expect(changeSize(84000)).toBe(1)
  const unknown = pair(data, base, 'registry=XX')
  expect(unknown.fleet.mapped.length).toBe(0)
  expect(placeFleet(data, unknown.fleet, unknown.fleet.members, unknown.comparison).roots).toBeUndefined()
  geometry.dispose()
})

test('share links retain the two years and scope, and reject invalid baselines', () => {
  for (const from of ['previous', '2018']) {
    const hash = '#globe?year=2023&from=' + from + '&types=3&registry=PT&imo=9930040'
    expect(link(parseRoute(hash))).toEqual(hash)
  }
  for (const query of ['from=2014', 'year=2024&from=2025', 'from=2025', 'year=2018&from=previous']) {
    expect(parseRoute('#globe?' + query).from).toBeUndefined()
  }
})

test('changing the comparison period retracts old spokes locally and grows the new ones from the inner edge', async () => {
  const [a, b, data] = await Promise.all([RELEASES[2], ...RELEASES.slice(-2)].map(annual))
  const make = base => {
    const { fleet, comparison } = pair(data, base, 'registry=LR')
    const { order, leaders } = rankFleet(data, fleet, 'co2')
    const placement = placeFleet(data, fleet, order, comparison)
    return { data, fleet, mode: 'co2', leaders, placement, comparison }
  }
  const first = make(b), next = make(a)
  const g = createVesselGeometry()
  writeInstances(g, first)
  const n = writeInstances(g, next, first)
  expect(next.fleet.count).toBe(604)
  expect(n).toBe(first.fleet.count + next.fleet.count)
  const point = new Vector3(), root = new Vector3(), axis = next.placement.centre.clone().normalize()
  for (let j = 0; j < n; j++) {
    const entering = j < next.fleet.count
    root.fromBufferAttribute(g.attributes.instanceRoot, j).projectOnPlane(axis)
    let prior = entering ? 0 : Infinity
    for (const clock of [0, .28, .4, .54, .7, .85, 1]) {
      const t = sampleMarker(g, j, clock, point)
      const radius = point.projectOnPlane(axis).length()
      if (radius < INNER_RADIUS - .0001 || root.angleTo(point) > .00001 ||
          (entering ? radius < prior - .0001 : radius > prior + .0001) ||
          ((clock === 0 || clock === 1) && markerOpacity(g, j, t) !== (entering ? clock : 1 - clock))) {
        throw new Error('Spoke crossed the central label or reversed direction ' + j)
      }
      prior = radius
    }
  }
  g.dispose()
})
