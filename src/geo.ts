// Small geo helpers. Pure, no React/Expo imports.
import type { Bbox } from './queries.ts'

type LatLng = { lat: number; lng: number }

/** Great-circle distance in metres (haversine). */
export function distanceM(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h))
}

/** "180 m", "1.4 km" */
export const distanceLabel = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`)

/** Walking minutes at ~4.8 km/h, at least 1. */
export const walkMin = (m: number) => Math.max(1, Math.round(m / 80))

/** Visible region from a map camera centre + span, padded 20% so pins at the edge don't pop. */
export function bboxOf(c: LatLng, latDelta: number, lngDelta: number): Bbox {
  const h = (latDelta / 2) * 1.2
  const w = (lngDelta / 2) * 1.2
  // Round to ~100 m so tiny pans reuse the cached query.
  const r = (x: number) => Math.round(x * 1000) / 1000
  return { minLat: r(c.lat - h), maxLat: r(c.lat + h), minLng: r(c.lng - w), maxLng: r(c.lng + w) }
}
