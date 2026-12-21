import { expect, test } from 'bun:test'
import { Ray, Vector3 } from 'three'
import { pickMarker } from '../lib/picking'

test('picking rejects the back hemisphere, empty slots, off-axis misses and points behind the camera', () => {
  const ray = new Ray(new Vector3(0, 0, 300), new Vector3(0, 0, -1))
  const points = new Float32Array([0,0,-100, 1,0,100, 0.5,0,100, 0,0,100])
  expect(pickMarker(ray, points, 1, 2)).toBe(-1)
  expect(pickMarker(ray, points, 3, 0.25)).toBe(-1)
  expect(pickMarker(ray, points, 3, 2)).toBe(2)
  expect(pickMarker(ray, points, 4, 2)).toBe(3)
  ray.direction.negate()
  expect(pickMarker(ray, points, 4, 2)).toBe(-1)
})

test('the squared-distance picker agrees with the Three.js ray for multiple views', () => {
  const positions = new Float32Array(9000)
  const point = new Vector3()
  for (let i = 0; i < 3000; i++) {
    point.setFromSphericalCoords(100.5, Math.acos(1 - 2 * (i + 0.5) / 3000), 2.4 * i).toArray(positions, i * 3)
  }
  for (const distance of [120, 300, 600]) {
    for (let view = 0; view < 32; view++) {
      const eye = new Vector3().setFromSphericalCoords(distance, 0.15 + view * 0.087, view * 0.7)
      const ray = new Ray(eye, new Vector3(25, 16, -24).sub(eye).normalize())
      let threshold = 3, target = -1
      for (let i = 0; i < positions.length; i += 3) {
        point.fromArray(positions, i)
        if (eye.dot(point) <= point.lengthSq()) continue
        const d = ray.distanceToPoint(point)
        if (d < threshold) { threshold = d; target = i / 3 }
      }
      expect(pickMarker(ray, positions, positions.length / 3, 3)).toBe(target)
    }
  }
})
