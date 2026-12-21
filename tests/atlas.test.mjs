import { expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Home from '../app/page'
import { link, parseRoute } from '../lib/atlas'
import { BINARY_FIELDS as F, FIELDS_PER_VESSEL as STRIDE, HISTORY, REGISTRIES, RELEASES } from '../lib/constants'
import { decodeYear, unpackYear } from '../lib/data-loader'
import { selectFleet } from '../lib/fleet'
import { changePct } from '../lib/format'

async function annual(release) {
  const base = 'public/data/' + release.base
  return decodeYear(release, await unpackYear(await Bun.file(base + '.bin').arrayBuffer()),
    await Bun.file(base + '.json').arrayBuffer())
}

test('one full-screen globe with year controls and no separate landing page', () => {
  const markup = renderToStaticMarkup(createElement(Home))
  expect(markup).toContain('h-screen w-screen')
  expect(markup).toContain('Reporting year')
  expect(markup).not.toMatch(/<nav|<h1|<footer|#overview|#fleet|#method/)
  for (const { year } of RELEASES) expect(markup).toContain(String(year))
})

test('the reporting scope comparison follows positive reports in both years', () => {
  const last = RELEASES.at(-1)
  expect(changePct(last.co2, RELEASES.at(-2).co2)).toBe('+3.38%')
  expect(changePct(last.matched.current, last.matched.prior)).toBe('−3.50%')
  expect(RELEASES[0].matched).toBeNull()
})

test('all ship histories match annual values, names, source rows and registry codes exactly', async () => {
  const ships = new Map()
  let zeroes = 0, positives = 0
  for (const [bucket, hash] of HISTORY.hashes.entries()) {
    const bytes = await Bun.file('public/data/history-' + hash.slice(0, 16) + '.json').bytes()
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(hash)
    for (const [imo, rows] of Object.entries(JSON.parse(new TextDecoder().decode(bytes)))) {
      if (Number(imo) % HISTORY.hashes.length !== bucket || ships.has(imo) ||
          !rows.some((row) => row[1] > 0)) throw new Error('Invalid history for IMO ' + imo)
      ships.set(imo, rows)
      for (const [i, [year, value]] of rows.entries()) {
        if (value < 0 || !Number.isFinite(value) || (i && rows[i - 1][0] >= year)) throw new Error(imo + ' ' + year)
        if (value === 0) zeroes++
        else positives++
      }
    }
  }
  expect(ships.size).toBe(HISTORY.ships)
  expect(zeroes).toBe(4393)
  expect(positives).toBe(101614)
  for (const release of RELEASES) {
    const { vessels, buffer } = await annual(release)
    for (const [i, v] of vessels.entries()) {
      const row = ships.get(v.imo)?.find(([year]) => year === release.year)
      if (!row || row[1] !== buffer[i * STRIDE + F.co2] || row[2] !== v.row || row[3] !== v.name ||
          row[4] !== REGISTRIES[buffer[i * STRIDE + F.registry]].iso) {
        throw new Error('History mismatch for IMO ' + v.imo + ' in ' + release.year)
      }
    }
  }
})

test('recompute annual group totals and every adjacent pair from individual reports', async () => {
  let previous = new Map()
  for (const release of RELEASES) {
    const { vessels, buffer } = await annual(release)
    const current = new Map()
    const types = release.byType.map(() => [0, 0])
    const registry = release.byRegistry.map(() => [0, 0])
    let count = 0, before = 0, after = 0
    vessels.forEach(({ imo }, i) => {
      const value = buffer[i * STRIDE + F.co2]
      current.set(imo, value)
      for (const group of [types[buffer[i * STRIDE + F.type]], registry[buffer[i * STRIDE + F.registry]]]) {
        group[0]++
        group[1] += value
      }
      if (previous.has(imo)) {
        count++
        before += previous.get(imo)
        after += value
      }
    })
    for (const [totals, groups] of [[types, release.byType], [registry, release.byRegistry]]) {
      expect(totals.length).toBe(groups.length)
      totals.forEach(([n, co2], i) => {
        expect(n).toBe(groups[i][0])
        expect(co2).toBeCloseTo(groups[i][1], 5)
      })
    }
    if (previous.size) {
      expect(release.matched.count).toBe(count)
      expect(release.matched.prior).toBeCloseTo(before, 5)
      expect(release.matched.current).toBeCloseTo(after, 5)
    }
    previous = current
  }
})

test('deep links preserve ship, year, company and multi-select filters', () => {
  const filters = { shipTypes: new Set([0, 3]), registries: new Set([0, 4]) }
  const route = { year: 2024, filters, company: '2024/name/A & B + Ltd', imo: '9321524' }
  expect(parseRoute(link(route))).toEqual(route)
  expect(parseRoute('#fleet?year=2024&imo=9321524').imo).toBe('9321524')
  expect(parseRoute('#globe?year=2022').year).toBe(2022)
  expect(parseRoute('#globe?year=1890&registry=bad&types=99').year).toBe(2025)
  expect(link(parseRoute(''))).toBe('')
})

test('the ship type and registry filters preserve the matching source record', async () => {
  const data = await annual(RELEASES.at(-2))
  const id = data.vessels.findIndex((v) => v.imo === '9321524')
  const { filters } = parseRoute('#globe?year=2024&registry=SG&types=3')
  const result = selectFleet(data, filters, null)
  expect([...result.members]).toContain(id)
  expect([...result.mapped]).toContain(id)
  expect(data.vessels[id].name).toBe('EBBA MAERSK')
  expect(data.vessels[id].row).toBe(2984)
  expect(data.release.revision).toBe(258)
})
