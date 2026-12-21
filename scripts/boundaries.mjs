// Bake vector edges into a small signed distance field. The surface shader can
// then choose its own line width in screen pixels, independent of the zoom.
import { createHash } from 'node:crypto'
import sharp from 'sharp'

const width = 4096, height = width / 2
const bytes = await Bun.file('data/raw/terrain/ne_50m_admin_0_countries.geojson').bytes()
if (createHash('sha256').update(bytes).digest('hex') !== '3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb') {
  throw new Error('Unexpected Natural Earth boundary source')
}
const { features } = JSON.parse(new TextDecoder().decode(bytes))
const edges = new Map()
const neighbours = features.map(() => new Set())
const regions = new Uint16Array(width * height)
const project = ([lon, lat]) => [width * (lon + 180) / 360, height * (90 - lat) / 180]

// Use an even-odd scanline fill for each polygon, including holes. Coincident
// segments shared by two polygons are land borders. The rest are coastlines.
for (const [id, { geometry }] of features.entries()) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  for (const polygon of polygons) {
    const rows = new Map()
    for (const ring of polygon) {
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i-1], b = ring[i]
        const [x,y] = project(a), [X,Y] = project(b)
        for (let row = Math.ceil(Math.min(y,Y) - .5); row + .5 < Math.max(y,Y); row++) {
          if (!rows.has(row)) rows.set(row, [])
          rows.get(row).push(x + (X-x)*(row+.5-y)/(Y-y))
        }
        // Ignore the cut through the map at ±180 degrees and the polar closure.
        if (x === X && (x === 0 || x === width) || y === Y && y === height) continue
        const key = x < X || x === X && y < Y ? a + '/' + b : b + '/' + a
        const edge = edges.get(key)
        if (!edge) edges.set(key, { x,y,X,Y,id,border: false })
        else if (edge.id !== id) {
          edge.border = true
          neighbours[id].add(edge.id)
          neighbours[edge.id].add(id)
        }
      }
    }
    for (const [row, xs] of rows) {
      xs.sort((a,b) => a-b)
      for (let i = 0; i < xs.length; i+=2) {
        regions.fill(id+1, row*width+Math.ceil(xs[i]-.5), row*width+Math.ceil(xs[i+1]-.5))
      }
    }
  }
}

// Four region colours give us two independent signs. Along each interior
// border at least one sign changes, so bilinear interpolation recovers the edge.
const codes = new Map()
const remaining = new Set(neighbours.keys())
const taken = (id) => new Set([...neighbours[id]].filter(i => codes.has(i)).map(i => codes.get(i)))
while (remaining.size) {
  const score = (i) => 1000*taken(i).size + neighbours[i].size
  let next = remaining.values().next().value
  for (const id of remaining) if (score(id) > score(next)) next = id
  const used = taken(next)
  const code = [0,1,2,3].find(c => !used.has(c))
  if (code === undefined) throw new Error('Colour conflict at ' + features[next].properties.ADMIN)
  codes.set(next,code)
  remaining.delete(next)
}

// Point-to-segment distance in texels, clipped to a short band either side.
const band = 1.5
const scale = 127.5 / band
const coast = new Float32Array(regions.length).fill(band)
const border = new Float32Array(regions.length).fill(band)
for (const edge of edges.values()) {
  const { x,y,X,Y } = edge
  const dx = X-x, dy = Y-y
  const len2 = dx*dx + dy*dy
  if (!len2) continue
  const field = edge.border ? border : coast
  for (let j = Math.max(0,Math.floor(Math.min(y,Y))-3); j <= Math.min(height-1,Math.max(y,Y)+3); j++) {
    for (let i = Math.floor(Math.min(x,X))-3; i <= Math.max(x,X)+3; i++) {
      const px = i+.5-x, py = j+.5-y
      const t = Math.max(0,Math.min(1,(px*dx+py*dy)/len2))
      const distance = Math.sqrt((px-t*dx)**2 + (py-t*dy)**2)
      const idx = j*width + (i+width)%width
      field[idx] = Math.min(field[idx],distance)
    }
  }
}

const field = Buffer.alloc(regions.length*3)
for (let i=0; i<regions.length; i++) {
  const code = codes.get(regions[i]-1) ?? 0
  field[3*i] = Math.round(127.5 + (regions[i] ? scale : -scale)*coast[i])
  field[3*i+1] = Math.round(127.5 + (code & 1 ? scale : -scale)*border[i])
  field[3*i+2] = Math.round(127.5 + (code & 2 ? scale : -scale)*border[i])
}
const result = await sharp(field, { raw: {width,height,channels:3} })
  .png({palette:true,colours:256,dither:0,compressionLevel:9})
  .toFile('public/textures/boundaries.png')
console.log('Boundary grid', result.width, result.height, result.size)
