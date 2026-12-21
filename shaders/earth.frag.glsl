uniform sampler2D geography;
uniform float uRanked;
uniform sampler2D elevation;
varying vec2 chart;
varying vec3 eye;
varying vec3 sphereNormal;
varying vec3 east;

// Display-referred colour. Heights cross sea level at code 128.
// Sample symmetrically at the visible scale so the slopes survive minification.
vec3 reliefNormal(vec3 n, float strength) {
  vec2 texel = vec2(1./4096., 1./2048.);
  vec2 delta = max(texel, .68 * fwidth(chart));
  float e = texture2D(elevation, chart + vec2(delta.x,0.)).r
          - texture2D(elevation, chart - vec2(delta.x,0.)).r;
  float north = texture2D(elevation, chart + vec2(0.,delta.y)).r
              - texture2D(elevation, chart - vec2(0.,delta.y)).r;
  vec3 tangent = normalize(east);
  vec2 slope = vec2(e,north) * sqrt(texel/delta);
  return normalize(n - strength * (slope.x*tangent + slope.y*cross(n,tangent)));
}

float graticule(float facing) {
  vec2 cell = (chart - .5) * vec2(24.,12.);
  vec2 span = max(fwidth(cell), vec2(.0001));
  vec2 d = abs(fract(cell + .5)-.5) / span;
  float line = 1. - smoothstep(.0,.89,min(d.x,d.y));
  float major = 1. - smoothstep(.0,1.16,abs(cell.y)/span.y);
  float crosshair = (1.-smoothstep(1.6,3.8,max(d.x,d.y))) * line;
  // Short five-degree graduations along the equator.
  float tickX = abs(fract(cell.x*3.+.5)-.5)/(span.x*3.);
  float tick = (1.-smoothstep(0.,1.,tickX))*(1.-smoothstep(2.,4.,abs(cell.y)/span.y));
  return (.112*line + .145*major + .185*crosshair + .19*tick)
    * smoothstep(.07,.46,facing) * (1.-smoothstep(.06,.32,span.x));
}

void main() {
  vec3 n = normalize(sphereNormal);
  vec3 v = normalize(eye);
  float facing = clamp(dot(n,v),0.,1.);
  float rim = 1. - facing;
  vec3 mapData = texture2D(geography, chart).rgb;
  float raw = texture2D(elevation, chart).r;
  float level = (raw - 128./255.)*2.;
  float depth = max(-level,0.);
  float altitude = max(level,0.);
  // Red is signed distance to the coast. At least one of green / blue
  // changes sign at each country border. Divide by the local pixel footprint.
  vec3 sd = mapData - .5;
  vec3 pixel = clamp(fwidth(sd), vec3(.012), vec3(.65));
  float land = smoothstep(-.6*pixel.r,.6*pixel.r,sd.r);
  vec3 line = (1.-smoothstep(vec3(.05),vec3(1.13),abs(sd)/pixel))
            * (1.-smoothstep(vec3(.19),vec3(.49),abs(sd)));
  vec3 light = normalize(vec3(-.72,.8,.42));
  vec3 halfVector = normalize(light + v);
  float incidence = dot(n,light);
  float day = smoothstep(-.44, .96, incidence);
  float slopeWeight = smoothstep(.035,.38,facing);
  vec3 terrain = reliefNormal(n, mix(8.,8.5,land)*slopeWeight);
  float relief = clamp(dot(terrain,light) - incidence,-.8,.8);

  // A diffuse mineral surface. Side-light and a wider sample pick out ridges and valleys.
  float localMean = texture2D(elevation,chart,2.).r;
  float ridge = clamp((raw-localMean)*6.,-.42,.42);
  vec3 rock = mix(vec3(.055,.075,.096),vec3(.312,.348,.364),day);
  rock += vec3(.92,.96,1.) * (.208*altitude + .25*relief + .215*ridge) * (.31+.69*day);
  rock += vec3(.072,.070,.062) * pow(max(0.,dot(terrain,halfVector)), 23.);

  // Preserve the shelf, slope and abyssal basins under a broad surface reflection.
  float shelf = 1.-smoothstep(.02,.42,depth);
  float basin = 1.-smoothstep(.27,.88,depth);
  vec3 water = vec3(.008,.019,.034) + vec3(.028,.070,.083)*basin;
  water += vec3(.034,.083,.086)*shelf;
  water += vec3(.66,.93,1.) * (.106*relief + .125*ridge) * slopeWeight;
  water *= .51+.59*day;
  float glint = max(0.,dot(n,halfVector));
  water += vec3(.066,.095,.104) * pow(glint,13.);
  water += vec3(.063,.082,.084) * pow(glint,72.);
  // A thin coastline fades into a quieter inland border.
  float coast = line.r;
  float border = max(line.g, line.b) * smoothstep(.01,.22,sd.r);
  vec3 ink = mix(water,rock,land);
  ink += vec3(.29,.39,.45) * (.76*coast + .34*border) * (.49+.51*day) * slopeWeight;
  ink += vec3(.46,.61,.66) * graticule(facing) * mix(1.,.34,land);

  // The grazing light is brightest on the sunward arc and nearly gone on the far edge.
  float sun = smoothstep(-.73,.95,incidence);
  ink *= 1. - .58*rim*rim;
  ink += vec3(.103,.211,.27)*pow(rim,3.6)*(.32+.68*sun);
  ink += vec3(.48,.65,.733)*pow(rim,16.)*(.25+.75*sun);
  ink *= 1. - .62 * smoothstep(0.,1.,uRanked);
  float dither = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))) - .5;
  gl_FragColor = vec4(ink + dither*(.006 + .016*land*day), 1.);
}
