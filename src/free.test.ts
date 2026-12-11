import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extendBy, freeState, longEnough, stayOptions } from './free.ts'

const now = new Date('2026-12-11T03:00:00Z') // 14:00 Melbourne
const kerb = { kind: 'kerb' as const, approx_bays: 6, occupied: 3, next_free_at: null, fullness: null }

test('freeState: counts, full, freeing soon, car-park reports, can\'t park', () => {
  assert.deepEqual(freeState(kerb, true, now), { tone: 'free', label: '~3 free', count: 3, capacity: 6, soonAt: null })
  assert.equal(freeState({ ...kerb, occupied: 9 }, true, now).label, 'Full') // over-logged never goes negative
  const soon = freeState({ ...kerb, occupied: 6, next_free_at: '2026-12-11T03:30:00Z' }, true, now)
  assert.equal(soon.tone, 'soon')
  assert.equal(soon.label, 'Free 14:30')
  assert.equal(freeState({ ...kerb, occupied: 6, next_free_at: '2026-12-11T02:45:00Z' }, true, now).label, 'Free soon')
  const park = { ...kerb, kind: 'car_park' as const, fullness: { level: 2 } }
  assert.deepEqual([freeState(park, true, now).tone, freeState(park, true, now).label], ['soon', 'Nearly full'])
  assert.equal(freeState({ ...park, fullness: null }, true, now).label, '~3 free') // no report: stay count
  assert.equal(freeState(kerb, false, now).tone, 'no')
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
