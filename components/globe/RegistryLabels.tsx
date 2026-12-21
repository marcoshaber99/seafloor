import { useLayoutEffect, useMemo, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3 } from 'three'
import { GLOBE_RADIUS } from '@/lib/constants'
import { formatCount } from '@/lib/format'
import type { registryGroups } from '@/lib/registries'

type Labels = {
  groups: ReturnType<typeof registryGroups>
  layer: RefObject<SVGSVGElement | null>
}

export function RegistryLabels({ groups, layer, onFocusGroup, onPreview }: Labels & {
  onFocusGroup: (id: number) => void
  onPreview: (id: number | null) => void
}) {
  useLayoutEffect(() => () => onPreview(null), [groups, onPreview])
  return (
    <svg ref={layer} aria-label="Inferred registries" width="100%" height="100%"
      className="pointer-events-none absolute inset-0 select-none">
      {groups.filter(g => g.count >= 100).map(({ id, iso, country, count, inBoth, centre }) => {
        const side = centre.x < 0 ? -1 : 1
        const label = inBoth === null ? formatCount(count) + ' ships' : formatCount(inBoth) + ' in both'
        return (
          <g key={iso} opacity={0} aria-hidden="true" tabIndex={-1} role="button"
            aria-label={'Zoom to ' + country + ' registry, ' + label + (inBoth === null ? '' : ' years')}
            onPointerEnter={(event) => { if (event.pointerType === 'mouse') onPreview(id) }}
            onPointerLeave={() => onPreview(null)}
            onFocus={() => onPreview(id)}
            onBlur={() => onPreview(null)}
            onClick={(event) => {
              event.currentTarget.blur()
              onFocusGroup(id)
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return
              event.preventDefault()
              if (event.repeat) return
              event.currentTarget.blur()
              onFocusGroup(id)
            }}
            className="group cursor-pointer motion-safe:transition-opacity motion-safe:duration-300">
            <title>{inBoth === null ? 'Zoom to ' + country : formatCount(count) + ' ships in the later year · ' + formatCount(inBoth) + ' registered here in both years'} · Esc to return</title>
            <rect x={side > 0 ? 28 : -134} y={-3} width={106} height={39} fill="transparent" />
            <path d={'M0 0 l' + (side * 16) + ' 16 h' + (side * 14)}
              fill="none" stroke="#deeff5" strokeOpacity=".6" strokeWidth=".8" />
            <circle r="1.5" fill="#d0e6f0" />
            <text className="group-hover:fill-sky-200 group-focus-visible:fill-sky-200" textAnchor={side < 0 ? 'end' : 'start'} fill="#f3f8fa" x={side * 36} y={14}
              style={{ textShadow: '0 1px 4px #000' }} fontSize="12" fontWeight="500">
              {country}
              <tspan x={side * 36} dy="15" fontSize="10.5" fill="#bfd1d9" fontWeight="400" className="font-mono">
                {label}
              </tspan>
            </text>
          </g>
        )
      })}
    </svg>
  )
}

// Check every fleet for occlusion, but draw labels only for the largest
// groups, which are the leading entries of the count-sorted array.
export function ProjectLabels({ groups, layer }: Labels) {
  const invalidate = useThree((s) => s.invalidate)
  useLayoutEffect(() => invalidate(), [groups, invalidate])
  const points = useMemo(() => groups.map(() => ({
    screen: new Vector3(), radius: 0, facing: 0, labelX: 0, labelY: 0, shown: undefined as boolean | undefined,
  })), [groups])

  useFrame(({ size: { width, height }, camera }) => {
    const svg = layer.current
    if (!svg || !groups.length) return
    const distance = camera.position.length()
    const mobile = width < 768
    const active = (mobile ? height >= 570 : height >= 560) &&
      distance > 245 && camera.zoom < 1.4
    if (active) {
      camera.updateMatrixWorld()
      const focus = height * camera.projectionMatrix.elements[5] / 2
      for (let i = 0; i < groups.length; i++) {
        const { centre, radius } = groups[i]
        const p = points[i]
        const depth = -p.screen.copy(centre).applyMatrix4(camera.matrixWorldInverse).z
        p.facing = (centre.dot(camera.position) / GLOBE_RADIUS - GLOBE_RADIUS) / centre.distanceTo(camera.position)
        p.screen.applyMatrix4(camera.projectionMatrix)
        p.screen.x = (1 + p.screen.x) * width / 2
        p.screen.y = (1 - p.screen.y) * height / 2
        p.radius = radius * focus / depth
      }
    }

    let shown = 0
    for (let i = 0; i < groups.length; i++) {
      const node = svg.children[i]
      if (!node) break
      const group = groups[i]
      const p = points[i]
      const side = group.centre.x < 0 ? -1 : 1
      // The projected footprint flattens towards the horizon. Follow its
      // ellipse along the diagonal leader, so it still points at the edge.
      const dx = p.screen.x - width / 2, dy = p.screen.y - height / 2
      const along = (side * dx + dy) ** 2 / Math.max(1, 2 * (dx * dx + dy * dy))
      const edge = p.radius / Math.sqrt(2 * (1 + along * (1 / Math.max(.05, p.facing ** 2) - 1)))
      const x = p.screen.x + side * (edge + 4)
      const y = p.screen.y + edge + 4
      p.labelX = x + side * 85
      p.labelY = y + 16
      const clear = mobile
        ? p.labelY > 215 && p.labelY < height - 160
        : p.labelY > 90 && p.labelY < height - 108 &&
          !(p.labelX < 305 && p.labelY < 310) && !(p.labelX > width - 320 && p.labelY > height - 290)
      const fits = active && clear && shown < (mobile ? 2 : 3) && p.facing > .26 && group.count >= 100 &&
        p.labelX > 75 && p.labelX < width - 75
      const visible = fits && !points.some((other, j) => {
        if (j === i || other.facing <= 0) return false
        if (j < i && other.shown && Math.abs(other.labelX - p.labelX) < 150 &&
            Math.abs(other.labelY - p.labelY) < 46) return true
        return Math.abs(other.screen.x - p.labelX) < other.radius + 59 &&
          Math.abs(other.screen.y - p.labelY) < other.radius + 20
      })
      if (p.shown !== visible) {
        if (!visible && node === document.activeElement && node instanceof SVGElement) node.blur()
        node.setAttribute('opacity', visible ? '1' : '0')
        node.setAttribute('aria-hidden', String(!visible))
        node.setAttribute('tabindex', visible ? '0' : '-1')
        node.setAttribute('pointer-events', visible ? 'auto' : 'none')
      }
      p.shown = visible
      if (visible) {
        shown++
        node.setAttribute('transform', 'translate(' + x + ' ' + y + ')')
      }
    }
  })
  return null
}
