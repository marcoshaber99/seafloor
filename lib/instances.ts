import * as THREE from 'three'
import { BINARY_FIELDS as F, FIELDS_PER_VESSEL as STRIDE, MAX_VESSELS, REGISTRIES } from './constants'
import { changeColor, changeSize, type Comparison } from './comparison'
import { co2ToColor } from './color'
import type { Placement } from './placement'
import { overviewLayout } from './overview'
import { curvature, departureEnd, markerOpacity, markerWindow, sampleMarker } from './marker-motion'
import type { ColorMode, Fleet, YearData } from './types'

export type Frame = {
  data: YearData
  fleet: Fleet
  mode: ColorMode
  placement: Placement
  comparison?: Comparison | null
  leaders: Uint8Array
}

export function createVesselGeometry() {
  const geometry = new THREE.PlaneGeometry(2, 2)
  // Eight attributes leave room for Three's built-ins on 16-slot GPUs.
  // Alpha in each colour stores leader weight. Profile holds the two
  // layouts (rings, 0 for overview, negative spoke count) and registry.
  for (const [name, size] of Object.entries({
    instancePosition: 3, instanceColor: 4, instanceScale: 1,
    startPoint: 4, startColor: 4, instanceRoot: 3,
    timing: 4, profile: 3,
  })) {
    // At most one outgoing and one incoming report per slot, still one draw.
    const attr = new THREE.InstancedBufferAttribute(new Float32Array(2 * MAX_VESSELS * size), size)
    geometry.setAttribute(name, attr.setUsage(THREE.DynamicDrawUsage))
  }
  const capacity = MAX_VESSELS * 2
  // Reuse a CPU snapshot. It is filled only on changes of dataset or layout.
  return Object.assign(geometry, {
    drawn: 0, ids: new Uint32Array(capacity),
    snapshot: {
      ids: new Uint32Array(capacity), points: new Float32Array(capacity * 4),
      colors: new Float32Array(capacity * 4), roots: new Float32Array(capacity * 3),
      opacity: new Float32Array(capacity), profile: new Float32Array(capacity),
    },
  })
}

function marker(data: YearData, i: number, mode: ColorMode, comparison?: Comparison | null) {
  if (comparison) {
    const diff = comparison.delta[i]
    return { size: .26 + .74 * changeSize(diff), rgb: changeColor(diff) }
  }
  const buffer = data.buffer
  const offset = i * STRIDE
  const tonnes = buffer[offset + (mode === 'ets' ? F.ets : F.co2)]
  const size = .28 + .72 * Math.min(1, Math.sqrt(Math.max(0, tonnes) / 55000))
  return { size, rgb: co2ToColor(buffer, offset, mode) }
}

type Geometry = ReturnType<typeof createVesselGeometry>

const point = new THREE.Vector3()
const target = new THREE.Vector3()
const mix = THREE.MathUtils.lerp

// Capture the displayed pose, including any points that are still fading
// away. Reversing a filter can then bring them back from that same pose.
function capture(g: Geometry, count: number, clock: number) {
  const { instanceColor, instanceScale, startPoint, startColor, instanceRoot, profile } = g.attributes
  const s = g.snapshot
  const slots = new Map<number, number>()
  for (let j = 0; j < count; j++) {
    const f = sampleMarker(g, j, clock, point)
    const alpha = markerOpacity(g, j, f)
    s.opacity[j] = alpha
    if (alpha <= .001) continue
    const k = j * 4
    s.ids[j] = g.ids[j]
    point.toArray(s.points, k)
    s.points[k + 3] = mix(Math.abs(startPoint.getW(j)), Math.abs(instanceScale.getX(j)), f)
    s.colors[k] = mix(startColor.getX(j), instanceColor.getX(j), f)
    s.colors[k+1] = mix(startColor.getY(j), instanceColor.getY(j), f)
    s.colors[k+2] = mix(startColor.getZ(j), instanceColor.getZ(j), f)
    s.colors[k+3] = mix(startColor.getW(j), instanceColor.getW(j), f)
    const style = profile.getY(j)
    s.profile[j] = mix(profile.getX(j), style, f)
    if (style < 0) {
      // Spokes encode a particular pair. Never sweep a line across the
      // centre when a ship changes sectors or returns to the annual view.
      point.fromBufferAttribute(instanceRoot, j).toArray(s.roots, j * 3)
    } else {
      slots.set(g.ids[j], j)
    }
  }
  return slots
}

