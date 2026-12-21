import { expect, test } from 'bun:test'
import { SphereGeometry, Vector3 } from 'three'
import { EARTH_GEOMETRY, latLngToVec3 } from '../lib/geo'
import { GLOBE_RADIUS } from '../lib/constants'

test('all equirectangular surface vertices match the latitude and longitude used for picking and camera targets', () => {
  const globe = new SphereGeometry(...EARTH_GEOMETRY)
  const { uv, position } = globe.attributes
  const p = new Vector3()
  let maxError = 0
  for (let i = 0; i < uv.count; i++) {
    const lat = uv.getY(i) * 180 - 90
    const lng = uv.getX(i) * 360 - 180
    maxError = Math.max(maxError, p.fromBufferAttribute(position, i).distanceTo(latLngToVec3(lat, lng, GLOBE_RADIUS)))
  }
  expect(maxError).toBeLessThan(0.00005)
  globe.dispose()
})
