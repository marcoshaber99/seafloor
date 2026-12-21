import { Vector3, type BufferGeometry } from 'three'
import { GLOBE_RADIUS } from './constants'
import { FLEET_IN_MS, FLEET_OUT_MS } from './flight'
import type { Frame } from './instances'

const R = GLOBE_RADIUS + .5

export function motionDuration(from: Frame, to: Frame) {
  if (from.fleet.registry === null && to.fleet.registry !== null) return FLEET_IN_MS
  if (from.fleet.registry !== null && to.fleet.registry === null) return FLEET_OUT_MS
  if (to.placement.roots || from.placement.roots) return 840
  if (from.data !== to.data || !!from.comparison !== !!to.comparison) return 800
  if (from.placement.positions === to.placement.positions) return 350
  return 560
}

// A marker's own window within the shared clock, in fractions of the trip.
// Outgoing points clear space first. The inner ranks settle before the rim.
export function markerWindow(from: Frame, to: Frame, radius: number, arrival: boolean) {
  const opening = from.fleet.registry === null && to.fleet.registry !== null
  const returning = from.fleet.registry !== null && to.fleet.registry === null
  if (to.placement.roots) return [(opening ? .15 : .07) + .11 * radius, .88 + .12 * radius]
  if (arrival) {
    if (from.placement.roots) return [.06 + .15 * radius, .68 + .18 * radius]
    if (returning) return [.32 + .12 * radius, .85 + .15 * radius]
    return [.06 + .32 * radius, .7 + .30 * radius]
  }
  if (opening) return [.16 + .17 * radius, .84 + .16 * radius]
  if (returning) return [.16 * (1 - radius), .84 - .17 * radius]
  return [.34 * radius, .66 + .34 * radius]
}

export function departureEnd(from: Frame, to: Frame, registry: number) {
  if (from.placement.roots) return .72
  if (to.placement.roots && registry === to.fleet.registry) return .65
  return from.fleet.registry === null && to.fleet.registry !== null ? .4 : .62
}

// A shallow tangent arc keeps dots that change bearing out of the dense
// centre. Straight radial moves and stationary markers have no curvature.
export function curvature(a: Vector3, b: Vector3, centre: Vector3) {
  const x = a.y * b.z - a.z * b.y
  const y = a.z * b.x - a.x * b.z
  const z = a.x * b.y - a.y * b.x
  const signedArea = (x * centre.x + y * centre.y + z * centre.z) / GLOBE_RADIUS
  const scale = Math.max(1, a.distanceToSquared(centre) + b.distanceToSquared(centre))
  return Math.max(-1, Math.min(1, -2 * signedArea / scale)) / R
}

const end = new Vector3()
const normal = new Vector3()

// Mirror the vertex shader only when picking or interrupting a move.
// Return eased progress too, so fades, colour and size use the same instant.
export function sampleMarker(geometry: BufferGeometry, j: number, clock: number, point: Vector3) {
  const { timing, startPoint, instancePosition } = geometry.attributes
  if (clock >= 1) {
    point.fromBufferAttribute(instancePosition, j)
    return 1
  }
  const start = timing.getX(j)
  const t = Math.max(0, Math.min(1, (clock - start) / (timing.getY(j) - start)))
  const f = t * t * (3 - 2 * t)
  point.fromBufferAttribute(startPoint, j)
  end.fromBufferAttribute(instancePosition, j)
  const bend = timing.getW(j)
  if (bend) normal.crossVectors(point, end)
  point.lerp(end, f)
  if (bend) point.addScaledVector(normal, bend * f * (1 - f))
  point.setLength(R)
  return f
}

export function markerOpacity(geometry: BufferGeometry, j: number, f: number) {
  const { timing, instanceScale, profile } = geometry.attributes
  const alpha = timing.getZ(j)
  const entering = instanceScale.getX(j) > 0
  if (profile.getY(j) < 0) f = entering ? f * (2 - f) : f * f
  return alpha + (Number(entering) - alpha) * f
}
