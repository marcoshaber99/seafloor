import { Vector3 } from 'three'
import { GLOBE_RADIUS, REGISTRIES, BINARY_FIELDS as F, FIELDS_PER_VESSEL as STRIDE } from './constants'
import { overviewPositions } from './overview'
import type { Fleet, YearData } from './types'
import type { Comparison } from './comparison'

// Anchor annotations to the drawn group, including when a filter leaves only
// part of it. Averaging on the sphere also handles groups crossing ±180°.
export function registryGroups(data: YearData, fleet: Fleet, comparison?: Comparison | null, positions = overviewPositions(data)) {
  const groups = REGISTRIES.map(({ country, iso }, id) => ({
    id, country, iso, count: 0, inBoth: comparison ? 0 : null, centre: new Vector3(), radius: 0,
  }))
  const point = new Vector3()
  for (const i of fleet.mapped) {
    const row = i * STRIDE
    const group = groups[data.buffer[row + F.registry]]
    group.count++
    if (comparison && group.inBoth !== null &&
        comparison.base.buffer[comparison.priorIndex[i] * STRIDE + F.registry] === data.buffer[row + F.registry]) {
      group.inBoth++
    }
    group.centre.add(point.fromArray(positions, i * 3))
  }
  for (const group of groups) group.centre.setLength(GLOBE_RADIUS)
  // Use the rendered extent, independent of how the pipeline distributes markers.
  for (const i of fleet.mapped) {
    const row = i * STRIDE
    const group = groups[data.buffer[row + F.registry]]
    point.fromArray(positions, i * 3)
    group.radius = Math.max(group.radius, group.centre.distanceTo(point))
  }
  return groups.filter((g) => g.count).sort((a, b) => b.count - a.count)
}
