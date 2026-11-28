import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bboxOf, distanceLabel, distanceM, walkMin } from './geo.ts'

test('distanceM: Flinders St to Melbourne Central is ~1 km', () => {
  const m = distanceM({ lat: -37.8183, lng: 144.9671 }, { lat: -37.8102, lng: 144.9628 })
  assert.ok(m > 900 && m < 1050, String(m))
  assert.equal(distanceLabel(184), '180 m')
  assert.equal(distanceLabel(1430), '1.4 km')
  assert.equal(walkMin(480), 6)
  assert.equal(walkMin(10), 1)
})

test('bboxOf: padded, rounded, contains the centre', () => {
  const b = bboxOf({ lat: -37.8, lng: 144.96 }, 0.01, 0.01)
  assert.deepEqual(b, { minLat: -37.806, maxLat: -37.794, minLng: 144.954, maxLng: 144.966 })
})
