import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseDays, parsePlate, transform } from './import-com.ts'

const plate = (zone: number, code: string, days = 'Mon-Fri', start = '07:00:00', end = '19:00:00') =>
  ({ parkingzone: zone, restriction_days: days, time_restrictions_start: start, time_restrictions_finish: end, restriction_display: code })

test('days', () => {
  assert.deepEqual(parseDays('Mon-Fri'), [1, 2, 3, 4, 5])
  assert.deepEqual(parseDays('Sat-Sun'), [6, 7])
  assert.deepEqual(parseDays('Sat'), [6])
  assert.equal(parseDays('Weekdays'), null)
})

test('plate codes', () => {
  assert.deepEqual(parsePlate(plate(1, 'MP2P')), { type: 'metered', days: [1, 2, 3, 4, 5], start_time: '07:00', end_time: '19:00', max_stay_min: 120, public_holidays_excepted: false })
  assert.equal(parsePlate(plate(1, '4P'))!.type, 'timed')
  assert.equal(parsePlate(plate(1, '4P'))!.max_stay_min, 240)
  assert.deepEqual([parsePlate(plate(1, 'LZ30'))!.type, parsePlate(plate(1, 'LZ30'))!.max_stay_min], ['loading', null])
  assert.equal(parsePlate(plate(1, 'PP'))!.type, 'permit')
  assert.equal(parsePlate(plate(1, 'DP2P'))!.type, 'disabled')
  for (const code of ['QP', 'FP15', 'SP', 'FP2P']) assert.equal(parsePlate(plate(1, code)), null, code)
})

test('transform: pins, bay counts, skips', () => {
  const bay = (seg: number, lat: number, kerb: string | null = null) => ({ roadsegmentid: seg, kerbsideid: kerb, latitude: lat, longitude: 145 })
  const { spots, skipped } = transform({
    plates: [plate(10, '2P'), plate(10, 'MP2P', 'Sat'), plate(20, '1P'), plate(30, 'QP')],
    links: [
      { parkingzone: 10, onstreet: 'Lygon St', streetfrom: 'Grattan St', streetto: 'Elgin St', segment_id: 100 },
      { parkingzone: 20, onstreet: 'Lygon St', streetfrom: null, streetto: null, segment_id: 100 }, // other side, no sensors
      { parkingzone: 30, onstreet: 'Faraday St', streetfrom: 'A', streetto: 'B', segment_id: 200 },
    ],
    sensors: [{ zone_number: 10, kerbsideid: 5, location: { lat: -37.1, lon: 145 } }, { zone_number: 10, kerbsideid: 6, location: { lat: -37.3, lon: 145 } }],
    bays: [bay(100, -37.0, '5'), bay(100, -37.0, '6'), bay(100, -38.0), bay(100, -38.0), bay(200, -37.5)],
  })
  assert.deepEqual(skipped, ['zone 30: unreadable QP'])
  const [a, b] = spots
  assert.equal(a.ref, 'com:10:100')
  assert.equal(a.label, 'Lygon St between Grattan St and Elgin St')
  assert.equal(a.rules.length, 2)
  assert.ok(Math.abs(a.lat - -37.2) < 1e-9, 'sensor centroid')
  assert.equal(a.approx_bays, 2)
  assert.equal(b.label, 'Lygon St')
  assert.ok(Math.abs(b.lat - -37.5) < 1e-9, 'segment centroid')
  assert.equal(b.approx_bays, 2, '4 segment bays shared by 2 zones')
})
