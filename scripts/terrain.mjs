// Convert NASA Earth Observatory's two GEBCO grids into one signed height field.
// The GPU reads this as a scalar, not a colour. Only used for visual relief.
// See docs/data.md for the source, attribution and reproduction steps.
import { createHash } from 'node:crypto'
import sharp from 'sharp'

const width = 4096
const height = width / 2
const hashes = {
  bath: 'af0469a359f086ec667934829a22ae3e673babc59edd98c9be12e188e151dc52',
  elev: '1a4d9f6774d80b19eb0c37efd8fb3b9a36a974417c24a52e559c6645accb5965',
}

async function grid(key) {
  const name = 'gebco_08_rev_' + key + '_5400x2700.tif'
  const source = await Bun.file('data/raw/terrain/' + name).bytes()
  if (createHash('sha256').update(source).digest('hex') !== hashes[key]) {
    throw new Error('Unexpected GEBCO source file ' + name)
  }
  return sharp(source).greyscale().resize(width, height).raw().toBuffer()
}

const [land, ocean] = await Promise.all([grid('elev'), grid('bath')])
const field = Buffer.alloc(width * height)
for (let i = 0; i < field.length; i++) {
  // Sea level is 128. Apply a gentle power curve to retain lowland relief.
  const elevation = Math.pow(land[i] / 255, .72)
  const depth = 1 - ocean[i] / 255
  field[i] = Math.round(128 + 127 * elevation - 128 * depth)
}
const result = await sharp(field, { raw: { width, height, channels: 1 } })
  .webp({ quality: 85, effort: 5 })
  .toFile('public/textures/relief.webp')
console.log('Relief grid', result.width, result.height, result.size)
