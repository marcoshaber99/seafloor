import { markerOpacity, sampleMarker } from '../lib/marker-motion'
import { expect, test } from 'bun:test'
import { Vector3 } from 'three'
import { RELEASES, BINARY_FIELDS as F, FIELDS_PER_VESSEL as S } from '../lib/constants'
import { decodeYear, unpackYear } from '../lib/data-loader'
import { parseRoute } from '../lib/atlas'
import { rankFleet, selectFleet } from '../lib/fleet'
import { latLngToVec3 } from '../lib/geo'
import { overviewLayout } from '../lib/overview'
import { registryGroups } from '../lib/registries'
import { placeFleet, overviewPositions, prepareOverview } from '../lib/placement'
import { createVesselGeometry, writeInstances } from '../lib/instances'

async function annual(r) {
  const file = (suffix) => Bun.file('public/data/' + r.base + suffix).arrayBuffer()
  return decodeYear(r, await unpackYear(await file('.bin')), await file('.json'))
}

function frame(data, query = '', mode = 'co2') {
  const { filters, company } = parseRoute('#globe?' + query)
  const fleet = selectFleet(data, filters, company)
  const ranking = rankFleet(data, fleet, mode === 'ets' ? 'ets' : 'co2')
  return { data, fleet, mode, placement: placeFleet(data, fleet, ranking.order, null, mode), ...ranking }
}

test('the highest tenth uses the filtered denominator and includes unplaced reports', async () => {
  const data = await annual(RELEASES.at(-1))
  const world = frame(data)
  expect(world.count).toBe(1551)
  expect(world.mapped).toBe(1453)
  expect(world.total).toBeCloseTo(68303296.48473, 4)
  expect(world.share).toBeCloseTo(.4488571, 6)
  expect(data.vessels[world.order[0]].name).toBe('SUPERFAST XI')
  const liberia = frame(data, 'registry=LR')
  expect(liberia.count).toBe(234)
  expect(liberia.share).toBeCloseTo(.397, 3)
  expect(data.vessels[liberia.order[0]].imo).toBe('9930040')
  const missing = frame(data, 'registry=XX')
  expect(missing.mapped).toBe(0)
  expect(missing.placement.centre).toBeNull()
  const none = frame(data, 'registry=LR&company=missing')
  expect(none.share).toBeNull()
  expect(none.placement.rings).toBe(0)
})

test('each ring is on the surface, and no outer ring outranks an inner one', async () => {
  const p = new Vector3()
  for (const release of RELEASES) {
    const data = await annual(release)
    for (const metric of release.hasEts ? ['ets','co2'] : ['co2']) {
      for (const query of ['registry=LR', 'registry=PT&types=3', 'registry=MT', 'registry=SM']) {
        const { order, fleet, placement, total, count } = frame(data, query, metric)
        if (!order.length) continue
        const { positions, centre } = placement
        let distance = 0, prior = Infinity, sum = 0
        for (const [j, i] of order.entries()) {
          const value = data.buffer[i * S + F[metric]]
          p.fromArray(positions, i * 3)
          const next = p.distanceTo(centre)
          if (Math.abs(p.length() - 100.5) > .00001 || next < distance - .00001 || value > prior) {
            throw new Error('Invalid rank or position ' + release.year + ' ' + query + ' ' + j)
          }
          if (j < count) sum += value
          distance = next
          prior = value
        }
        expect(total).toBeCloseTo(sum, 6)
        expect(order.length).toBe(fleet.mapped.length)
        expect(p.fromArray(positions, order[0] * 3).distanceTo(centre)).toBeCloseTo(.5, 4)
      }
    }
  }
})

test('transitions match IMO and registry, retire old points outside the picking range, and keep source data intact', async () => {
  const before = frame(await annual(RELEASES.at(-2)))
  const data = await annual(RELEASES.at(-1))
  const original = data.buffer.slice()
  const current = frame(data)
  const geometry = createVesselGeometry()
  const oldRows = new Map(Array.from(before.fleet.mapped, i => [before.data.vessels[i].imo, i]))
  writeInstances(geometry, before)
  const n = writeInstances(geometry, current, before)
  const { startPoint, instanceScale, profile } = geometry.attributes
  let shared = 0, moved = 0
  for (const [j, i] of current.fleet.mapped.entries()) {
    if (profile.getZ(j) !== data.buffer[i*S+F.registry]) throw new Error('Incorrect preview group')
    const prior = oldRows.get(data.vessels[i].imo)
    const match = prior !== undefined && before.data.vessels[prior].country === data.vessels[i].country
    if (match) shared++
    else if (prior !== undefined) moved++
    if (startPoint.getW(j) > 0 !== match || instanceScale.getX(j) <= 0 ||
        (match && startPoint.getX(j) !== before.placement.positions[prior * 3])) throw new Error('Wrong match for ' + i)
  }
  expect(moved).toBeGreaterThan(0)
  expect(n).toBe(current.fleet.mapped.length + before.fleet.mapped.length - shared)
  expect(instanceScale.array.subarray(current.fleet.mapped.length,n).every(x => x < 0)).toBe(true)
  expect(overviewPositions(data)).toBe(current.placement.positions)
  expect(data.buffer.every((v, i) => Object.is(v, original[i]))).toBe(true)
  geometry.dispose()
})

