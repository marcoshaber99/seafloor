varying vec2 radial;

void main() {
  float r = length(radial);
  vec2 dir = radial / max(r,.001);
  float sun = smoothstep(-.7,.92,dot(dir,vec2(-.68,.73)));
  float height = max(r-1.,0.);
  vec3 colour = vec3(.008,.014,.021);
  colour += vec3(.038,.061,.071) * exp(-height*4.) * (.35+.65*sun);
  colour += vec3(.057,.109,.137) * exp(-height*29.) * (.18+.82*sun);
  colour += vec3(.258,.393,.47) * exp(-height*294.) * (.18+.82*sun);
  float noise = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))) - .5;
  gl_FragColor = vec4(colour + noise * .006,1.);
}
