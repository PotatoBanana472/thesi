import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bareMap, cityNamed, findPlace, pickLabels, bboxOf, declutter, directionsUrl, distanceLabel, distanceM, matchPlaces, parsePoint, shareKerbs, splitLabel, stretch, walkMin } from './geo.ts'

test('matchPlaces: word-start match, nearest first, 2+ chars', () => {
  const p = [
    { name: 'Richmond', lat: -37.824, lng: 144.990 },
    { name: 'North Richmond', lat: -37.810, lng: 144.992 },
    { name: 'Southern Cross', lat: -37.818, lng: 144.952 },
  ]
  const from = { lat: -37.81, lng: 144.99 }
  assert.deepEqual(matchPlaces('rich', p, from).map((x) => x.name), ['North Richmond', 'Richmond'])
  assert.deepEqual(matchPlaces('CROSS', p, from).map((x) => x.name), ['Southern Cross'])
  assert.deepEqual(matchPlaces('ich', p, from), []) // mid-word
  assert.deepEqual(matchPlaces('r', p, from), [])
})

test('splitLabel: street as title, cross-streets below; other labels untouched', () => {
  assert.deepEqual(splitLabel('Elizabeth Street between Little Bourke Street and Lonsdale Street'),
    { title: 'Elizabeth St', sub: 'Little Bourke St – Lonsdale St' })
  assert.deepEqual(splitLabel('Lygon St between Grattan St and Elgin St'), { title: 'Lygon St', sub: 'Grattan St – Elgin St' })
  assert.deepEqual(splitLabel('Outside the Street cafe'), { title: 'Outside the Street cafe', sub: null })
})

test('directionsUrl: mode and platform pick the right app and travel mode', () => {
  const to = { lat: -37.81, lng: 144.96 }
  assert.equal(directionsUrl(to, 'drive', false), 'https://www.google.com/maps/dir/?api=1&destination=-37.81,144.96&travelmode=driving')
  assert.equal(directionsUrl(to, 'walk', true), 'http://maps.apple.com/?daddr=-37.81,144.96&dirflg=w')
})

test('declutter: overlapping pins fold into the first, apart ones stay', () => {
  const a = { lat: -37.81, lng: 144.96, label: '9h53' }
  const b = { lat: -37.81, lng: 144.96005, label: '11h53' } // ~4 m east: overlaps at street zoom
  const c = { lat: -37.8, lng: 144.97, label: '2h' } // ~1.4 km away
  assert.deepEqual(declutter([a, b, c], 16).map((p) => [p.label, p.more]), [['9h53', 1], ['2h', 0]])
  assert.equal(declutter([a, b, c], 22).length, 3) // zoomed right in, ~4 m is ~75 dp apart
  // Unlabelled dots are small, so more survive at the same zoom than pills do.
  const row = Array.from({ length: 10 }, (_, i) => ({ lat: -37.81, lng: 144.96 + i * 0.0002, label: '2P' }))
  const dots = row.map((p) => ({ ...p, label: '' }))
  assert.ok(declutter(dots, 16).length > declutter(row, 16).length)
})

test('distanceM: Flinders St to Melbourne Central is ~1 km', () => {
  const m = distanceM({ lat: -37.8183, lng: 144.9671 }, { lat: -37.8102, lng: 144.9628 })
  assert.ok(m > 900 && m < 1050, String(m))
  assert.equal(distanceLabel(184), '180 m')
  assert.equal(distanceLabel(1430), '1.4 km')
  assert.equal(walkMin(480), 6)
  assert.equal(walkMin(10), 1)
})

test('bboxOf: covers the view, and a small pan or pinch keeps the same (cached) box', () => {
  const b = bboxOf({ lat: -37.8, lng: 144.96 }, 0.01, 0.01)
  assert.ok(b.minLat <= -37.805 && b.maxLat >= -37.795 && b.minLng <= 144.955 && b.maxLng >= 144.965)
  assert.ok(b.maxLat - b.minLat < 0.03) // at most view + a cell each side
  assert.deepEqual(bboxOf({ lat: -37.8001, lng: 144.9601 }, 0.0105, 0.0105), b)
})

test('stretch: line, midpoint, bays at ~6 m a car, 5 to 300 m allowed', () => {
  const a = { lat: -37.8, lng: 144.96 }, b = { lat: -37.8, lng: 144.9606 } // ~53 m east
  const s = stretch(a, b)
  assert.deepEqual(s.kerb, [[[-37.8, 144.96], [-37.8, 144.9606]]])
  assert.ok(Math.abs(s.mid.lng - 144.9603) < 1e-9 && s.mid.lat === -37.8)
  assert.equal(s.bays, 9)
  assert.equal(s.ok, true)
  assert.equal(stretch(a, a).ok, false)
  const far = stretch(a, { lat: -37.8, lng: 144.97 }) // ~880 m
  assert.equal(far.bays, 50)
  assert.equal(far.ok, false)
})

