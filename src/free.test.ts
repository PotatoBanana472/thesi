import { test } from 'node:test'
import assert from 'node:assert/strict'
import { agoLabel, compareStay, countAge, extendBy, freeState, longEnough, stayOptions, type Free } from './free.ts'
import { setClock24 } from './rules.ts'

setClock24(true) // these tests pin 24-hour; rules.test.ts covers 12-hour

const now = new Date('2026-12-11T03:00:00Z') // 14:00 Melbourne
const kerb = { kind: 'kerb' as const, approx_bays: 6, occupied: 3, next_free_at: null, fullness: null }

test('freeState: counts, full, freeing soon, car-park reports, can\'t park', () => {
  assert.equal(freeState({ ...kerb, occupied: 9 }, true, now).label, 'Full') // over-logged never goes negative
  const soon = freeState({ ...kerb, occupied: 6, next_free_at: '2026-12-11T03:30:00Z' }, true, now)
  assert.equal(soon.tone, 'soon')
  assert.equal(soon.label, 'Free 14:30')
  assert.equal(freeState({ ...kerb, occupied: 6, next_free_at: '2026-12-11T02:45:00Z' }, true, now).label, 'Free soon')
  const park = { ...kerb, kind: 'car_park' as const, fullness: { level: 2, at: '2026-12-11T02:00:00Z' } }
  assert.deepEqual([freeState(park, true, now).tone, freeState(park, true, now).label], ['soon', 'Nearly full'])
  assert.equal(freeState({ ...park, fullness: null }, true, now).unknown, true) // no report: unknown, not a guess from stays
  assert.equal(freeState(kerb, false, now).tone, 'no')
  const reported = freeState({ ...kerb, fullness: { level: 3, at: '2026-12-11T02:55:00Z', n: 2 } }, true, now)
  assert.deepEqual([reported.tone, reported.label, reported.count, reported.report?.n], ['full', 'Full', null, 2]) // kerb report beats the stay count
  assert.equal(reported.report?.at.toISOString(), '2026-12-11T02:55:00.000Z')
  assert.equal(freeState({ ...kerb, fullness: { level: 0, at: '2026-12-11T02:55:00Z' } }, true, now).label, 'Spaces free')
  assert.equal(freeState({ ...kerb, fullness: { level: 0, at: '2026-12-11T02:55:00Z' } }, false, now).tone, 'no') // the sign still wins
})

test('freeState: a count 3 hours old is unknown, not free', () => {
  const at = '2026-12-10T23:40:00Z'
  for (const old of [{ sensors: { free: 2, total: 8, at } }, { fullness: { level: 0, at } }]) {
    const f = freeState({ ...kerb, ...old }, true, now)
    assert.deepEqual([f.tone, f.unknown, f.count, f.label], ['unknown', true, null, '~6 spaces'])
  }
  assert.equal(freeState({ ...kerb, sensors: { free: 2, total: 8, at: '2026-12-11T02:50:00Z' } }, true, now).unknown, undefined)
})

test('freeState: logged stays never prove room, only that a kerb is filling up', () => {
  const unknown = { tone: 'unknown', label: '~6 spaces', count: null, capacity: 6, soonAt: null, unknown: true }
  assert.deepEqual(freeState({ ...kerb, occupied: 0 }, true, now), unknown) // no data
  assert.deepEqual(freeState(kerb, true, now), unknown) // some logged stays
  assert.equal(freeState({ ...kerb, approx_bays: 1, occupied: 0 }, true, now).label, '~1 space')
  const full = freeState({ ...kerb, occupied: 6 }, true, now) // all bays logged
  assert.deepEqual([full.tone, full.label, full.count], ['full', 'Full', 0])
})

test('freeState: fresh reports and sensors still say free, stale ones do not', () => {
  const state = (min: number, k: 'fullness' | 'sensors') => {
    const at = new Date(now.getTime() - min * 60_000).toISOString()
    return freeState({ ...kerb, ...(k === 'sensors' ? { sensors: { free: 2, total: 8, at } } : { fullness: { level: 0, at } }) }, true, now)
  }
  assert.deepEqual([state(10, 'sensors').tone, state(10, 'sensors').label], ['free', '~2 free'])
  assert.deepEqual([state(10, 'fullness').tone, state(10, 'fullness').label], ['free', 'Spaces free'])
  assert.deepEqual([state(200, 'sensors').tone, state(200, 'sensors').label], ['unknown', '~6 spaces'])
  assert.deepEqual([state(200, 'fullness').tone, state(200, 'fullness').label], ['unknown', '~6 spaces'])
})

