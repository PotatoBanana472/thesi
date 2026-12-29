// How free a spot is, from logged stays: the map's stencil and the sheet's big count. Pure, no React imports.
import { formatUntil } from './rules.ts'

/** free = green paint, soon = yellow (full now, a stay ends soon; or a car park nearly full), full = white,
 *  unknown = slate (you may park, room not known), no = can't park. */
export type Tone = 'free' | 'soon' | 'full' | 'unknown' | 'no'
/** report: the latest driver report behind the label, n = drivers who agree with it (reporter included).
 *  unknown: you may park there, but nothing recent says whether there is room, so never offer it as free. */
export type Free = { tone: Tone; label: string; count: number | null; capacity: number; soonAt: Date | null; report?: { at: Date; n: number; sensors?: true }; unknown?: true }

type Card = {
  kind: 'kerb' | 'car_park'
  approx_bays: number
  occupied: number
  next_free_at: string | null
  fullness: { level: number; at: string; n?: number } | null
  /** Council bay sensors (CBD), only sent when the feed is fresh. */
  sensors?: { free: number; total: number; at: string } | null
  official?: boolean
}

const REPORT: { tone: Tone; label: string }[] = [
  { tone: 'free', label: 'Mostly free' },
  { tone: 'free', label: 'Half full' },
  { tone: 'soon', label: 'Nearly full' },
  { tone: 'full', label: 'Full' },
]

/** What a driver there can answer: kerbs two-way (0 "Spaces free" / 3 "Full"), car parks four levels. */
export const reportChoices = (kind: Card['kind']) => kind === 'kerb'
  ? [{ level: 0, label: 'Spaces free' }, { level: 3, label: 'Full' }]
  : ['Nearly empty', 'About half', 'Nearly full', 'Full'].map((label, level) => ({ level, label }))
const KERB_LABEL = ['Spaces free', 'Spaces free', 'Nearly full', 'Full']

/** Imported station car parks hold 50 as a placeholder for "size not known".
 *  ponytail: so a real 50 reads as unknown too; a null column would fix that. */
export const sizeUnknown = (s: { official?: boolean; kind: Card['kind']; approx_bays: number }) =>
  !!s.official && s.kind === 'car_park' && s.approx_bays === 50

/** A reading this old says nothing about now. */
const STALE_MS = 180 * 60_000

/** Approximate only: never names bays. Only a fresh sensor or report can say there is room: most drivers
 *  don't log, so logged stays can only show a kerb filling up. */
export function freeState(s: Card, canPark: boolean, now: Date): Free {
  const capacity = s.approx_bays
  const soonAt = s.next_free_at ? new Date(s.next_free_at) : null
  if (!canPark) return { tone: 'no', label: 'No park', count: null, capacity, soonAt: null }
  const size = sizeUnknown(s) ? 'Number of spaces unknown' : capacity === 1 ? '~1 space' : `~${capacity} spaces`
  const unknown: Free = { tone: 'unknown', label: size, count: null, capacity, soonAt: null, unknown: true }
  const stale = (at: string) => now.getTime() - new Date(at).getTime() >= STALE_MS
  // Sensors measure every bay, so they beat reports and stays, unless a driver reported after the last reading.
  const sn = s.sensors
  if (sn && sn.total > 0 && !(s.fullness && new Date(s.fullness.at) > new Date(sn.at))) {
    if (stale(sn.at)) return unknown
    const report = { at: new Date(sn.at), n: sn.total, sensors: true as const }
    return sn.free > 0
      ? { tone: 'free', label: `~${sn.free} free`, count: sn.free, capacity: sn.total, soonAt, report }
      : { tone: 'full', label: 'Full', count: 0, capacity: sn.total, soonAt, report }
  }
  if (s.fullness) {
    if (stale(s.fullness.at)) return unknown
    const level = Math.min(3, Math.max(0, s.fullness.level))
    const r = REPORT[level]
    const label = s.kind === 'kerb' ? KERB_LABEL[level] : r.label
    const report = { at: new Date(s.fullness.at), n: s.fullness.n ?? 1 }
    return { tone: r.tone, label, count: null, capacity, soonAt, report }
  }
  // A car park's logged stays say little about how full it is (most drivers never log): unknown until someone reports.
  if (s.kind === 'car_park') return unknown
  const count = Math.max(0, capacity - s.occupied)
  if (count > 0) return unknown
  if (soonAt) return { tone: 'soon', label: soonAt > now ? `Free ${formatUntil(soonAt, now)}` : 'Free soon', count, capacity, soonAt }
  return { tone: 'full', label: 'Full', count, capacity, soonAt: null }
}

/** "5 MIN AGO" for report lines (mono caps). */
export function agoLabel(at: Date, now: Date): string {
  const m = Math.floor((now.getTime() - at.getTime()) / 60_000)
  return m < 1 ? 'JUST NOW' : m < 60 ? `${m} MIN AGO` : `${Math.floor(m / 60)} H AGO`
}

/** How old the count is, for the sheet's meta line: "updated 2 min ago", "last seen 40 min ago" (over 30 min).
 *  Null when the count has no report behind it (stay-based). */
export function countAge(f: Free, now: Date): { text: string; old: boolean } | null {
  if (!f.report || f.tone === 'no') return null
  const m = Math.max(0, Math.floor((now.getTime() - f.report.at.getTime()) / 60_000))
  const ago = m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ago`
  return m > 30 ? { text: `last seen ${ago}`, old: true }
    : { text: m < 1 ? 'updated just now' : `updated ${ago}`, old: false }
}

/** Sort order for "Longest stay": minutes left, longest first; null (can't park) last, Infinity (no limit) first. */
export const compareStay = (a: number | null, b: number | null) =>
  a === b ? 0 : a === null ? 1 : b === null ? -1 : a === Infinity ? -1 : b === Infinity ? 1 : b - a

/** "I need N hours": a spot passes if you could stay that long from now. Can't-park never passes. */
export const longEnough = (minutesLeft: number | null, need: number | null) =>
  need === null || (minutesLeft !== null && minutesLeft >= need)

/** "Add 30 min": minutes to add to a stay ending at `expires`, capped by the sign's end (null = no limit).
 *  0 = the sign allows no more (the server takes 5 min or more). */
export function extendBy(expires: Date, signEnd: Date | null, now: Date, want = 30): number {
  if (!signEnd) return want
  const from = Math.max(expires.getTime(), now.getTime())
  const room = Math.floor((signEnd.getTime() - from) / 60_000)
  return room >= 5 ? Math.min(want, room) : 0
}

/** "How long are you staying?" choices in minutes, capped by what the sign allows from now (the server takes 15 min to 24 h).
 *  A cap that isn't a round choice is offered as its own last option ("Until 15:40"). Empty when under 15 min are left. */
export function stayOptions(minutesLeft: number | null): number[] {
  if (minutesLeft === null || minutesLeft < 15) return []
  const cap = Math.floor(minutesLeft)
  const round = [30, 60, 120, 180, 240].filter((m) => m <= cap)
  return cap < 240 && !round.includes(cap) ? [...round, cap] : round
}
