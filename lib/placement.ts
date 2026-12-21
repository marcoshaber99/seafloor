import { Vector3 } from 'three'
import { GLOBE_RADIUS } from './constants'
import type { ColorMode, Fleet, YearData } from './types'
import { changeSize, type Comparison } from './comparison'
import { overviewLayout, overviewPositions } from './overview'
export { overviewPositions, prepareOverview } from './overview'

const R = GLOBE_RADIUS + .5

export type Placement = {
  positions: Float32Array
  roots?: Float32Array
  centre: Vector3 | null
  rings: number
}

// The single-registry view is an ordered dot plot on the same sphere.
// Allocate complete rings in proportion to circumference. Individual ships
// retain their original row index, even when the displayed metric changes.
export function placeFleet(data: YearData, fleet: Fleet, order: Uint32Array, comparison?: Comparison | null,
  mode: ColorMode = 'co2'): Placement {
  if (fleet.registry === null || !fleet.mapped.length) {
    const complete = mode !== 'ets' && !comparison && fleet.count === data.vessels.length
    const positions = overviewPositions(data, complete ? undefined : order)
    return { positions, centre: null, rings: 0 }
  }

  const { fields, bearing: bearings } = overviewLayout(data)
  const { centre, east, north } = fields[fleet.registry]
  const point = new Vector3()
  if (comparison) return placeChanges(comparison, fleet, centre, east, north)
  const positions = new Float32Array(data.vessels.length * 3)
  const n = order.length
  const rings = Math.max(1, Math.round(Math.sqrt((n - 1) / Math.PI)))
  const radius = Math.min(17.6, 2.45 * rings)
  point.copy(centre).setLength(R).toArray(positions, order[0] * 3)
  let start = 1
  for (let ring = 1; ring <= rings; ring++) {
    const end = 1 + Math.round((n - 1) * ring * (ring + 1) / (rings * (rings + 1)))
    const distance = radius * ring / rings
    const height = Math.sqrt(R * R - distance * distance)
    const tier = order.slice(start, end).sort((a, b) => bearings[a] - bearings[b])
    for (let j = 0; j < tier.length; j++) {
      const angle = 2 * Math.PI * (j + .5 * (ring % 2)) / tier.length - Math.PI
      point.copy(centre).setLength(height)
        .addScaledVector(east, distance * Math.sin(angle))
        .addScaledVector(north, distance * Math.cos(angle))
        .toArray(positions, tier[j] * 3)
    }
    start = end
  }
  return { positions, centre, rings }
}

export const INNER_RADIUS = 6.1

// In each sector adjacent spokes have similar two-year mean emissions. The
// largest means lie near the middle of the arc, tapered towards both ends.
// The angle occupied by a sector is proportional to the number of ships.
function placeChanges({ delta, before }: Comparison, fleet: Fleet, centre: Vector3,
  east: Vector3, north: Vector3): Placement {
  const positions = new Float32Array(delta.length * 3)
  const roots = new Float32Array(positions.length)
  const point = new Vector3()
  const direction = new Vector3()
  const mean = (i: number) => before[i] + delta[i] / 2
  const sectors: number[][] = [[], [], []]
  for (const i of fleet.mapped) sectors[delta[i] > 0 ? 0 : delta[i] < 0 ? 2 : 1].push(i)
  let offset = 0
  for (const sector of sectors) {
    sector.sort((i, j) => mean(i) - mean(j) || i - j)
    for (let k = 0; k < sector.length; k++) {
      const i = sector[k]
      const slot = k % 2 ? sector.length - 1 - (k >> 1) : k >> 1
      const angle = 2 * Math.PI * (offset + slot + .5) / fleet.mapped.length
      direction.copy(east).multiplyScalar(Math.sin(angle)).addScaledVector(north, Math.cos(angle))
      const length = INNER_RADIUS + 11.6 * changeSize(delta[i])
      point.copy(centre).setLength(Math.sqrt(R * R - INNER_RADIUS * INNER_RADIUS))
        .addScaledVector(direction, INNER_RADIUS).toArray(roots, i * 3)
      point.copy(centre).setLength(Math.sqrt(R * R - length * length))
        .addScaledVector(direction, length).toArray(positions, i * 3)
    }
    offset += sector.length
  }
  return { positions, roots, centre, rings: 0 }
}
