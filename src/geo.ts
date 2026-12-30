// Small geo helpers. Pure, no React/Expo imports.
import type { Bbox } from './queries.ts'

type LatLng = { lat: number; lng: number }

/** Turn-by-turn link: Apple Maps on iOS, Google Maps elsewhere. */
export function directionsUrl(to: LatLng, mode: 'walk' | 'drive', ios: boolean): string {
  const ll = `${to.lat},${to.lng}`
  return ios
    ? `http://maps.apple.com/?daddr=${ll}&dirflg=${mode === 'walk' ? 'w' : 'd'}`
    : `https://www.google.com/maps/dir/?api=1&destination=${ll}&travelmode=${mode === 'walk' ? 'walking' : 'driving'}`
}

/** Great-circle distance in metres (haversine). */
export function distanceM(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h))
}

/** Where the map opens: the last place it was used, saved on this phone as "lat,lng". null = nothing usable saved. */
export function parsePoint(raw: string | null): LatLng | null {
  const [lat, lng, ...rest] = (raw ?? '').split(',').map((s) => (s.trim() ? Number(s) : NaN))
  return !rest.length && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null
}

/** A posted kerb stretch from two taps: the line in spots.kerb shape, its midpoint (the spot's point), length, and
 *  a bays guess at ~6 m a car (as import-bne), 1 to 50. The server allows 5 to 300 m (migration 0021). */
export function stretch(a: LatLng, b: LatLng) {
  const metres = distanceM(a, b)
  return {
    kerb: [[[a.lat, a.lng], [b.lat, b.lng]]] as [number, number][][],
    mid: { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2 },
    metres,
    ok: metres >= 5 && metres <= 300,
    bays: Math.max(1, Math.min(50, Math.round(metres / 6))),
  }
}

