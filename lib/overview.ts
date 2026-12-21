import { Vector3 } from 'three'
import { BINARY_FIELDS as F, FIELDS_PER_VESSEL as S, GLOBE_RADIUS, REGISTRIES } from './constants'
import { latLngToVec3 } from './geo'
import type { YearData } from './types'

const R = GLOBE_RADIUS + .5
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))
const BASE_PITCH = .30
const GAP = 1.06
// Chord length on the radius-100 sphere. Limit centre displacement to 3.4°.
const MAX_OFFSET = 5.9

// Start from the release's own display anchors. Keep the original mean
// for the close-up, independently of any separation needed in the overview.
function anchors(data: YearData) {
  const groups = REGISTRIES.map(() => ({ centre: new Vector3(), count: 0 }))
  const p = new Vector3()
  const bearing = new Float32Array(data.vessels.length)
  for (let i = 0; i < bearing.length; i++) {
    const row = i * S
    if (!Number.isFinite(data.buffer[row + F.lat])) continue
    const group = groups[data.buffer[row + F.registry]]
    group.centre.add(latLngToVec3(data.buffer[row + F.lat], data.buffer[row + F.lng], R, p))
    group.count++
  }
  const fields = groups.map(({ centre, count }) => {
    centre.setLength(GLOBE_RADIUS)
    const east = new Vector3(centre.z, 0, -centre.x).normalize()
    const north = new Vector3().crossVectors(centre, east).normalize()
    return { centre, east, north, count, position: centre.clone(), radius: BASE_PITCH * Math.sqrt(count) }
  })
  for (let i = 0; i < bearing.length; i++) {
    const row = i * S
    if (!Number.isFinite(data.buffer[row + F.lat])) continue
    const { east, north } = fields[data.buffer[row + F.registry]]
    latLngToVec3(data.buffer[row + F.lat], data.buffer[row + F.lng], R, p)
    bearing[i] = Math.atan2(p.dot(east), p.dot(north))
  }
  return { fields, bearing }
}

type Layout = ReturnType<typeof anchors>
const layouts = new WeakMap<YearData, Layout>()
const annual = new WeakMap<YearData, Float32Array>()

// Solve collisions between a few dozen registry footprints instead of
// thousands of individual markers. The spring weakens over the final passes.
function arrange({ fields }: Layout) {
  const active = fields.filter(f => f.count)
  const delta = new Vector3()
  const pairs = active.flatMap((a, i) => active.slice(0, i)
    .filter(b => a.centre.distanceTo(b.centre) < a.radius + b.radius + GAP + MAX_OFFSET * 2)
    .map(b => ({ a, b, weight: Math.sqrt(b.radius) / (Math.sqrt(a.radius) + Math.sqrt(b.radius)) })))
  for (let step = 0; step < 48; step++) {
    const pull = .14 * Math.max(0, 1 - step / 36) ** 2
    for (const f of active) f.position.lerp(f.centre, pull).setLength(GLOBE_RADIUS)
    for (const { a, b, weight } of pairs) {
      const d = delta.subVectors(a.position, b.position).length()
      const overlap = a.radius + b.radius + GAP - d
      if (overlap <= 0 || !d) continue
      delta.multiplyScalar(overlap / d)
      a.position.addScaledVector(delta, weight).setLength(GLOBE_RADIUS)
      b.position.addScaledVector(delta, weight - 1).setLength(GLOBE_RADIUS)
    }
    for (const f of active) {
      delta.subVectors(f.position, f.centre)
      if (delta.lengthSq() > MAX_OFFSET * MAX_OFFSET) {
        f.position.copy(f.centre).add(delta.setLength(MAX_OFFSET)).setLength(GLOBE_RADIUS)
      }
    }
  }
}

export function overviewLayout(data: YearData) {
  let layout = layouts.get(data)
  if (!layout) {
    layout = anchors(data)
    arrange(layout)
    layouts.set(data, layout)
  }
  return layout
}

// A sunflower pattern gives each ship the same area on the chart. Assign
// slots in narrow rank bands by the release bearing to limit lateral motion
// during playback. The same IMO always keeps its original buffer index.
function draw(ids: number[], id: number, layout: Layout, out: Float32Array) {
  const { position } = layout.fields[id]
  const east = new Vector3(position.z, 0, -position.x).normalize()
  const north = new Vector3().crossVectors(position, east).normalize()
  const point = new Vector3()
  const { bearing } = layout
  const angles = ids.map((_, j) => ((j + id) * GOLDEN_ANGLE) % (2 * Math.PI) - Math.PI)
  let start = 0
  while (start < ids.length) {
    // One layer of neighbours at the current circumference.
    const end = Math.min(ids.length, start + Math.max(1, Math.round(2 * Math.sqrt(Math.PI * start))))
    const tier = ids.slice(start, end).sort((a, b) => bearing[a] - bearing[b])
    const arc = Array.from({ length: end - start }, (_, j) => start + j)
      .sort((a, b) => angles[a] - angles[b])
    for (let k = 0; k < tier.length; k++) {
      const j = arc[k]
      const theta = angles[j]
      const r = j ? BASE_PITCH * Math.sqrt(j + .5) : 0
      point.copy(position).setLength(Math.sqrt(R * R - r * r))
        .addScaledVector(east, r * Math.sin(theta))
        .addScaledVector(north, r * Math.cos(theta)).toArray(out, tier[k] * 3)
    }
    start = end
  }
}

function* build(data: YearData, order?: Uint32Array): Generator<void, Float32Array> {
  const layout = overviewLayout(data)
  yield
  const rows = layout.fields.map(() => [] as number[])
  const p = new Float32Array(data.vessels.length * 3)
  for (const i of order ?? data.vessels.keys()) {
    const row = i * S
    if (Number.isFinite(data.buffer[row + F.lat])) rows[data.buffer[row + F.registry]].push(i)
  }
  for (const [id, ids] of rows.entries()) {
    if (!ids.length) continue
    if (!order) ids.sort((i, j) => data.buffer[j * S + F.co2] - data.buffer[i * S + F.co2] || i - j)
    draw(ids, id, layout, p)
    if (ids.length > 200) yield
  }
  if (!order) annual.set(data, p)
  return p
}

export function overviewPositions(data: YearData, order?: Uint32Array) {
  const cached = !order && annual.get(data)
  if (cached) return cached
  const work = build(data, order)
  let step = work.next()
  while (!step.done) step = work.next()
  return step.value
}

export async function prepareOverview(data: YearData) {
  if (annual.has(data)) return
  const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
  await pause()
  let slice = performance.now()
  const work = build(data)
  while (!work.next().done) {
    if (performance.now() - slice > 4) {
      await pause()
      slice = performance.now()
    }
  }
  await pause()
}
