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
