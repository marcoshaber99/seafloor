varying vec2 radial;
void main() {
  // Project the sphere's tangent cone into screen space, independent of aspect ratio.
  float d = length(cameraPosition);
  float slope = 100. / sqrt(max(d*d - 10000., .001));
  vec2 scale = vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * slope;
  radial = position.xy / scale;
  gl_Position = vec4(position.xy, .99999, 1.);
}
