import { useMemo, type RefObject } from 'react'
import { Vector3 } from 'three'
import { useFrame } from '@react-three/fiber'
import { GLOBE_RADIUS } from '@/lib/constants'
import { INNER_RADIUS } from '@/lib/placement'

// Project the annotation with the chart, letting it disappear when the
// perspective becomes too oblique to fit type inside its opening.
export function ChangeLabel({ centre, layer }: {
  centre: Vector3
  layer: RefObject<HTMLDivElement | null>
}) {
  const pos = useMemo(() => new Vector3(), [])
  useFrame(({ size, camera }) => {
    const node = layer.current
    if (!node) return
    camera.updateMatrixWorld()
    const depth = -pos.copy(centre).applyMatrix4(camera.matrixWorldInverse).z
    const facing = (centre.dot(camera.position) / GLOBE_RADIUS - GLOBE_RADIUS) / centre.distanceTo(camera.position)
    const radius = INNER_RADIUS * size.height * camera.projectionMatrix.elements[5] / (2 * depth)
    pos.applyMatrix4(camera.projectionMatrix)
    const x = (1 + pos.x) * size.width / 2
    const y = (1 - pos.y) * size.height / 2
    const scale = Math.min(1.3, radius / 98)
    const visible = facing > .91 && radius > 34 && x > radius && x < size.width - radius &&
      y > radius && y < size.height - radius
    node.style.setProperty('opacity', visible ? '1' : '0')
    if (visible) node.style.setProperty('transform', 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%) scale(' + scale + ')')
  })
  return null
}
