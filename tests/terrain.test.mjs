import { expect, test } from 'bun:test'
import sharp from 'sharp'

// Validate the files that ship to browsers. Source grids are only needed for a rebuild.
async function sampler(name) {
  const { data, info } = await sharp('public/textures/' + name).raw().toBuffer({ resolveWithObject: true })
  expect([info.width, info.height]).toEqual([4096, 2048])
  return (lat, lon) => {
    const x = Math.floor(info.width * (lon + 180) / 360)
    const y = Math.floor(info.height * (90 - lat) / 180)
    const offset = (y * info.width + x) * info.channels
    return data.subarray(offset, offset + info.channels)
  }
}

test('land, continental shelf, deep ocean and mountains are in the correct hemispheres', async () => {
  const height = await sampler('relief.webp')
  const mask = await sampler('boundaries.png')
  const plateau = height(30, 90)[0]
  const shelf = height(50, -8)[0]
  const atlantic = height(20, -40)[0]
  expect(plateau).toBeGreaterThan(210)
  expect(shelf).toBeGreaterThan(110)
  expect(atlantic).toBeLessThan(80)
  for (const [lat, lon] of [[30, 90], [52, 10], [-10, -70], [35.3, 33.2]]) {
    expect(mask(lat, lon)[0]).toBeGreaterThan(128)
  }
  for (const [lat, lon] of [[50, -8], [0, -160], [20, -40]]) {
    expect(mask(lat, lon)[0]).toBeLessThan(128)
  }
})

test('there is a political edge between Lisbon and Madrid, with land on both sides', async () => {
  const sample = await sampler('boundaries.png')
  const lisbon = sample(38.85, -9.1)
  const madrid = sample(40.4, -3.7)
  expect(lisbon[0]).toBeGreaterThan(128)
  expect(madrid[0]).toBeGreaterThan(128)
  expect([1, 2].some(c => (lisbon[c] - 127.5) * (madrid[c] - 127.5) < 0)).toBe(true)
})
