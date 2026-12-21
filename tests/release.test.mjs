import { expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { decodeYear, unpackYear } from '../lib/data-loader'
import { BINARY_FIELDS as F, FIELDS_PER_VESSEL as STRIDE, HEADER_BYTES, REGISTRIES, RELEASES } from '../lib/constants'
import { registryGroups } from '../lib/registries'
import { placeFleet } from '../lib/placement'
import { rankFleet, selectFleet } from '../lib/fleet'
import { createVesselGeometry, writeInstances } from '../lib/instances'
import { useStore } from '../lib/store'

const filters = { shipTypes: new Set(), registries: new Set() }
const state = () => useStore.getState()
const hash = (bytes) => createHash('sha256').update(new Uint8Array(bytes)).digest('hex')

async function files(release) {
  const base = 'public/data/' + release.base
  return Promise.all(['.bin', '.json'].map((suffix) => Bun.file(base + suffix).arrayBuffer()))
}

test('every release reconciles, links to the correct company era and fills finite instance attributes', async () => {
  const geometry = createVesselGeometry()
  expect(geometry.index.count).toBe(6)
  expect(geometry.attributes.position.count).toBe(4)
  const ships = new Set()
  let rows = 0
  for (const r of RELEASES) {
    const [binary, index] = await files(r)
    expect(hash(binary)).toBe(r.binaryHash)
    expect(hash(index)).toBe(r.indexHash)
    const data = decodeYear(r, await unpackYear(binary), index)
    const fleet = selectFleet(data, filters, null)
    rows += fleet.count
    for (const v of data.vessels) ships.add(v.imo)
    expect(data.vessels.every((v) => !!v.company === (r.year >= 2024))).toBe(true)
    expect(data.vessels.some((v) => v.verifier)).toBe(true)
    expect(fleet.count).toBe(r.count)
    expect(fleet.co2).toBeCloseTo(r.co2, 0)
    expect(fleet.ets === null).toBe(!r.hasEts)
    expect(fleet.mapped.length).toBe(r.count - r.unmapped)
    const groups = registryGroups(data, fleet)
    expect(groups.reduce((sum, group) => sum + group.count, 0)).toEqual(fleet.mapped.length)
    for (const group of groups) {
      const id = REGISTRIES.findIndex((v) => v.iso === group.iso)
      expect(group.count).toBe(r.byRegistry[id][0])
      expect(group.centre.length()).toBeCloseTo(100)
      expect(group.radius).toBeLessThan(20)
    }
    const unmapped = selectFleet(data, { ...filters, registries: new Set([REGISTRIES.findIndex((v) => v.iso === 'XX')]) }, null)
    expect(unmapped.mapped.length).toBe(0)
    expect(unmapped.count).toBe(r.unmapped)
    expect(unmapped.co2).toBeCloseTo(r.unmappedCo2, 0)
    for (const mode of r.hasEts ? ['ets', 'co2', 'shipType'] : ['co2', 'shipType']) {
      const { order, leaders } = rankFleet(data, fleet, mode === 'ets' ? 'ets' : 'co2')
      const placement = placeFleet(data, fleet, order, null, mode)
      const n = writeInstances(geometry, { data, fleet, mode, leaders, placement })
      for (const name of ['instancePosition', 'instanceColor', 'instanceScale']) {
        const attr = geometry.getAttribute(name)
        expect(attr.count).toBeGreaterThanOrEqual(n)
        expect(attr.array.subarray(0, n * attr.itemSize).every(Number.isFinite)).toBe(true)
      }
      expect(geometry.attributes.instanceScale.array.subarray(0, n).every((v) => v > 0)).toBe(true)
    }
    if (r.year === 2025) {
      expect(fleet.mapped.length).toBe(14166)
      expect(fleet.mapped[14000]).toBeGreaterThan(14000)
      expect(fleet.ets).toBeCloseTo(88848653.89, 0)
      expect(r.matched.count).toBe(10052)
      expect(data.vessels.filter((v) => v.registry?.toLowerCase() === 'san marino')
        .every((v) => v.country === 'San Marino')).toBe(true)
    }
  }
  expect(rows).toBe(101614)
  expect(ships.size).toBe(25417)
  geometry.dispose()
})

test('incompatible, truncated, cross-year and corrupt pairs fail closed', async () => {
  const r = RELEASES.at(-1)
  const [packed, index] = await files(r)
  await expect(unpackYear(packed.slice(0, 100))).rejects.toThrow()
  const binary = await unpackYear(packed)
  for (const offset of [0, 4, 8, 12, 16, 20, 24]) {
    const bad = binary.slice(0)
    new DataView(bad).setUint32(offset, 42, true)
    expect(() => decodeYear(r, bad, index)).toThrow()
  }
  expect(() => decodeYear(r, binary.slice(0, -4), index)).toThrow()
  expect(() => decodeYear(r, binary.slice(0, 5), index)).toThrow()
  const [, prior] = await files(RELEASES.at(-2))
  expect(() => decodeYear(r, binary, prior)).toThrow()
  for (const field of [F.type, F.co2, F.registry]) {
    const bad = binary.slice(0)
    new Float64Array(bad, HEADER_BYTES)[field] = -1
    expect(() => decodeYear(r, bad, index)).toThrow()
  }
})

test('late downloads, duplicate requests, year transitions and retries keep data and labels together', async () => {
  const original = globalThis.fetch
  const logged = console.error
  let releaseSlow
  const slow = new Promise((resolve) => { releaseSlow = resolve })
  const requests = []
  let fail = true
  globalThis.fetch = async (url) => {
    requests.push(url)
    if (url.includes('2024-')) await slow
    if (url.includes('2021-') && fail) return new Response('', { status: 503 })
    return new Response(Bun.file('public' + url))
  }
  try {
    const older = state().setYear(2024)
    const duplicate = state().setYear(2024)
    await state().setYear(2025)
    expect(requests.length).toBe(4)
    releaseSlow()
    await Promise.all([older, duplicate])
    expect(state().year).toBe(2025)
    expect(state().data.release.year).toBe(state().year)
    const ship = state().data.vessels.findIndex((v) => v.imo === '9436252')
    expect(ship).toBeGreaterThanOrEqual(0)
    state().setSelectedVessel(ship)
    state().setColorMode('ets')
    await state().setYear(2024)
    const v = state().data.vessels[state().selectedVessel]
    expect(v.imo).toBe('9436252')
    expect(v.issues).toContain('ets_above_co2')
    state().setSelectedCompany(v.companyKey)
    expect(state().fleet.count).toBe(state().data.vessels.filter((row) => row.companyKey === v.companyKey).length)
    await state().setYear(2019)
    expect(state().colorMode).toBe('co2')
    expect(state().selectedCompany).toBeNull()
    const i = state().data.vessels.findIndex((v) => v.imo === '9272931')
    expect(state().data.vessels[i].issues).toContain('excess_hours')
    expect(Number.isNaN(state().data.buffer[i * STRIDE + F.ets])).toBe(true)
    console.error = () => {}
    await state().setYear(2021)
    expect(state().loadError).toBe(2021)
    expect(state().year).toBe(2019)
    expect(state().data.release.year).toBe(2019)
    fail = false
    await state().setYear(2021)
    expect(state().year).toBe(2021)
    expect(state().loadError).toBeNull()
  } finally {
    globalThis.fetch = original
    console.error = logged
  }
})

test('ship history follows a registry change while timeline playback preserves the filters', async () => {
  const request = globalThis.fetch
  globalThis.fetch = async (url) => new Response(Bun.file('public' + url))
  const initial = state()
  const filters = { shipTypes: new Set(), registries: new Set([REGISTRIES.findIndex(v => v.iso === 'ES')]) }
  const imo = '7725362'
  try {
    await state().setYear(2025)
    state().setScope(filters, 'id/1151878', imo)
    expect(state().selectedVessel).not.toBeNull()
    await state().setYear(2024)
    expect(state().filters).toBe(filters)
    expect(state().selectedVessel).toBeNull()
    await state().setYear(2025)
    state().setScope(filters, 'id/1151878', imo)
    await state().setYear(2024, imo)
    const { data, fleet, selectedVessel, selectedCompany } = state()
    expect(selectedCompany).toBeNull()
    expect(data.vessels[selectedVessel].imo).toBe(imo)
    expect(fleet.mapped.includes(selectedVessel)).toBe(true)
    expect(REGISTRIES[fleet.registry].iso).toBe('CM')
  } finally {
    useStore.setState(initial)
    globalThis.fetch = request
  }
})

test('changing only the baseline cancels stale results and a failed pair leaves the displayed pair intact', async () => {
  const request = globalThis.fetch
  const logged = console.error
  const initial = state()
  let releaseSlow
  const slow = new Promise((resolve) => { releaseSlow = resolve })
  globalThis.fetch = async (url) => {
    if (url.includes('2018-')) await slow
    if (url.includes('2020-')) return new Response('', { status: 503 })
    return new Response(Bun.file('public' + url))
  }
  try {
    await state().setYear(2025)
    state().setScope(filters)
    const stale = state().setYear(2025, undefined, 2018)
    await state().setYear(2025, undefined, 'previous')
    releaseSlow()
    await stale
    expect(state().comparison.base.release.year).toBe(2024)
    expect(state().fleet.count).toBe(10052)
    console.error = () => {}
    await state().setYear(2025, undefined, 2020)
    expect(state().loadError).toBe(2025)
    expect(state().requestedFrom).toBe(2020)
    expect(state().comparison.from).toBe('previous')
    state().setScope(filters, 'id/1535947')
    expect(state().fleet.count).toBe(318)
    state().setSelectedCompany(null)
    await state().setYear(2025, undefined, 2018)
    expect(state().fleet.count).toBe(6579)
    expect(state().loadError).toBeNull()
    await state().setYear(2025, undefined, null)
    expect(state().comparison).toBeNull()
    expect(state().fleet.count).toBe(15507)
  } finally {
    releaseSlow()
    useStore.setState(initial)
    globalThis.fetch = request
    console.error = logged
  }
})
