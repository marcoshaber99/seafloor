attribute vec3 instancePosition;
attribute vec3 instanceRoot;
attribute vec3 profile;
attribute vec4 timing;
varying float vTrail;
varying float vRadius;
attribute vec4 instanceColor;
attribute float instanceScale;
attribute vec4 startPoint;
attribute vec4 startColor;

uniform int uHoveredIndex;
uniform int uSelectedIndex;
uniform float uIntroScale;
uniform float uProgress;
uniform float uSpotlight;
uniform float uSelection;
uniform vec2 uPreview;
uniform vec2 uViewport;
varying vec3 vColor;
varying float vOpacity;
varying float vFocus;
varying vec2 vOffset;

float rankedSize(float rings, float size, float normal) {
  if (rings < 0.) {
    float balance = clamp(min(uViewport.x, uViewport.y) * .047 / sqrt(-rings), .62, 2.4);
    return (.95 + 1.65 * size) * balance;
  }
  if (rings < .5) return normal;
  float spacing = min(uViewport.x, uViewport.y) * .28 / max(7., rings);
  return min(1.65 + 4.5 * size, spacing * (.14 + .33 * size));
}

void main() {
  // Same clock and surface arc as sampleMarker in lib/marker-motion.ts.
  float t = smoothstep(timing.x, timing.y, uProgress);
  // Cross-fade tips a little ahead of their extension so that a change
  // of chart never leaves an empty frame in the middle.
  float fadeTime = profile.y < 0. ? (instanceScale > 0. ? t * (2. - t) : t * t) : t;
  float fade = mix(timing.z, step(0., instanceScale), fadeTime);
  if (fade <= .001) {
    gl_Position = vec4(0.,0.,2.,1.);
    return;
  }
  vec3 centre = instancePosition;
  if (t < 1.) {
    vec3 bend = cross(startPoint.xyz, centre) * (timing.w * t * (1. - t));
    centre = normalize(mix(startPoint.xyz, centre, t) + bend) * 100.5;
  }
  vec3 direction = cameraPosition - centre;
  float facing = dot(normalize(centre), normalize(direction));
  if (facing <= 0.) {
    gl_Position = vec4(0.,0.,2.,1.);
    return;
  }
  vec4 point = modelViewMatrix * vec4(centre, 1.);
  vec4 clip = projectionMatrix * point;
  bool focus = gl_InstanceID == uHoveredIndex || gl_InstanceID == uSelectedIndex;
  float nearWeight = 1. - smoothstep(25.,245.,-point.z);
  float small = smoothstep(360.,860.,min(uViewport.x,uViewport.y));
  float size = mix(abs(startPoint.w), abs(instanceScale), t);
  float normal = (.39 + 1.48 * size) * mix(.74,1.,small) * mix(1.,2.34,nearWeight);
  // Keep the warm cores legible as the local dot spacing foreshortens.
  float pitch = .53 * .5 * uViewport.y * projectionMatrix[1][1] / -point.z;
  normal = min(normal, max(.65 + .22 * size, pitch * (.32 + .115 * facing)));
  float radius = mix(rankedSize(profile.x,size,normal), rankedSize(profile.y,size,normal), t);
  float leader = mix(startColor.w, instanceColor.w, t);
  radius *= (1. + uSpotlight * leader * .14) * (.68 + .32 * fade);
  // A comparison point moves along its spoke, including while receding.
  float extent = focus ? 13. : radius * 2.2;
  vec2 offset = position.xy * extent;
  vec2 screen = offset;
  vTrail = 0.;
  if (profile.y < 0.) {
    vec4 root = projectionMatrix * modelViewMatrix * vec4(instanceRoot, 1.);
    vec2 axis = (root.xy / root.w - clip.xy / clip.w) * uViewport * .5;
    float len = length(axis);
    if (len > .01) {
      axis /= len;
      vTrail = len;
      offset.x += .5 * (1. + position.x) * vTrail;
      screen = axis * offset.x + vec2(-axis.y,axis.x) * offset.y;
    }
  }
  clip.xy += screen * 2. * clip.w / uViewport;
  gl_Position = clip;
  vFocus = focus ? 1. : 0.;
  vOffset = offset;
  vColor = mix(startColor.rgb, instanceColor.rgb, t);
  float opacity = mix(1.,.14,smoothstep(0.,1.,uSpotlight) * (1.-leader));
  if (profile.z != uPreview.x) opacity *= 1. - .68 * smoothstep(0.,1.,uPreview.y);
  opacity *= 1. - .7 * smoothstep(0.,1.,uSelection);
  vOpacity = (focus ? 1. : opacity) * smoothstep(.0,.2,facing) * uIntroScale * fade;
  vRadius = focus ? 1. : radius;
}
