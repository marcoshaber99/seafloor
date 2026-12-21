varying vec2 chart;
varying vec3 eye;
varying vec3 sphereNormal;
varying vec3 east;

void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.);
  eye = -p.xyz;
  chart = uv;
  sphereNormal = normalMatrix * normal;
  east = normalMatrix * normalize(vec3(normal.z, 0., -normal.x) + vec3(1e-7, 0., 0.));
  gl_Position = projectionMatrix * p;
}
