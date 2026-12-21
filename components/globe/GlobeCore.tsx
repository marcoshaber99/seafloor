'use client'

import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { RedFormat, RepeatWrapping, TextureLoader, type ShaderMaterial } from 'three'
import { EARTH_GEOMETRY } from '@/lib/geo'
import surfaceVertex from '@/shaders/earth.vert.glsl'
import surfaceFragment from '@/shaders/earth.frag.glsl'
import horizonVertex from '@/shaders/horizon.vert.glsl'
import horizonFragment from '@/shaders/horizon.frag.glsl'

const relief = '/textures/relief.webp'

class ChartLoader extends TextureLoader {
  override load(...args: Parameters<TextureLoader['load']>) {
    const texture = super.load(...args)
    texture.wrapS = RepeatWrapping
    // A single-channel 4096 × 2048 height field uses the same storage as 2048 × 1024 RGBA.
    if (args[0] === relief) texture.format = RedFormat
    return texture
  }
}

export function GlobeCore({ ranked }: { ranked: boolean }) {
  const surface = useRef<ShaderMaterial>(null!)
  const invalidate = useThree((s) => s.invalidate)
  const [geography, elevation] = useLoader(ChartLoader, [
    '/textures/boundaries.png', relief,
  ])
  const uniforms = useMemo(() => ({
    geography: { value: geography }, elevation: { value: elevation }, uRanked: { value: 0 },
  }), [geography, elevation])

  useLayoutEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      surface.current.uniforms.uRanked.value = Number(ranked)
    }
    invalidate()
  }, [ranked, invalidate])
  useFrame((_, delta) => {
    const level = surface.current.uniforms.uRanked
    if (level.value === Number(ranked)) return
    level.value = Math.max(0, Math.min(1, level.value + (ranked ? 1 : -1) * Math.min(.05, delta) * 1.6))
    invalidate()
  })

  return <>
    {/* Draw sky last among opaque objects so the depth buffer rejects the globe interior. */}
    <mesh renderOrder={1} frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial vertexShader={horizonVertex} fragmentShader={horizonFragment}
        depthWrite={false} />
    </mesh>
    <mesh>
      <sphereGeometry args={EARTH_GEOMETRY} />
      <shaderMaterial ref={surface} uniforms={uniforms} vertexShader={surfaceVertex} fragmentShader={surfaceFragment} />
    </mesh>
  </>
}
