'use client'

import { useRef, useMemo, useLayoutEffect, useCallback } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '@/lib/store'
import { markerOpacity, motionDuration, sampleMarker } from '@/lib/marker-motion'
import { pickMarker } from '@/lib/picking'
import { GLOBE_RADIUS, MAX_VESSELS } from '@/lib/constants'
import { createVesselGeometry, writeInstances, type Frame } from '@/lib/instances'
import vertexShader from '@/shaders/vessel.vert.glsl'
import fragmentShader from '@/shaders/vessel.frag.glsl'

const _v = new THREE.Vector3()

function vesselRaycast(
  this: THREE.InstancedMesh,
  raycaster: THREE.Raycaster,
  intersects: THREE.Intersection[],
  height: number,
  count: number,
  progress: number,
  scratch: Float32Array,
) {
  const posAttr = this.geometry.getAttribute(
    'instancePosition',
  ) as THREE.InstancedBufferAttribute | undefined
  if (!posAttr) return

  let pos = posAttr.array as Float32Array
  // Only calculate intermediate CPU positions on pointer events. Outgoing
  // reports in the tail of the buffer never participate in picking.
  if (progress < 1) {
    for (let i = 0; i < count; i++) {
      const t = sampleMarker(this.geometry, i, progress, _v)
      // A zero vector fails the visible-hemisphere test in pickMarker.
      if (markerOpacity(this.geometry, i, t) < .22) _v.set(0, 0, 0)
      _v.toArray(scratch, i * 3)
    }
    pos = scratch
  }
  const { ray } = raycaster
  const camPos = ray.origin

  // Convert the target radius from CSS pixels to world units at the near surface.
  const pixels = height < 700 ? 10 : 7
  const depth = camPos.length() - GLOBE_RADIUS
  const threshold = (2 * pixels * depth) / (height * raycaster.camera.projectionMatrix.elements[5])

  const bestIdx = pickMarker(ray, pos, count, threshold)

  if (bestIdx !== -1) {
    _v.set(pos[bestIdx * 3], pos[bestIdx * 3 + 1], pos[bestIdx * 3 + 2])
    const point = new THREE.Vector3()
    ray.closestPointToPoint(_v, point)

    intersects.push({
      distance: camPos.distanceTo(point),
      point,
      object: this,
      face: null,
      faceIndex: undefined,
      instanceId: bestIdx,
    } as THREE.Intersection)
  }
}

