import { useLayoutEffect, useRef, useState } from 'react'
import { invalidate } from '@react-three/fiber'

// Give the browser a chance to restore Three's resources in place. If it
// cannot, replace only the canvas once. Do not retry endlessly under pressure.
export function useGlobeContext() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [generation, setGeneration] = useState(0)
  const [lost, setLost] = useState(false)

  useLayoutEffect(() => {
    const node = canvas.current
    if (!node) return
    let timer: number | undefined
    function onLost(event: Event) {
      event.preventDefault()
      setLost(true)
      if (generation === 0) {
        window.clearTimeout(timer)
        timer = window.setTimeout(() => {
          setLost(false)
          setGeneration(1)
        }, 1200)
      }
    }
    function onRestored() {
      window.clearTimeout(timer)
      setLost(false)
      invalidate()
    }
    node.addEventListener('webglcontextlost', onLost)
    node.addEventListener('webglcontextrestored', onRestored)
    return () => {
      window.clearTimeout(timer)
      node.removeEventListener('webglcontextlost', onLost)
      node.removeEventListener('webglcontextrestored', onRestored)
    }
  }, [generation])

  function retry() {
    setLost(false)
    setGeneration(n => n + 1)
  }
  return { canvas, generation, lost, retry }
}
