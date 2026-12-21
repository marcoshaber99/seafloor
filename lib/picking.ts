import type { Ray } from 'three'

// Find the nearest visible centre inside the pointer's world-space tolerance.
// The instance index maps through fleet.mapped, including after a filter change.
export function pickMarker(ray: Ray, pos: Float32Array, count: number, radius: number) {
  const { origin, direction } = ray
  let best = -1
  let bestSq = radius * radius
  for (let i = 0; i < count; i++) {
    const j = i * 3
    const x = pos[j], y = pos[j + 1], z = pos[j + 2]
    const dx = origin.x - x, dy = origin.y - y, dz = origin.z - z
    if (dx * x + dy * y + dz * z <= 0) continue
    const projection = dx * direction.x + dy * direction.y + dz * direction.z
    if (projection >= 0) continue
    // Three.js ray directions are normalized.
    const d2 = dx * dx + dy * dy + dz * dz - projection * projection
    if (d2 < bestSq) {
      bestSq = d2
      best = i
    }
  }
  return best
}