export function VesselLayer({ frame, spotlight, preview }: {
  frame: Frame | null
  spotlight: boolean
  preview: number | null
}) {
  const prior = useRef<Frame | null>(null)
  const start = useRef(0)
  const duration = useRef(1)
  const scratch = useMemo(() => new Float32Array(MAX_VESSELS * 3), [])
  const meshRef = useRef<THREE.InstancedMesh>(null!)
  const materialRef = useRef<THREE.ShaderMaterial>(null!)
  const prevHoveredRef = useRef(-1)
  const { data, fleet } = frame ?? {}
  const selectedVessel = useStore((s) => s.selectedVessel)
  const geometry = useMemo(() => createVesselGeometry(), [])

  const invalidate = useThree((s) => s.invalidate)
  const get = useThree((s) => s.get)

  const uniforms = useMemo(
    () => ({
      uViewport: { value: new THREE.Vector2(1, 1) },
      uIntroScale: { value: matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0 },
      uProgress: { value: 1 },
      uSpotlight: { value: 0 },
      uSelection: { value: 0 },
      uPreview: { value: new THREE.Vector2(-1, 0) },
      uSelectedIndex: { value: -1 },
      uHoveredIndex: { value: -1 },
    }),
    [],
  )

  useLayoutEffect(() => {
    const mesh = meshRef.current
    const u = materialRef.current.uniforms
    if (!frame) {
      mesh.count = 0
      prior.current = null
      return
    }
    const { fleet } = frame
    const previous = matchMedia('(prefers-reduced-motion: reduce)').matches ? null : prior.current
    mesh.raycast = (ray, hits) => vesselRaycast.call(mesh, ray, hits, get().size.height,
      fleet.mapped.length, u.uProgress.value, scratch)
    mesh.count = writeInstances(geometry, frame, previous, u.uProgress.value)
    duration.current = previous ? motionDuration(previous, frame) : 1
    u.uProgress.value = previous ? 0 : 1
    start.current = performance.now()
    prior.current = frame
    invalidate()
  }, [frame, get, geometry, invalidate, scratch])

  useLayoutEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      materialRef.current.uniforms.uSpotlight.value = Number(spotlight)
    }
    invalidate()
  }, [spotlight, invalidate])

  useLayoutEffect(() => {
    const active = materialRef.current.uniforms.uPreview.value
    // Keep the previous ID until its fade has finished.
    if (preview !== null) active.x = preview
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) active.y = Number(preview !== null)
    invalidate()
  }, [preview, invalidate])

  useLayoutEffect(() => {
    // -1 shows the whole fleet. An unmapped selection (-2) dims every marker.
    const index = selectedVessel === null ? -1 : (fleet?.mapped.indexOf(selectedVessel) ?? -1)
    const u = materialRef.current.uniforms
    u.uSelectedIndex.value = selectedVessel !== null && index < 0 ? -2 : index
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      u.uSelection.value = Number(selectedVessel !== null)
    }
    invalidate()
    prevHoveredRef.current = -1
    materialRef.current.uniforms.uHoveredIndex.value = -1
  }, [fleet, selectedVessel, invalidate])

  const handlePointerMove = useCallback((e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    const idx = e.buttons ? -1 : (e.instanceId ?? -1)
    if (idx === prevHoveredRef.current) return
    prevHoveredRef.current = idx
    materialRef.current.uniforms.uHoveredIndex.value = idx
    useStore.getState().setHovered(fleet?.mapped[idx] ?? -1)
    invalidate()
  }, [fleet, invalidate])

  const handleClick = useCallback((e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    const i = fleet?.mapped[e.instanceId ?? -1]
    if (i !== undefined && data && e.delta < 5) {
      useStore.getState().setSelectedVessel(i)
    }
  }, [data, fleet])

  const handlePointerOut = useCallback(() => {
    prevHoveredRef.current = -1
    if (materialRef.current) {
      materialRef.current.uniforms.uHoveredIndex.value = -1
    }
    useStore.getState().setHovered(-1)
    invalidate()
  }, [invalidate])

  useFrame(({ clock, size, camera, pointer }, delta) => {
    if (!materialRef.current) return
    const u = materialRef.current.uniforms
    u.uViewport.value.set(size.width, size.height)
    const active = u.uPreview.value
    // Keep the surroundings dim while the preview becomes a close-up.
    // Otherwise the other countries flash back to full brightness on click.
    const hold = active.x === fleet?.registry && u.uProgress.value < .4
    if (!hold && active.y !== Number(preview !== null)) {
      active.y = THREE.MathUtils.clamp(active.y + (preview === null ? -1 : 1) * Math.min(.05, delta) * 5, 0, 1)
      invalidate()
    }
    if (u.uProgress.value < 1) {
      const t = Math.min(1, (performance.now() - start.current) / duration.current)
      u.uProgress.value = t
      if (t < 1) invalidate()
      else meshRef.current.count = fleet?.mapped.length ?? 0
    }
    if (u.uSelection.value !== Number(selectedVessel !== null)) {
      u.uSelection.value = THREE.MathUtils.clamp(
        u.uSelection.value + (selectedVessel === null ? -1 : 1) * Math.min(.05, delta) * 5, 0, 1)
      invalidate()
    }
    if (u.uSpotlight.value !== Number(spotlight)) {
      u.uSpotlight.value = THREE.MathUtils.clamp(
        u.uSpotlight.value + (spotlight ? 1 : -1) * Math.min(.05, delta) * 3.8, 0, 1)
      invalidate()
    }
    // The pointer can be stationary while the camera zooms or orbits.
    if (prevHoveredRef.current >= 0) {
      sampleMarker(geometry, prevHoveredRef.current, u.uProgress.value, _v)
      _v.project(camera)
      const dx = (_v.x - pointer.x) * size.width / 2
      const dy = (_v.y - pointer.y) * size.height / 2
      if (dx * dx + dy * dy > 12 * 12) handlePointerOut()
    }
    if (u.uIntroScale.value < 1) {
      u.uIntroScale.value = Math.min(1, clock.elapsedTime / .75)
      invalidate()
    }
  })

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, undefined, MAX_VESSELS * 2]}
      frustumCulled={false}
      onPointerMove={handlePointerMove}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    >
      <shaderMaterial
        ref={materialRef}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </instancedMesh>
  )
}
