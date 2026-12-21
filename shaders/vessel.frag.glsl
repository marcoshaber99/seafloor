varying vec3 vColor;
varying float vTrail;
varying float vRadius;
varying float vOpacity;
varying float vFocus;
varying vec2 vOffset;

void main() {
  float r = length(vOffset) / vRadius;
  float aa = max(.08,.54*fwidth(r));
  if (vFocus > .5) {
    float halo = 1. - smoothstep(.26, .26+aa, abs(r - 8.5));
    float inner = 1. - smoothstep(3.-aa, 3.+aa, r);
    vec3 col = mix(vec3(.012,.035,.05), vColor, inner);
    gl_FragColor = vec4(mix(col,vec3(1.),halo), max(1.-smoothstep(4.,12.,r),halo)*vOpacity);
  } else {
    float core = 1. - smoothstep(.84-aa,.84+aa,r);
    float surround = 1. - smoothstep(.7,2.2,r);
    vec3 col = mix(vColor*.52, vColor, smoothstep(.0,.65,core));
    gl_FragColor = vec4(col, vOpacity * (.89*core + .1*surround));
  }
  if (vTrail > .01 && vOffset.x > 0. && vOffset.x < vTrail) {
    float weight = vFocus > .5 ? 1. : .45;
    float width = 1. - smoothstep(.0, vFocus > .5 ? 1.5 : .89, abs(vOffset.y));
    float opacity = width * weight * (1. - .74 * vOffset.x / vTrail) * vOpacity;
    if (opacity > gl_FragColor.a) gl_FragColor = vec4(vColor, opacity);
  }
}
