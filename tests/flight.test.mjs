import { test, expect } from 'bun:test'
import { planFlight, sampleFlight, FLEET_IN_MS, FLEET_OUT_MS } from '../lib/flight'

const home = { theta: -.47, phi: 1.1, radius: 336, zoom: 1.4 }
const port = { theta: -.17, phi: 1.46, radius: 175, zoom: 1 }
const at = (flight, fraction) => sampleFlight(flight, flight.ms * fraction, {})

test('approach centres before filling the screen and reverses to the saved view including zoom', () => {
  const approach = planFlight(home, port, FLEET_IN_MS)
  const back = planFlight(port, home, FLEET_OUT_MS)
  expect(at(approach, .2).theta).toBeGreaterThan(home.theta)
  expect(at(approach, .2).radius).toBe(home.radius)
  expect(at(approach, .8).phi).toBeCloseTo(port.phi, 10)
  expect(at(approach, .8).radius).toBeGreaterThan(port.radius)
  for (const t of [0, .1, .2, .5, .8, .97, 1]) {
    const a = at(approach, t), b = at(back, 1 - t)
    for (const k of Object.keys(home)) expect(a[k]).toBeCloseTo(b[k], 10)
  }
  expect(at(back, 1.2).zoom).toBe(home.zoom)
  expect(at(back, 1.2).radius).toBeCloseTo(home.radius, 10)
})

test('camera crosses the date line by the short arc and can change course from the displayed pose', () => {
  const start = { ...port, theta: 9 * Math.PI - .08 }
  const trip = planFlight(start, { ...port, theta: -Math.PI + .08 })
  expect(trip.theta).toBeCloseTo(.16, 10)
  expect(trip.lift).toBe(0)
  const live = at(trip, .37)
  const redirect = planFlight(live, { ...port, theta: 0 })
  expect(at(redirect, 0)).toEqual(live)
  expect(at(redirect, .5).radius).toBeGreaterThan(port.radius)
  expect(at(redirect, 1).radius).toBe(port.radius)
  expect(redirect.ms).toBeGreaterThan(trip.ms)
  expect(Math.sin(at(redirect, 1).theta)).toBeCloseTo(0, 10)
})

test('Drei controls hold the end pose without a damping tail at different refresh rates', async () => {
  const { CameraControlsImpl } = await import('@react-three/drei/core/CameraControls')
  const THREE = await import('three')
  CameraControlsImpl.install({ THREE })
  // No DOM is attached in this test. CameraControls allocates an empty
  // rectangle for its optional pointer handler during construction.
  const rect = globalThis.DOMRect
  globalThis.DOMRect ??= class {}
  try {
    for (const hz of [30, 60, 120]) {
      const camera = new THREE.PerspectiveCamera()
      camera.position.setFromSphericalCoords(home.radius, home.phi, home.theta)
      camera.zoom = home.zoom
      const controls = new CameraControlsImpl(camera)
      for (const path of [planFlight(home, port, FLEET_IN_MS), planFlight(port, home, FLEET_OUT_MS)]) {
        const frames = Math.ceil(path.ms * hz / 1000)
        for (let i = 0; i <= frames; i++) {
          const pose = sampleFlight(path, i * 1000 / hz, {})
          controls.azimuthAngle = pose.theta
          controls.polarAngle = pose.phi
          controls.distance = pose.radius
          if (pose.zoom !== camera.zoom) void controls.zoomTo(pose.zoom, false)
          controls.update(1 / hz)
        }
        expect(controls.update(1 / hz)).toBe(false)
        expect(camera.position.length()).toBeCloseTo(path.end.radius, 8)
        expect(camera.zoom).toBeCloseTo(path.end.zoom, 8)
        expect(controls.azimuthAngle).toBeCloseTo(path.end.theta, 8)
        expect(controls.polarAngle).toBeCloseTo(path.end.phi, 8)
      }
    }
  } finally {
    if (!rect) delete globalThis.DOMRect
  }
})