test('shareKerbs: spots on one kerb get separate stretches; the other side and end-to-end lines stay whole', () => {
  const line = (lat: number, a: number, b: number): [number, number][] => [[lat, a], [lat, b]]
  const north = line(-37.8, 144.98, 144.984), south = line(-37.80011, 144.98, 144.984) // ~12 m apart
  const out = shareKerbs([
    { id: '1', lines: [north, south] },
    { id: '2', lines: [north] },
    { id: '3', lines: [line(-37.800015, 144.983, 144.984)] }, // part of north, under 2 m off
    { id: '4', lines: [line(-37.8, 144.984, 144.985)] }, // carries on from north
  ])
  assert.deepEqual(out.get('4'), [line(-37.8, 144.984, 144.985)])
  assert.ok(out.get('1')!.some((l) => l[0][0] === south[0][0]))
  const onNorth = ['1', '2', '3'].map((id) => out.get(id)!.find((l) => Math.abs(l[0][0] + 37.8) < 5e-5)!)
    .sort((a, b) => a[0][1] - b[0][1])
  for (let i = 1; i < 3; i++) assert.ok(onNorth[i][0][1] > onNorth[i - 1][1][1], 'no overlap')
  assert.ok(Math.abs(onNorth[0][0][1] - 144.98) < 1e-6 && Math.abs(onNorth[2][1][1] - 144.984) < 1e-6)
})

test('parsePoint: only a real saved point opens the map there', () => {
  assert.deepEqual(parsePoint('-27.47,153.026'), { lat: -27.47, lng: 153.026 })
  for (const bad of [null, '', ',', '-27.47', '-27.47,', '1,2,3', 'x,y', '91,0', '0,181']) assert.equal(parsePoint(bad), null)
})

test('pickLabels: counts and rule labels have their own caps, input order is priority', () => {
  const p = [{ id: 1 }, { id: 2, rule: true }, { id: 3 }, { id: 4, rule: true }, { id: 5 }, { id: 6, rule: true }]
  assert.deepEqual(pickLabels(p, 2, 2).map((x) => x.id), [1, 2, 3, 4])
})

const MEL = { lat: -37.8136, lng: 144.9631 }, BNE = { lat: -27.4698, lng: 153.0251 }, GC = { lat: -28.0167, lng: 153.4 }
const AU = { lat: -25.27, lng: 133.77 }
/** A geocoder that knows `known` addresses and otherwise falls back to the city named last, like Android's. */
function fake(known: Record<string, { lat: number; lng: number }> = {}) {
  const calls: string[] = []
  const geocode = async (a: string) => {
    calls.push(a)
    return known[a] ?? (a.endsWith('Melbourne VIC') ? MEL : a.endsWith('Brisbane QLD') ? BNE : a.endsWith('Gold Coast QLD') ? GC : AU)
  }
  return { calls, geocode }
}

test('findPlace: nearest city first, one call when it hits away from the CBD', async () => {
  const at = { lat: -27.48, lng: 153.2 }
  const g = fake({ 'Old Cleveland Rd, Brisbane QLD': at })
  assert.deepEqual(await findPlace('Old Cleveland Rd', BNE, g.geocode), at)
  assert.deepEqual(g.calls, ['Old Cleveland Rd, Brisbane QLD'])
})

test('findPlace: moves on to the other cities, never takes a city fallback as a match', async () => {
  const at = { lat: -28.0023, lng: 153.4295 } // Surfers Paradise, east of 153.4
  assert.deepEqual(await findPlace('Cavill Ave', MEL, fake({ 'Cavill Ave, Gold Coast QLD': at }).geocode), at)
  assert.equal(await findPlace('xyzzy', MEL, fake().geocode), null)
  assert.equal(await findPlace('xyzzy brisbane', MEL, fake().geocode), null)
})

test('findPlace: a city name goes to that city, a street named after one stays local', async () => {
  assert.deepEqual(await findPlace('Brisbane', MEL, fake().geocode), BNE)
  assert.deepEqual(await findPlace('gold coast', MEL, fake().geocode), GC)
  assert.deepEqual(await findPlace('Melbourne', BNE, fake().geocode), MEL)
  const g = fake({ 'Melbourne St, Brisbane QLD': { lat: -27.475, lng: 153.012 } })
  assert.deepEqual(await findPlace('Melbourne St', BNE, g.geocode), { lat: -27.475, lng: 153.012 })
  const n = fake()
  await findPlace('Queen St Brisbane', MEL, n.geocode)
  assert.ok(n.calls.every((c) => c.endsWith('Brisbane QLD'))) // a named city: no answer from another one
})

test('cityNamed: a city name is the whole text, not a street or station named after it', () => {
  assert.equal(cityNamed(' brisbane QLD '), true)
  assert.equal(cityNamed('Gold Coast'), true)
  assert.equal(cityNamed('Melbourne St'), false)
  assert.equal(cityNamed('Melbourne Central'), false)
})

test('findPlace: far outside the covered areas is no match', async () => {
  const far = { lat: -33.87, lng: 151.21 } // Sydney
  const g = fake({ 'George St, Melbourne VIC': far, 'George St, Brisbane QLD': far, 'George St, Gold Coast QLD': far })
  assert.equal(await findPlace('George St', MEL, g.geocode), null)
})

test('bareMap: false beside a spot or its kerb, and beyond a capped load', () => {
  const bbox = { minLat: -37.82, maxLat: -37.8, minLng: 144.95, maxLng: 144.97 }
  const spot = { lat: -37.81, lng: 144.96, kerb: [[[-37.81, 144.96], [-37.81, 144.962]]] as [number, number][][] }
  assert.equal(bareMap({ lat: -37.81001, lng: 144.961953 }, [spot], bbox), false) // on the kerb, far from the point
  assert.equal(bareMap({ lat: -37.8101, lng: 144.96 }, [spot], bbox), false) // ~11 m from the point
  assert.equal(bareMap({ lat: -37.815, lng: 144.96 }, [spot], bbox), true)
  const full = Array.from({ length: 300 }, () => ({ lat: -37.81, lng: 144.96 }))
  assert.equal(bareMap({ lat: -37.815, lng: 144.96 }, full, bbox), false) // further than the furthest loaded: unknown
})
