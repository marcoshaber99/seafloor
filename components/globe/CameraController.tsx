'use client'

import { useRef, useEffect, useLayoutEffect } from 'react'
import { CameraControls, CameraControlsImpl } from '@react-three/drei/core/CameraControls'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '@/lib/store'
import { ease, FLEET_IN_MS, FLEET_OUT_MS, planFlight, sampleFlight, type Flight, type View } from '@/lib/flight'
import type { Placement } from '@/lib/placement'

const _vesselPos = new THREE.Vector3()
const _destination = new THREE.Spherical()
const AUTO_ROTATE_SPEED = (2 * Math.PI * 0.19) / 60
const MIN_DIST = 141
const MAX_DIST = 600

// With demand rendering the first frame after a pause includes the whole idle
// interval. Limit that step so a wheel or trackpad gesture stays responsive.
class GlobeControls extends CameraControlsImpl {
  override update(delta: number) {
    return super.update(Math.min(delta, .05))
  }
}

function aim(view: View, target: THREE.Vector3) {
  _destination.setFromVector3(target).makeSafe()
  view.theta = _destination.theta
  view.phi = _destination.phi
}

export function CameraController({ placement, back, paused }: { placement: Placement | null; back: () => void; paused: boolean }) {
  const controlsRef = useRef<CameraControls>(null)
  const invalidate = useThree((s) => s.invalidate)
  const camera = useThree((s) => s.camera)
  const autoRotate = useStore((s) => s.autoRotate) && !paused
  const spin = useRef(0)
  const flight = useRef<{ path: Flight; start: number; view: View } | null>(null)
  const overview = useRef<View | null>(null)
  const registry = useStore((s) => s.fleet?.registry ?? null)
  const selectedVessel = useStore((s) => s.selectedVessel ?? (
    s.fleet?.mapped.length === 1 ? s.fleet.mapped[0] : null
  ))
  const currentRegistry = useRef<number | null>(null)
  const following = useRef(false)

  useLayoutEffect(() => {
    const c = controlsRef.current
    if (!c || !placement) return
    const here = { theta: c.azimuthAngle, phi: c.polarAngle, radius: c.distance, zoom: camera.zoom }
    const target = { ...here }
    let duration = 0
    if (registry === null && overview.current) {
      Object.assign(target, overview.current)
      overview.current = null
      currentRegistry.current = null
      duration = FLEET_OUT_MS
    } else if (registry !== null && placement.centre && currentRegistry.current !== registry) {
      useStore.getState().setAutoRotate(false)
      overview.current ??= here
      currentRegistry.current = registry
      aim(target, placement.centre)
      target.radius = 175
      target.zoom = 1
      duration = FLEET_IN_MS
    }

    if (selectedVessel !== null) {
      _vesselPos.fromArray(placement.positions, selectedVessel * 3)
      if (_vesselPos.lengthSq()) {
        aim(target, _vesselPos)
        following.current = true
      } else if (!duration) {
        flight.current = null
        return
      }
    } else {
      const recenter = following.current && placement.centre
      following.current = false
      if (recenter) aim(target, recenter)
      else if (!duration) return
    }
    const path = planFlight(here, target, duration)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      c.azimuthAngle = here.theta + path.theta
      c.polarAngle = target.phi
      c.distance = target.radius
      void c.zoomTo(target.zoom, false)
      flight.current = null
    } else {
      flight.current = { path, start: performance.now(), view: { ...here } }
    }
    invalidate()
  }, [registry, placement, selectedVessel, camera, invalidate])

  useEffect(() => {
    const c = controlsRef.current
    if (!c) return
    c.mouseButtons.right = 0
    c.touches.two = CameraControlsImpl.ACTION.TOUCH_DOLLY
    c.touches.three = 0

    const takeControl = () => {
      flight.current = null
      spin.current = 0
      const state = useStore.getState()
      if (state.autoRotate) state.setAutoRotate(false)
    }
    const restore = (event: KeyboardEvent) => {
      if (registry === null || event.key !== 'Escape' || event.defaultPrevented ||
          (event.target as HTMLElement).closest?.('dialog, input, textarea') ||
          document.querySelector('[aria-expanded="true"]')) return
      if (useStore.getState().selectedVessel !== null) return
      takeControl()
      back()
    }
    window.addEventListener('keydown', restore)
    c.addEventListener('controlstart', takeControl)
    c.addEventListener('control', takeControl) // Wheel zoom has no controlstart.
    return () => {
      window.removeEventListener('keydown', restore)
      c.removeEventListener('controlstart', takeControl)
      c.removeEventListener('control', takeControl)
    }
  }, [back, registry])

  useLayoutEffect(() => {
    if (!autoRotate) spin.current = 0
    else invalidate()
  }, [autoRotate, invalidate])

  // Set controls before Drei's -1 update. Markers, labels and picking then
  // all use the same camera. Manual input can take over at any frame.
  useFrame((_, delta) => {
    const c = controlsRef.current
    if (!c) return
    const t = THREE.MathUtils.clamp((c.distance - MIN_DIST) / (MAX_DIST - MIN_DIST), 0, 1)
    c.azimuthRotateSpeed = c.polarRotateSpeed = THREE.MathUtils.lerp(.15, 1, t)
    const active = flight.current
    if (active) {
      const elapsed = performance.now() - active.start
      const { theta, phi, radius, zoom } = sampleFlight(active.path, elapsed, active.view)
      c.azimuthAngle = theta
      c.polarAngle = phi
      c.distance = radius
      if (zoom !== camera.zoom) void c.zoomTo(zoom, false)
      if (elapsed >= active.path.ms) flight.current = null
      invalidate()
    } else if (autoRotate) {
      const dt = Math.min(delta, .05)
      spin.current = Math.min(1, spin.current + dt / .36)
      c.azimuthAngle += AUTO_ROTATE_SPEED * dt * ease(spin.current)
      invalidate()
    }
  }, -2)

  return (
    <CameraControls
      impl={GlobeControls}
      ref={controlsRef}
      makeDefault
      minZoom={0.8}
      maxZoom={2}
      dollySpeed={0.54}
      smoothTime={0.26}
      draggingSmoothTime={0.075}
      onRest={() => {
        const c = controlsRef.current
        if (!c || flight.current) return
        const end = c.getSpherical(_destination, true).radius
        if (Math.abs(end - c.distance) <= .01) c.distance = end
      }}
      minDistance={MIN_DIST}
      maxDistance={MAX_DIST}
    />
  )
}