export function writeInstances(g: Geometry, frame: Frame, previous?: Frame | null, clock = 1) {
  const { data, fleet, mode, comparison, placement, leaders } = frame
  const { positions, roots, rings } = placement
  const { instancePosition, instanceColor, instanceScale, startPoint,
    startColor, instanceRoot, timing, profile } = g.attributes
  const { mapped } = fleet
  const oldCount = previous ? clock < 1 ? g.drawn : previous.fleet.mapped.length : 0
  if (mapped.length > MAX_VESSELS) throw new RangeError('Vessel capacity exceeded')
  const slots = capture(g, oldCount, clock)
  const s = g.snapshot
  const style = roots ? -mapped.length : rings
  const fields = overviewLayout(data).fields
  for (let j = 0; j < mapped.length; j++) {
    const i = mapped[j]
    const id = data.buffer[i * STRIDE + F.registry]
    // Seven-digit IMO and registry together identify a continuous mark.
    const key = Number(data.vessels[i].imo) * REGISTRIES.length + id
    g.ids[j] = key
    const { size, rgb } = marker(data, i, mode, comparison)
    target.fromArray(positions, i * 3)
    instancePosition.setXYZ(j, target.x, target.y, target.z)
    profile.setZ(j, id)
    instanceColor.setXYZW(j, ...rgb, leaders[i])
    instanceScale.setX(j, size)
    if (roots) instanceRoot.setXYZ(j, roots[i * 3], roots[i * 3 + 1], roots[i * 3 + 2])
    else instanceRoot.setXYZ(j, 0, 0, 0)

    const old = roots ? undefined : slots.get(key)
    const centre = placement.centre ?? fields[id].position
    const extent = placement.centre ? 17.7 : fields[id].radius
    const radius = Math.min(1, target.distanceTo(centre) / extent)
    const [begin, end] = previous ? markerWindow(previous, frame, radius, old === undefined) : [0, 1]
    if (old !== undefined) {
      const k = old * 4
      point.fromArray(s.points, k)
      startPoint.setXYZW(j, point.x, point.y, point.z, s.points[k + 3])
      startColor.setXYZW(j, s.colors[k], s.colors[k+1], s.colors[k+2], s.colors[k+3])
      profile.setXY(j, s.profile[old], style)
      timing.setXYZW(j, begin, end, s.opacity[old], curvature(point, target, centre))
      s.opacity[old] = 0
    } else {
      // New reports appear in place. Comparison tips grow from their own
      // inner anchors so the hairlines can remain attached throughout.
      if (roots && previous) target.fromArray(roots, i * 3)
      startPoint.setXYZW(j, target.x, target.y, target.z, previous ? -size : size)
      startColor.setXYZW(j, ...rgb, leaders[i])
      profile.setXY(j, style, style)
      timing.setXYZW(j, begin, end, previous ? 0 : 1, 0)
    }
  }

  let count = mapped.length
  if (previous) {
    // Keep outgoing reports past the picking range. On very rapid input,
    // retire the oldest remnants first, never a current report.
    for (let old = 0; old < oldCount && count < instancePosition.count; old++) {
      if (s.opacity[old] <= .001) continue
      const j = count++, k = old * 4
      g.ids[j] = s.ids[old]
      const id = s.ids[old] % REGISTRIES.length
      profile.setZ(j, id)
      point.fromArray(s.points, k)
      startPoint.setXYZW(j, point.x, point.y, point.z, s.points[k + 3])
      if (s.profile[old] < 0) {
        target.fromArray(s.roots, old * 3)
        instanceRoot.setXYZ(j, target.x, target.y, target.z)
        point.lerp(target, .68)
      }
      instancePosition.setXYZ(j, point.x, point.y, point.z)
      instanceScale.setX(j, -s.points[k + 3])
      instanceColor.setXYZW(j, s.colors[k], s.colors[k+1], s.colors[k+2], s.colors[k+3])
      startColor.setXYZW(j, s.colors[k], s.colors[k+1], s.colors[k+2], s.colors[k+3])
      profile.setXY(j, s.profile[old], s.profile[old])
      timing.setXYZW(j, 0, departureEnd(previous, frame, id), s.opacity[old], 0)
    }
  }

  for (const attr of Object.values(g.attributes)) {
    if (!(attr instanceof THREE.InstancedBufferAttribute)) continue
    attr.clearUpdateRanges()
    if (count) attr.addUpdateRange(0, count * attr.itemSize)
    attr.needsUpdate = true
  }
  g.drawn = count
  return count
}