/** "180 m", "1.4 km" */
export const distanceLabel = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : m < 10_000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 1000)} km`)

/** Walking minutes at ~4.8 km/h, at least 1. */
export const walkMin = (m: number) => Math.max(1, Math.round(m / 80))

/**
 * Visible region from a map camera centre + span, snapped outward to a grid half the span (a power of 2),
 * so pans and pinches inside one cell reuse the cached query instead of refetching ~300 spots.
 */
export function bboxOf(c: LatLng, latDelta: number, lngDelta: number): Bbox {
  const step = 2 ** Math.ceil(Math.log2(Math.max(latDelta, lngDelta) / 2))
  const lo = (x: number) => Math.floor(x / step) * step
  const hi = (x: number) => Math.ceil(x / step) * step
  return { minLat: lo(c.lat - latDelta / 2), maxLat: hi(c.lat + latDelta / 2), minLng: lo(c.lng - lngDelta / 2), maxLng: hi(c.lng + lngDelta / 2) }
}

/** Map pin pill size in dp. ponytail: width estimated from char count, not measured. */
const SUFFIX: Record<string, string> = { Street: 'St', Road: 'Rd', Avenue: 'Ave', Parade: 'Pde', Place: 'Pl', Lane: 'La', Terrace: 'Tce', Highway: 'Hwy', Boulevard: 'Bvd', Crescent: 'Cres', Drive: 'Dr' }
const shortStreet = (s: string) => s.trim().replace(/\b(\w+)$/, (w) => SUFFIX[w] ?? w)

/** "X between A and B" -> title "X", sub "A – B", street suffixes abbreviated for display. Other labels pass through. */
export function splitLabel(label: string): { title: string; sub: string | null } {
  const m = /^(.+?) between (.+?) and (.+)$/.exec(label)
  return m ? { title: shortStreet(m[1]), sub: `${shortStreet(m[2])} – ${shortStreet(m[3])}` } : { title: label, sub: null }
}

/** Places whose name has a word starting with `q` (case-insensitive), nearest to `from` first. Under 2 chars: none. */
export function matchPlaces<T extends LatLng & { name: string }>(q: string, places: T[], from: LatLng, max = 3): T[] {
  const t = q.trim().toLowerCase()
  if (t.length < 2) return []
  return places
    .filter((p) => (' ' + p.name.toLowerCase()).includes(' ' + t))
    .sort((a, b) => distanceM(from, a) - distanceM(from, b))
    .slice(0, max)
}

export const PILL_H = 30 // 26 plate + 4 painted kerb
export const pillWidth = (label: string) => Math.round(24 + label.length * 8.5) // uppercase stencil, 13 sp black
/** Unlabelled pin (zoomed out) = coloured dot, this many dp across. */
export const DOT = 12

/** Web Mercator position in dp at a zoom level (256 dp tile). */
function toDp(p: LatLng, zoom: number) {
  const s = 256 * 2 ** zoom
  return { x: ((p.lng + 180) / 360) * s, y: (-s / (2 * Math.PI)) * Math.log(Math.tan(Math.PI / 4 + (p.lat * Math.PI) / 360)) }
}

/**
 * Hide pins whose pill would overlap one already placed; input order is priority.
 * Each kept pin counts the ones it hides in `more`. Zooming in reveals them.
 * ponytail: greedy O(n * kept), fine for the 300-pin cap; ignores map bearing.
 */
export function declutter<T extends LatLng & { label: string }>(pins: T[], zoom: number, gap = 12): (T & { more: number })[] {
  const kept: { x: number; y: number; w: number; h: number; pin: T; more: number }[] = []
  for (const pin of pins) {
    const { x, y } = toDp(pin, zoom)
    const w = pin.label ? pillWidth(pin.label) : DOT
    const h = pin.label ? PILL_H : DOT
    const hit = kept.find((k) => Math.abs(k.x - x) < (k.w + w) / 2 + gap && Math.abs(k.y - y) < (k.h + h) / 2 + gap)
    if (hit) hit.more++
    else kept.push({ x, y, w, h, pin, more: 0 })
  }
  return kept.map((k) => ({ ...k.pin, more: k.more }))
}

type Line = [number, number][]
// Calibration knob: lines closer than this across paint on top of each other (the two sides of a street are 8 m+ apart).
const SAME_KERB_M = 6

/**
 * Kerb lines per spot, with shared kerb split up: where several spots' lines run along the same kerb, that stretch is
 * cut into consecutive pieces, one a spot (ordered by where each one's own line sits), so no paint covers another.
 * ponytail: the pieces say "these spots are along here", not which bays are whose. Greedy O(lines * kerbs), fine for 300 pins.
 */
export function shareKerbs(spots: { id: string; lines: Line[] }[]): Map<string, Line[]> {
  const out = new Map<string, Line[]>(spots.map((s) => [s.id, []]))
  const o = spots[0]?.lines[0]?.[0]
  if (!o) return out
  const ky = 111_320, kx = ky * Math.cos((o[0] * Math.PI) / 180) // metres per degree
  const xy = ([lat, lng]: [number, number]) => ({ x: (lng - o[1]) * kx, y: (lat - o[0]) * ky })
  const all = spots.flatMap((s) => s.lines.map((line) => {
    const p = xy(line[0]), q = xy(line[line.length - 1])
    return { id: s.id, line, p, q, len: Math.hypot(q.x - p.x, q.y - p.y) }
  })).sort((a, b) => b.len - a.len || (a.id < b.id ? -1 : 1))
  // A kerb = the longest line on it (from p, unit u), the stretch lo..hi covered, and each spot's middle along it.
  const kerbs: { p: { x: number; y: number }; ux: number; uy: number; lo: number; hi: number; first: Line; mids: Map<string, number> }[] = []
  for (const l of all) {
    const found = kerbs.some((k) => {
      const along = (v: { x: number; y: number }) => (v.x - k.p.x) * k.ux + (v.y - k.p.y) * k.uy
      const across = (v: { x: number; y: number }) => Math.abs((v.y - k.p.y) * k.ux - (v.x - k.p.x) * k.uy)
      const a = along(l.p), b = along(l.q)
      // Both ends close = parallel and on this kerb; 2 m of shared length so end-to-end neighbours stay whole.
      if (across(l.p) >= SAME_KERB_M || across(l.q) >= SAME_KERB_M || Math.min(k.hi, Math.max(a, b)) - Math.max(k.lo, Math.min(a, b)) <= 2) return false
      k.lo = Math.min(k.lo, a, b)
      k.hi = Math.max(k.hi, a, b)
      k.mids.set(l.id, (a + b) / 2)
      return true
    })
    if (!found) kerbs.push({ p: l.p, ux: (l.q.x - l.p.x) / (l.len || 1), uy: (l.q.y - l.p.y) / (l.len || 1), lo: 0, hi: l.len, first: l.line, mids: new Map([[l.id, l.len / 2]]) })
  }
  for (const k of kerbs) {
    const ids = [...k.mids].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(([id]) => id)
    if (ids.length === 1) {
      out.get(ids[0])!.push(k.first)
      continue
    }
    const gap = Math.min(SAME_KERB_M, (k.hi - k.lo) / (2 * ids.length))
    const len = (k.hi - k.lo - gap * (ids.length - 1)) / ids.length
    const at = (t: number): [number, number] => [o[0] + (k.p.y + k.uy * t) / ky, o[1] + (k.p.x + k.ux * t) / kx]
    ids.forEach((id, i) => out.get(id)!.push([at(k.lo + i * (len + gap)), at(k.lo + i * (len + gap) + len)]))
  }
  return out
}

const CITIES = [
  { name: 'Melbourne', state: 'VIC', lat: -37.8136, lng: 144.9631 },
  { name: 'Brisbane', state: 'QLD', lat: -27.4698, lng: 153.0251 },
  { name: 'Gold Coast', state: 'QLD', lat: -28.0167, lng: 153.4 },
]

/** The areas with data: import-pnr's boxes, with SEQ taken east to the coast and south to regionAt's state line. */
const covered = ({ lat, lng }: LatLng) =>
  (lat >= -38.4 && lat <= -37.35 && lng >= 144.3 && lng <= 145.8) || (lat >= -28.175 && lat <= -26.95 && lng >= 152.6 && lng <= 153.6)

const plain = (q: string) => q.trim().toLowerCase().replace(/,? (vic|qld)$/, '')
/** The text is one of the three cities' own names: it goes to the city, not to a street named after it. */
export const cityNamed = (q: string) => CITIES.some((c) => c.name.toLowerCase() === plain(q))

/**
 * Where a typed search goes: the city nearest the map first, then the others, one geocode at a time.
 * A city named at the end of the text is the only one tried. The geocoder answers unknown text with the city itself:
 * that is no match unless the text is the city's name. null = nothing found where there is data.
 */
export async function findPlace(q: string, near: LatLng, geocode: (address: string) => Promise<LatLng | null | undefined>): Promise<LatLng | null> {
  const t = plain(q)
  const named = CITIES.find((c) => new RegExp(`(^|[ ,])${c.name.toLowerCase()}$`).test(t))
  for (const city of named ? [named] : [...CITIES].sort((a, b) => distanceM(near, a) - distanceM(near, b))) {
    const address = `${city.name} ${city.state}`
    const isCity = t === city.name.toLowerCase()
    const hit = await geocode(isCity ? address : `${q}, ${address}`)
    if (!hit || !covered(hit)) continue
    // Only a hit near the city centre can be that fallback, so only then is the second call worth it.
    if (!isCity && distanceM(hit, city) < 10_000) {
      const fallback = await geocode(address)
      if (fallback && distanceM(hit, fallback) < 50) continue
    }
    return hit
  }
  return null
}

/** Map labels to draw from `pins` (in priority order): counts capped at `max`, sign-rule labels at `maxRule`. */
export function pickLabels<T extends { rule?: boolean }>(pins: T[], max: number, maxRule: number): T[] {
  let counts = 0, rules = 0
  return pins.filter((p) => (p.rule ? rules++ < maxRule : counts++ < max))
}

// Calibration knob: a tap this close to a spot or its kerb was aimed at it, so say nothing.
const NEAR_M = 25

/**
 * True only when a tap is on map with no spot on file: none within NEAR_M (point or kerb line), and inside what was
 * loaded. spots_in_bbox returns the `cap` nearest the box centre, so past the furthest of a full load we don't know.
 */
export function bareMap(tap: LatLng, spots: (LatLng & { kerb?: [number, number][][] | null })[], bbox: Bbox, cap = 300): boolean {
  if (spots.length >= cap) {
    const mid = { lat: (bbox.minLat + bbox.maxLat) / 2, lng: (bbox.minLng + bbox.maxLng) / 2 }
    if (distanceM(mid, tap) >= spots.reduce((m, s) => Math.max(m, distanceM(mid, s)), 0)) return false
  }
  const ky = 111_320, kx = ky * Math.cos((tap.lat * Math.PI) / 180) // metres per degree, the tap as origin
  const near = ([aLat, aLng]: [number, number], [bLat, bLng]: [number, number]) => {
    const ax = (aLng - tap.lng) * kx, ay = (aLat - tap.lat) * ky, dx = (bLng - aLng) * kx, dy = (bLat - aLat) * ky
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)))
    return Math.hypot(ax + t * dx, ay + t * dy) < NEAR_M
  }
  return !spots.some((s) => near([s.lat, s.lng], [s.lat, s.lng]) || s.kerb?.some((l) => near(l[0], l[l.length - 1])))
}
