import { GLOBE_RADIUS } from './constants'

export type View = { theta: number; phi: number; radius: number; zoom: number }
export const FLEET_IN_MS = 1060
export const FLEET_OUT_MS = 920

export function ease(t: number) {
  t = Math.max(0, Math.min(1, t))
  return t * t * t * (10 + t * (6 * t - 15))
}

// Stay north-up and take the short way around the seam, even after many turns.
export function planFlight(start: View, end: View, duration = 0) {
  const turn = end.theta - start.theta
  const theta = Math.atan2(Math.sin(turn), Math.cos(turn))
  const phi = end.phi - start.phi
  const arc = Math.hypot(theta * Math.sin((start.phi + end.phi) / 2), phi)
  // At close range a long turn takes the subject past the horizon. Gain a
  // little altitude as we leave, then come back down on the far side.
  const lift = Math.max(0, 285 - Math.max(start.radius, end.radius)) * ease((arc - .32) / 1.8)
  const ms = Math.max(duration, Math.min(1460, 280 + 720 * Math.sqrt(arc)))
  return { start, end, theta, phi, lift, ms }
}

export type Flight = ReturnType<typeof planFlight>

export function sampleFlight({ start, end, theta, phi, lift, ms }: Flight, elapsed: number, out: View) {
  const t = elapsed / ms
  // Centre on approach. Reverse the order on the way out so the viewer
  // can follow the same group back into its place on the globe.
  const phase = .2 * Math.max(-1, Math.min(1, (start.radius - end.radius) / 115))
  const lead = Math.max(phase, 0), lag = Math.max(-phase, 0)
  const orbit = ease((t - lag) / (1 - lead - lag))
  const dolly = ease((t - lead) / (1 - lead - lag))
  out.theta = start.theta + theta * orbit
  out.phi = start.phi + phi * orbit
  // Logarithmic altitude gives equal changes in apparent scale.
  const altitude = start.radius - GLOBE_RADIUS
  out.radius = GLOBE_RADIUS + altitude * ((end.radius - GLOBE_RADIUS) / altitude) ** dolly
    + lift * 4 * orbit * (1 - orbit)
  out.zoom = start.zoom + (end.zoom - start.zoom) * dolly
  return out
}
