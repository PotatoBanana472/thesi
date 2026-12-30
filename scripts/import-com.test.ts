import { test } from 'node:test'
import assert from 'node:assert/strict'
import { corridorAngle, kerbLines, parseDays, parsePlate, transform } from './import-com.ts'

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
  for (const [code, type, stay] of [['QP', 'timed', 15], ['FP15', 'timed', 15], ['FP2P', 'timed', 120], ['SP', 'no_parking', null]] as const)
    assert.deepEqual([parsePlate(plate(1, code))!.type, parsePlate(plate(1, code))!.max_stay_min], [type, stay], code)
  assert.equal(parsePlate(plate(1, 'XYZ')), null)
})

test('transform: pins, bay counts, skips', () => {
  const bay = (seg: number, lat: number, kerb: string | null = null) => ({ roadsegmentid: seg, kerbsideid: kerb, latitude: lat, longitude: 145 })
  const { spots, skipped } = transform({
    plates: [plate(10, '2P'), plate(10, 'MP2P', 'Sat'), plate(20, '1P'), plate(30, 'XYZ')],
    links: [
      { parkingzone: 10, onstreet: 'Lygon St', streetfrom: 'Grattan St', streetto: 'Elgin St', segment_id: 100 },
      { parkingzone: 20, onstreet: 'Lygon St', streetfrom: null, streetto: null, segment_id: 100 }, // other side, no sensors
      { parkingzone: 30, onstreet: 'Faraday St', streetfrom: 'A', streetto: 'B', segment_id: 200 },
    ],
    sensors: [{ zone_number: 10, kerbsideid: 5, location: { lat: -37.1, lon: 145 } }, { zone_number: 10, kerbsideid: 6, location: { lat: -37.3, lon: 145 } }],
    bays: [bay(100, -37.0, '5'), bay(100, -37.0, '6'), bay(100, -38.0), bay(100, -38.0), bay(200, -37.5)],
  })
  assert.deepEqual(skipped, ['zone 30: unreadable XYZ'])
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

test('kerbLines: one line per kerb, null when no clear line', () => {
  const N = 1 / 111320 // degrees per metre north
  const E = N / Math.cos((37.81 * Math.PI) / 180) // degrees per metre east
  const at = (east: number, north: number) => ({ lat: -37.81 + north * N, lng: 145 + east * E })
  const near = (x: number, y: number, m = 0.5) => Math.abs(x - y) < m
  // One kerb running north, bays 0..60 m.
  const one = kerbLines([0, 20, 40, 60].map((n) => at(0, n)))!
  assert.equal(one.length, 1)
  const ends = one[0].map(([lat]) => (lat + 37.81) / N).sort((a, b) => a - b)
  assert.ok(near(ends[0], 0) && near(ends[1], 60), `ends ${ends}`)
  // Both kerbs, 16 m apart: two lines, each on its own side.
  const two = kerbLines([...[0, 30, 60].map((n) => at(0, n)), ...[10, 50].map((n) => at(16, n))])!
  assert.equal(two.length, 2)
  const easts = two.map((l) => (l[0][1] - 145) / E).sort((a, b) => a - b)
  assert.ok(near(easts[0], 0) && near(easts[1], 16), `kerbs at ${easts}`)
  // Round a corner: 40 m north then 12 m east. The fit would cut diagonally across the road.
  assert.equal(kerbLines([...[0, 10, 20, 30, 40].map((n) => at(0, n)), at(6, 40), at(12, 40)]), null, 'corner')
  assert.equal(kerbLines([at(0, 0)]), null, 'one bay')
  assert.equal(kerbLines([at(0, 0), at(0, 5)]), null, 'too short')
  assert.equal(kerbLines([at(0, 0), at(20, 0), at(0, 20), at(20, 20)]), null, 'blob, no direction')
  // Two bays wobbling 1 m off a north street: the segment's axis keeps the line running due north.
  const tilted = kerbLines([at(0, 0), at(1, 20)], [0, 40, 80, 120].map((n) => at(0, n)))!
  assert.ok(near(tilted[0][0][1], tilted[0][1][1], E * 0.01), `not north: ${tilted[0]}`)
  // Bays wobbling 1.5 m, axis from bays alone would tilt; the road outline (a 100 x 10 m corridor running due
  // north, extra short vertices at one end) keeps the line parallel to the street.
  const ring = [at(-5, 0), at(5, 0), at(5, 100), at(2, 101), at(-2, 101), at(-5, 100), at(-5, 0)].map((p) => [p.lng, p.lat])
  const t = corridorAngle({ seg_id: 1, geo_shape: { geometry: { type: 'MultiPolygon', coordinates: [[ring]] } } })!
  assert.ok(near(Math.abs(Math.cos(t)), 0, 0.001), `axis not north: ${t}`)
  const bays = [at(0, 0), at(1.5, 15), at(0, 30)]
  const straight = kerbLines(bays, bays, t)!
  assert.ok(near(straight[0][0][1], straight[0][1][1], E * 0.01), `not parallel: ${straight[0]}`)
})

test('transform: plain nP beside a council meter is metered', () => {
  // Real council rows (30 Dec 2026): Errol St zone 7725 (meter 215A 11 m away), Lorimer St zone 7879 (no meter within 190 m).
  // The FP1P and MP2P cases below are made up.
  const errol = { parkingzone: 7725, onstreet: 'Errol Street', streetfrom: 'Victoria Street', streetto: 'Queensberry Street', segment_id: 20992 }
  const feed = {
    plates: [plate(7725, '1P', 'Mon-Fri', '07:30:00', '18:30:00'), plate(7725, '2P', 'Sat', '07:30:00', '12:30:00'), plate(7879, '4P', 'Mon-Fri', '07:30:00', '18:30:00')],
    links: [errol, { parkingzone: 7879, onstreet: 'Lorimer Street', streetfrom: 'Westgate Freeway', streetto: 'Hartley Street', segment_id: 22126 }],
    sensors: [{ zone_number: 7725, kerbsideid: 9606, location: { lat: -37.8036096, lon: 144.9494298 } }],
    bays: [{ roadsegmentid: 20992, kerbsideid: '9606', latitude: -37.8035965, longitude: 144.9494357 }, { roadsegmentid: 22126, kerbsideid: null, latitude: -37.824999, longitude: 144.9451385 }],
    meters: [{ latitude: -37.8037009, longitude: 144.9493864 }, { latitude: -37.8244491, longitude: 144.9430423 }],
  }
  const types = (f: typeof feed) => transform(f).spots.map((s) => s.rules.map((r) => r.type))
  assert.deepEqual(types(feed), [['metered', 'metered'], ['timed']])
  assert.equal(transform(feed).spots[0].rules[0].max_stay_min, 60)
  // FP means the council says free, even beside a meter.
  assert.deepEqual(types({ ...feed, plates: [plate(7725, 'FP1P')] })[0], ['timed'])
  // A meter-plate zone on the same block already explains the meter: leave the plain zone alone.
  const shared = { ...feed, plates: [plate(7725, '1P'), plate(7733, 'MP2P')], links: [errol, { ...errol, parkingzone: 7733 }] }
  assert.deepEqual(types(shared), [['timed'], ['metered']])
})
