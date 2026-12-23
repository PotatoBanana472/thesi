// Contribution milestones and "first around here". Pure, no React/Expo imports.
import { distanceM } from './geo.ts'
import type { Bbox } from './queries.ts'

export const MILESTONES = [1, 5, 10, 25, 50, 100]

export const nextMilestone = (reports: number) => MILESTONES.find((m) => m > reports) ?? null

/** Which celebration car: the highest milestone reached, 0 (also before the first) to MILESTONES.length - 1. */
export const carTier = (reports: number) => Math.max(0, MILESTONES.filter((m) => m <= reports).length - 1)

/** The milestone to celebrate for `drivers` helped, or null when the highest one reached was already shown (`seen`). */
export function helpedMilestone(drivers: number, seen: number): number | null {
  const reached = MILESTONES.filter((m) => m <= drivers).at(-1) ?? 0
  return reached > seen ? reached : null
}

// In carTier() order, as drawn in features/Kerbside.
const CARS = ['hatchback', 'ute', 'wagon', 'SUV', 'sports sedan', 'coupe']

/** The celebration's line: names the car just earned, or how far off the next one is. */
export function carLine(reports: number): string {
  const next = nextMilestone(reports)
  if (MILESTONES.includes(reports)) {
    const tier = carTier(reports)
    return `New car: ${CARS[tier]}. ${next === null ? 'Every milestone reached.' : `Next: ${CARS[tier + 1]} at ${next}.`}`
  }
  if (next === null) return progressLine(reports)
  return `${reports} spots. ${next - reports} more for the ${CARS[carTier(next)]}.`
}

/** Where the driver stands, for a real count of spots posted (my_spots). */
export function progressLine(reports: number): string {
  const next = nextMilestone(reports)
  if (reports === 0) return 'No spots posted yet.'
  if (next === null) return `${reports} spots. Every milestone reached.`
  if (reports === 1) return `Your first spot. Next milestone: ${next}.`
  if (MILESTONES.includes(reports)) return `${reports} spots, a new milestone. Next: ${next}.`
  return `${reports} spots. ${next - reports} more to reach ${next}.`
}

/** Waze's own weights: 6 for a report, 2 for a tap answer. `reports` is every contribution, spots included. */
export const pointsOf = (spots: number, reports: number) => 6 * spots + 2 * Math.max(0, reports - spots)

/** One line on the Menu: points so far, then how often other drivers confirmed something. */
export const pointsLine = (spots: number, reports: number, confirmed: number) =>
  `${pointsOf(spots, reports)} points${confirmed === 0 ? '' : `. Confirmed by others ${confirmed === 1 ? 'once' : `${confirmed} times`}.`}`

const AROUND_M = 200
const CAP = 300 // spots_in_bbox returns at most this many: a full answer may have left some out

/**
 * True only if a fetched area covers everything within 200 m of `at` and no fetched spot is that close.
 * Call before the new spot is posted. Not covered means unknown, so false: nothing is claimed.
 */
export function firstAround(at: { lat: number; lng: number }, areas: { bbox: Bbox; spots: { lat: number; lng: number }[] }[]): boolean {
  const dLat = AROUND_M / 111_000
  const dLng = dLat / Math.cos((at.lat * Math.PI) / 180)
  const covered = areas.some(({ bbox: b, spots }) => spots.length < CAP &&
    b.minLat <= at.lat - dLat && b.maxLat >= at.lat + dLat && b.minLng <= at.lng - dLng && b.maxLng >= at.lng + dLng)
  return covered && !areas.some((a) => a.spots.some((sp) => distanceM(at, sp) <= AROUND_M))
}
