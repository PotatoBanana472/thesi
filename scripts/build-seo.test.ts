import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cityPage, faqs, inArea, slug, streetOf, suburbPage, summarize, type Spot } from './build-seo.ts'

const r = (type: string, days: number[], max: number | null) =>
  ({ type, days, start_time: '07:30', end_time: '18:30', max_stay_min: max, public_holidays_excepted: false }) as Spot['rules'][number]
const spots: Spot[] = [
  { label: 'Lygon Street between Grattan Street and Elgin Street', lat: 0, lng: 0, approx_bays: 10, rules: [r('timed', [1, 2, 3, 4, 5], 120)] },
  { label: 'Lygon Street between Elgin Street and Faraday Street', lat: 0, lng: 0, approx_bays: 6, rules: [r('metered', [1, 2, 3, 4, 5, 6, 7], 60)] },
  { label: 'Marine Pde, Coolangatta', lat: 0, lng: 0, approx_bays: 4, rules: [r('metered', [1, 2, 3, 4, 5], 120)] },
]

test('build-seo: counts free, Sunday-free and per-street bays', () => {
  const s = summarize(spots)
  assert.equal(s.bays, 20)
  assert.equal(s.freeBays, 10)
  assert.equal(s.sundayBays, 14) // the weekday-only meter is free on Sunday
  assert.deepEqual(s.limits, ['2P'])
  assert.deepEqual(s.streets.map((x) => [x.name, x.bays, x.meter]), [['Lygon St', 16, 'Some'], ['Marine Pde', 4, 'Yes']])
  assert.match(faqs('Carlton', s)[0][1], /^Yes\. About 10 of the ~20/)
})

test('build-seo: a permit or loading zone is never counted as free parking', () => {
  const zones: Spot[] = ['permit', 'loading', 'no_stopping'].map((t) => ({ label: 'Rathdowne Street between A and B', lat: 0, lng: 0, approx_bays: 9, rules: [r(t, [1, 2, 3, 4, 5, 6, 7], null)] }))
  const carPark: Spot = { label: '265 Faraday Street, Carlton', lat: 0, lng: 0, approx_bays: 460, kind: 'car_park', rules: [r('timed', [1], 60)] }
  const s = summarize([...spots, ...zones, carPark])
  assert.equal(s.bays, 20)
  assert.equal(s.freeBays, 10)
  assert.equal(s.sundayBays, 14)
  assert.ok(!s.streets.some((x) => x.name.startsWith('Rathdowne')))
})

test('build-seo: city page answers for the whole city and links its suburbs', () => {
  const { path, html } = cityPage('Gold Coast', spots, [{ place: 'Tugun', path: '/parking/gold-coast/tugun/', bays: 20 }], 'https://s', '1 Jan')
  assert.equal(path, '/parking/gold-coast/')
  assert.ok(html.includes('about 10 street parking bays with no meter') && html.includes('paid bays, which are not counted') && !/\d%\)/.test(html) && html.includes('href="/parking/gold-coast/tugun/"'))
})

test('build-seo: helpers', () => {
  assert.equal(slug('Melbourne CBD'), 'melbourne-cbd')
  assert.equal(streetOf('Marine Pde, Coolangatta'), 'Marine Pde')
  const sq = { name: 'X', polys: [[[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]] as [number, number][]]] }
  assert.ok(inArea(0.5, 0.5, sq) && !inArea(2, 0.5, sq))
  const { path, html } = suburbPage('Carlton <x>', 'Melbourne', spots, 'https://s', '1 Jan')
  assert.equal(path, '/parking/melbourne/carlton-x/')
  assert.ok(html.includes('"@type":"FAQPage"') && !html.includes('<x>'))
})