test('freeState: an imported car park of unknown size prints no invented number', () => {
  const park = { ...kerb, kind: 'car_park' as const, approx_bays: 50, official: true }
  assert.equal(freeState(park, true, now).label, 'Number of spaces unknown')
  assert.equal(freeState({ ...park, official: false }, true, now).label, '~50 spaces') // a driver's own guess of 50
  assert.equal(freeState({ ...park, approx_bays: 120 }, true, now).label, '~120 spaces')
})

test('longEnough: the "I need N hours" filter', () => {
  assert.equal(longEnough(30, null), true)
  assert.equal(longEnough(null, null), true)
  assert.equal(longEnough(null, 60), false)
  assert.equal(longEnough(Infinity, 240), true)
  assert.equal(longEnough(90, 120), false)
})

test('extendBy: Add 30 min, capped by the sign', () => {
  const at = (m: number) => new Date(now.getTime() + m * 60_000)
  assert.equal(extendBy(at(10), null, now), 30)
  assert.equal(extendBy(at(10), at(100), now), 30)
  assert.equal(extendBy(at(10), at(30), now), 20)
  assert.equal(extendBy(at(10), at(13), now), 0) // under the server's 5 min minimum
  assert.equal(extendBy(at(-20), at(15), now), 15) // overdue: counts from now
})

test('stayOptions: capped by the sign', () => {
  assert.deepEqual(stayOptions(Infinity), [30, 60, 120, 180, 240])
  assert.deepEqual(stayOptions(100.5), [30, 60, 100])
  assert.deepEqual(stayOptions(120), [30, 60, 120])
  assert.deepEqual(stayOptions(20), [20])
  assert.deepEqual(stayOptions(10), [])
  assert.deepEqual(stayOptions(null), [])
})

test('countAge: fresh, stale', () => {
  const f = (m: number): Free => ({ tone: 'free', label: '~2 free', count: 2, capacity: 4, soonAt: null, report: { at: new Date(now.getTime() - m * 60_000), n: 1, sensors: true } })
  assert.deepEqual(countAge(f(0), now), { text: 'updated just now', old: false })
  assert.equal(countAge(f(2), now)?.text, 'updated 2 min ago')
  assert.deepEqual(countAge(f(40), now), { text: 'last seen 40 min ago', old: true })
  assert.equal(countAge(f(90), now)?.text, 'last seen 1 h ago')
  assert.equal(countAge({ ...f(1), report: undefined }, now), null)
})

test('compareStay: longest first, no limit first, no-park last', () => {
  const sorted = [30, null, Infinity, 120, Infinity].sort(compareStay)
  assert.deepEqual(sorted, [Infinity, Infinity, 120, 30, null])
})

test('agoLabel', () => {
  const ago = (m: number) => agoLabel(new Date(now.getTime() - m * 60_000), now)
  assert.deepEqual([ago(0), ago(5), ago(59), ago(125)], ['JUST NOW', '5 MIN AGO', '59 MIN AGO', '2 H AGO'])
})

test('freeState: council sensors beat stays and older reports', () => {
  const sensors = { free: 2, total: 8, at: '2026-12-11T02:50:00Z' }
  const f = freeState({ ...kerb, sensors }, true, now)
  assert.deepEqual([f.tone, f.label, f.count, f.capacity, f.report?.sensors], ['free', '~2 free', 2, 8, true])
  assert.equal(freeState({ ...kerb, sensors: { ...sensors, free: 0 } }, true, now).label, 'Full')
  assert.equal(freeState({ ...kerb, sensors, fullness: { level: 3, at: '2026-12-11T02:40:00Z' } }, true, now).label, '~2 free') // older report loses
  assert.equal(freeState({ ...kerb, sensors, fullness: { level: 3, at: '2026-12-11T02:55:00Z' } }, true, now).label, 'Full') // newer report wins
  assert.equal(freeState({ ...kerb, sensors }, false, now).tone, 'no') // the sign still wins
})
