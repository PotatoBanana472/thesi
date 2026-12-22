// Contribution milestones and "first around here". Pure, no React/Expo imports.
import { distanceM } from './geo.ts'
import type { Bbox } from './queries.ts'

export const MILESTONES = [1, 5, 10, 25, 50, 100]

export const nextMilestone = (reports: number) => MILESTONES.find((m) => m > reports) ?? null

/** Which celebration car: the highest milestone reached, 0 (also before the first) to MILESTONES.length - 1. */
export const carTier = (reports: number) => Math.max(0, MILESTONES.filter((m) => m <= reports).length - 1)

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
  return `${reports} reports. ${next - reports} more for the ${CARS[carTier(next)]}.`
}

/** Where the driver stands, for a real count from my_stats (spots posted + street reports). */
export function progressLine(reports: number): string {
  const next = nextMilestone(reports)
  if (next === null) return `${reports} reports. Every milestone reached.`
  if (reports === 1) return `Your first report. Next milestone: ${next}.`
  if (MILESTONES.includes(reports)) return `${reports} reports, a new milestone. Next: ${next}.`
  return `${reports} reports. ${next - reports} more to reach ${next}.`
}

export const confirmedLine = (n: number) =>
  n === 0 ? 'Not confirmed by another driver yet.' : `Other drivers confirmed your reports ${n === 1 ? 'once' : `${n} times`}.`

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
