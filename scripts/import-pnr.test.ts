import assert from 'node:assert/strict'
import { test } from 'node:test'
import { transform, type OsmParking } from './import-pnr.ts'

const BOX_HILL: [string, number, number] = ['Box Hill', -37.8193, 145.1218]

test('keeps public car parks near a station, names them, clamps capacity', () => {
  const els: OsmParking[] = [
    { type: 'way', id: 1, center: { lat: -37.8200, lon: 145.1220 }, tags: { capacity: '9999' } },
    { type: 'node', id: 2, lat: -37.8195, lon: 145.1215, tags: { name: 'Box Hill P&R', capacity: 'lots' } },
    { type: 'way', id: 3, center: { lat: -37.8200, lon: 145.1220 }, tags: { access: 'private' } },
    { type: 'way', id: 5, center: { lat: -37.8200, lon: 145.1220 }, tags: { access: 'customers' } },
    { type: 'node', id: 4, lat: -37.5, lon: 145.5, tags: { name: 'Wombat Trailhead' } },
    { type: 'way', id: 10631556, center: { lat: -37.8200, lon: 145.1220 }, tags: {} },
    { type: 'way', id: 12460964, center: { lat: -37.8200, lon: 145.1220 }, tags: { capacity: '7' } },
  ]
  assert.deepEqual(transform(els, [BOX_HILL]).map((s) => [s.ref, s.label, s.approx_bays, s.kind]), [
    ['pnr:w1', 'Box Hill Station car park', 2000, 'car_park'],
    ['pnr:n2', 'Box Hill P&R', 50, 'car_park'],
    ['pnr:w5', 'Box Hill Station car park', 50, 'car_park'],
    ['pnr:w10631556', 'Box Hill Station car park', 676, 'car_park'], // known count
    ['pnr:w12460964', 'Box Hill Station car park', 7, 'car_park'], // OSM's own count wins
  ])
})