test('staged placement matches a fresh layout and separates nearby reports in the densest registry', async () => {
  const data = await annual(RELEASES.at(-1))
  const other = { ...data }
  await prepareOverview(other)
  const p = overviewPositions(other)
  expect(p).toEqual(overviewPositions(data))
  const { fleet } = frame(data, 'registry=LR')
  const ids = fleet.mapped
  const raw = new Float32Array(p.length)
  for (const i of ids) {
    latLngToVec3(data.buffer[i*S+F.lat], data.buffer[i*S+F.lng], 100.5).toArray(raw, i*3)
  }
  function pairs(points) {
    let count = 0
    for (let a = 0; a < ids.length; a++) {
      const i = ids[a]*3
      for (let b = 0; b < a; b++) {
        const j = ids[b]*3
        const dx = points[i] - points[j]
        const dy = points[i+1] - points[j+1]
        const dz = points[i+2] - points[j+2]
        if (dx*dx + dy*dy + dz*dz < .25*.25) count++
      }
    }
    return count
  }
  expect(pairs(p)).toBeLessThan(pairs(raw) / 5)
})

test('all mapped fleets have separate footprints within 3.4 degrees of their release anchors', async () => {
  for (const r of RELEASES) {
    const data = await annual(r)
    const { fields } = overviewLayout(data)
    for (const [j, a] of fields.entries()) {
      if (!a.count) continue
      expect(a.centre.angleTo(a.position) * 180 / Math.PI).toBeLessThan(3.4)
      for (const b of fields.slice(0, j)) {
        if (b.count && a.position.distanceTo(b.position) < a.radius + b.radius + .9) {
          throw new Error('Insufficient separation in ' + r.year)
        }
      }
    }
    const { placement: p, fleet } = frame(data)
    const point = new Vector3()
    for (const i of fleet.mapped) {
      const field = fields[data.buffer[i*S+F.registry]]
      point.fromArray(p.positions, i*3)
      if (Math.abs(point.length() - 100.5) > .00001 ||
          point.projectOnPlane(field.position.clone().normalize()).length() > field.radius + .00001) {
        throw new Error('Marker outside registry in ' + r.year + ' for row ' + i)
      }
    }
  }
})

test('filters and the selected measure determine each centre, and labels follow the drawn fleet', async () => {
  const data = await annual(RELEASES.at(-1))
  const { fields } = overviewLayout(data)
  for (const mode of ['co2', 'ets', 'shipType']) {
    for (const query of ['', 'types=3,7', 'registry=LR,MT,PT']) {
      const { fleet, placement, order } = frame(data, query, mode)
      const labels = registryGroups(data, fleet, null, placement.positions)
      const first = new Set()
      const p = new Vector3()
      for (const i of order) {
        const id = data.buffer[i*S+F.registry]
        if (first.has(id) || !fields[id].count) continue
        first.add(id)
        const label = labels.find(g => g.country === data.vessels[i].country)
        p.fromArray(placement.positions, i*3).setLength(100)
        expect(p.distanceTo(fields[id].position)).toBeLessThan(.00001)
        expect(p.distanceTo(label.centre)).toBeLessThan(.31)
      }
      expect(first.size).toBe(labels.length)
    }
  }
})

test('mid-flight reversals start at each visible ship, including outgoing ships, and finish on the published layout', async () => {
  const data = await annual(RELEASES.at(-1))
  const world = frame(data), port = frame(data, 'registry=LR')
  const g = createVesselGeometry()
  const p = new Vector3()
  writeInstances(g, world)
  const n = writeInstances(g, port, world)
  const clock = .27
  const seen = new Map()
  for (let j = 0; j < n; j++) {
    const f = sampleMarker(g, j, clock, p)
    seen.set(g.ids[j], { point: p.clone(), alpha: markerOpacity(g, j, f) })
  }
  expect(seen.size).toBe(world.fleet.mapped.length)
  expect(writeInstances(g, world, port, clock)).toBe(world.fleet.mapped.length)
  let reappearing = 0
  for (const [j, i] of world.fleet.mapped.entries()) {
    const live = seen.get(g.ids[j])
    const f = sampleMarker(g, j, 0, p)
    const alpha = markerOpacity(g, j, f)
    if (p.distanceTo(live.point) > .00001 || Math.abs(alpha - live.alpha) > .00001) {
      throw new Error('Jump while reversing ' + data.vessels[i].imo)
    }
    if (alpha < 1 && alpha > 0) reappearing++
    sampleMarker(g, j, 1, p)
    if (p.distanceTo(live.point.fromArray(world.placement.positions, i * 3)) > .00001) {
      throw new Error('Wrong destination ' + data.vessels[i].imo)
    }
  }
  expect(reappearing).toBe(world.fleet.mapped.length - port.fleet.mapped.length)
  g.dispose()
})

test('rapid timeline changes keep curved marker paths on the surface and reuse just one bounded buffer', async () => {
  const g = createVesselGeometry()
  let previous
  const p = new Vector3()
  let arcs = 0
  for (const year of RELEASES.slice().reverse()) {
    const next = frame(await annual(year))
    const n = writeInstances(g, next, previous, .43)
    expect(n).toBeLessThanOrEqual(g.attributes.instancePosition.count)
    for (let j = 0; j < n; j++) {
      const t = sampleMarker(g, j, .54, p)
      const alpha = markerOpacity(g, j, t)
      if (!(alpha >= 0 && alpha <= 1 && Math.abs(p.length() - 100.5) < .00001)) {
        throw new Error('Invalid in-flight point at ' + year.year + ' ' + j)
      }
      if (Math.abs(g.attributes.timing.getW(j)) > .001) arcs++
    }
    previous = next
  }
  expect(arcs).toBeGreaterThan(1000)
  expect(Object.values(g.attributes).filter(a => a.isInstancedBufferAttribute).length).toBeLessThanOrEqual(8)
  g.dispose()
})
