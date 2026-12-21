import * as THREE from 'three'
import { GLOBE_RADIUS } from './constants'

const DEG2RAD = Math.PI / 180

export function latLngToVec3(
  lat: number,
  lng: number,
  radius: number,
  target?: THREE.Vector3,
): THREE.Vector3 {
  const phi = (90 - lat) * DEG2RAD
  const theta = (90 - lng) * DEG2RAD

  const x = radius * Math.sin(phi) * Math.cos(theta)
  const y = radius * Math.cos(phi)
  const z = radius * Math.sin(phi) * Math.sin(theta)

  if (target) {
    target.set(x, y, z)
    return target
  }

  return new THREE.Vector3(x, y, z)
}

// Equirectangular textures put Greenwich at u=.5. The vessel layer places it on +Z.
// SphereGeometry otherwise places u=.5 on +X.
export const EARTH_GEOMETRY: [number, number, number, number] = [GLOBE_RADIUS, 192, 128, -Math.PI / 2]
