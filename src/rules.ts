// Parking rule schema + evaluation in the spot's local time (signs are local). Times are shown in the phone's own zone,
// so "move by 15:40" matches its clock and its reminders. Pure, no React/Expo imports.
import { z } from 'zod'
import { QLD_PUBLIC_HOLIDAYS, VIC_PUBLIC_HOLIDAYS } from './holidays.ts'

const REGIONS = {
  VIC: { tz: 'Australia/Melbourne', holidays: VIC_PUBLIC_HOLIDAYS },
  QLD: { tz: 'Australia/Brisbane', holidays: QLD_PUBLIC_HOLIDAYS }, // no daylight saving
}
export type Region = keyof typeof REGIONS

/** Which rulebook a spot follows. ponytail: QLD = north of -28.175 (southernmost Gold Coast bay is -28.1724), east of 138°E;
 *  a few Tweed Heads (NSW) blocks fall in it. Everything else is VIC; add a region per state as councils come in. */
export const regionAt = ({ lat, lng }: { lat: number; lng: number }): Region =>
  lat > -28.175 && lng > 138 ? 'QLD' : 'VIC'

/** Which council import a kerb spot came from (official_imports.source); cards don't carry it. Assumes Brisbane City's
 *  spots are all north of -27.7 and Gold Coast's all south of it. */
export const importSource = (p: { lat: number; lng: number }) =>
  regionAt(p) === 'VIC' ? 'com' : p.lat > -27.7 ? 'bne' : 'gc'

/** "Council data imported 3 Dec": when ParkTill copied it, not when anyone checked the sign. Council kerbs only. */
export const dataDateText = (sp: { official: boolean; kind: string }, imported?: Date | null) =>
  imported && sp.official && sp.kind !== 'car_park' ? `Council data imported ${imported.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}` : null

/** The City of Melbourne feed has no clearway or no-stopping signs, so an OK verdict on its kerbs needs this next to it.
 *  Replaces the other "Check the sign" on the same screen. */
export const clearwayNote = (sp: { official: boolean; kind: string; lat: number; lng: number }, canPark: boolean) =>
  canPark && sp.official && sp.kind !== 'car_park' && importSource(sp) === 'com' ? "Clearways aren't in council data. Check the sign." : null

export const RULE_TYPES = [
  'timed', 'metered', 'permit', 'loading', 'disabled', 'no_parking', 'no_stopping', 'clearway',
] as const
export type RuleType = (typeof RULE_TYPES)[number]

// Strictest first. Anything other than timed/metered means a regular driver cannot park.
export const BLOCKING: readonly RuleType[] = ['no_stopping', 'clearway', 'no_parking', 'loading', 'permit', 'disabled']

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/, 'Use HH:MM') // Postgres `time` returns HH:MM:SS

export const RuleSchema = z
  .object({
    type: z.enum(RULE_TYPES),
    days: z.array(z.number().int().min(1).max(8)).min(1), // ISO weekday, 1 = Mon; 8 = also on public holidays
    start_time: hhmm,
    end_time: hhmm, // end <= start means it runs past midnight; equal means all day
    max_stay_min: z.number().int().min(1).max(24 * 60).nullable(),
    public_holidays_excepted: z.boolean(),
  })
  .refine((r) => r.type !== 'timed' || r.max_stay_min !== null, {
    message: 'Timed parking needs a max stay', path: ['max_stay_min'],
  })
  .refine((r) => !BLOCKING.includes(r.type) || r.max_stay_min === null, {
    message: 'Only timed or metered parking has a max stay', path: ['max_stay_min'],
  })
export type Rule = z.infer<typeof RuleSchema>

export type Verdict =
  | { canPark: false; because: RuleType; until: Date | null } // until = when parking opens again
  // until null = no limit in the next week; meterFrom = a meter starts before `until` while it's free now
  // meterTo = when the meter running now stops (back-to-back meter windows count as one), if before `until`
  | { canPark: true; until: Date | null; limitedBy: Rule | null; metered: boolean; meterFrom: Date | null; meterTo: Date | null }

// ---------- timezone helpers (Intl only, no date library) ----------

const fmts = new Map<string | undefined, Intl.DateTimeFormat>()
const fmtFor = (tz?: string) => {
  let f = fmts.get(tz)
  if (!f) fmts.set(tz, (f = new Intl.DateTimeFormat('en-AU', {
    timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  })))
  return f
}

type Wall = { y: number; m: number; d: number; h: number; min: number }

/** Wall clock in `tz`; undefined = the phone's zone. */
function wallOf(t: number, tz?: string): Wall & { s: number } {
  const p: Record<string, number> = {}
  for (const { type, value } of fmtFor(tz).formatToParts(t)) if (type !== 'literal') p[type] = Number(value)
  return { y: p.year, m: p.month, d: p.day, h: p.hour, min: p.minute, s: p.second }
}

/** UTC ms for a wall-clock time in `tz`. Two passes settle the DST offset.
 *  Cached: every spot asks for the same few wall times ("Mon 08:00"), and formatToParts is slow on Hermes
 *  (300 spots took ~3 s on a dev build). */
const wallCache = new Map<string, number>()
function fromWall({ y, m, d, h, min }: Wall, tz: string): number {
  const asUtc = Date.UTC(y, m - 1, d, h, min)
  const key = `${tz}|${asUtc}`
  let t = wallCache.get(key)
  if (t !== undefined) return t
  if (wallCache.size > 5000) wallCache.clear() // a week of distinct sign times is a few hundred
  t = asUtc
  for (let i = 0; i < 2; i++) {
    const w = wallOf(t, tz)
    t = asUtc - (Date.UTC(w.y, w.m - 1, w.d, w.h, w.min, w.s) - t)
  }
  wallCache.set(key, t)
  return t
}

function addDays(w: Wall, n: number): Wall {
  const dt = new Date(Date.UTC(w.y, w.m - 1, w.d + n))
  return { ...w, y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() }
}

const isoDow = (w: Wall) => new Date(Date.UTC(w.y, w.m - 1, w.d)).getUTCDay() || 7
const dateKey = (w: Wall) => `${w.y}-${String(w.m).padStart(2, '0')}-${String(w.d).padStart(2, '0')}`
const hm = (s: string) => s.split(':').map(Number) as [number, number]

// ---------- evaluation ----------

type Window = { rule: Rule; start: number; end: number }

const LOOKAHEAD_DAYS = 8

let lastToday: { t: number; tz: string; w: Wall } = { t: NaN, tz: '', w: { y: 0, m: 0, d: 0, h: 0, min: 0 } }
/** All windows touching [from, from + LOOKAHEAD_DAYS], as UTC ms. */
function windows(rules: Rule[], from: number, region: Region): Window[] {
  const { tz, holidays } = REGIONS[region]
  // Every spot in one pass asks for the same `from`: keep the last answer.
  if (lastToday.t !== from || lastToday.tz !== tz) lastToday = { t: from, tz, w: wallOf(from, tz) }
  const today = lastToday.w
  const out: Window[] = []
  for (const rule of rules) {
    const [sh, sm] = hm(rule.start_time)
    const [eh, em] = hm(rule.end_time)
    const overnight = eh * 60 + em <= sh * 60 + sm
    let last: Window | null = null
    for (let i = -1; i <= LOOKAHEAD_DAYS; i++) { // -1 catches overnight windows that started yesterday
      const day = addDays(today, i)
      const holiday = holidays.has(dateKey(day))
      if (!rule.days.includes(isoDow(day)) && !(holiday && rule.days.includes(8))) continue
      if (rule.public_holidays_excepted && holiday) continue
      const start = fromWall({ ...day, h: sh, min: sm }, tz)
      const end = fromWall({ ...(overnight ? addDays(day, 1) : day), h: eh, min: em }, tz)
      if (end <= from) continue
      // Back-to-back windows of one rule ("2P Anytime") are one continuous restriction.
      if (last && start <= last.end) last.end = end
      else out.push((last = { rule, start, end }))
    }
  }
  return out.sort((a, b) => a.start - b.start)
}

const strictness = (t: RuleType) => BLOCKING.indexOf(t)

/** allow: bay types this driver may use (accessible permit, loading), so they stop blocking. */
export function evaluate(rules: Rule[], now: Date = new Date(), region: Region = 'VIC', allow: readonly RuleType[] = []): Verdict {
  const t = now.getTime()
  const ws = windows(rules, t, region)
  const blocks = ws.filter((w) => BLOCKING.includes(w.rule.type) && !allow.includes(w.rule.type))

  // Blocked right now: strictest active block wins; open again when chained blocks end.
  const activeBlocks = blocks.filter((w) => w.start <= t && t < w.end)
  if (activeBlocks.length) {
    const because = activeBlocks.map((w) => w.rule.type).sort((a, b) => strictness(a) - strictness(b))[0]
    let until = Math.max(...activeBlocks.map((w) => w.end))
    for (let moved = true; moved; ) {
      moved = false
      for (const b of blocks) if (b.start <= until && b.end > until) { until = b.end; moved = true }
    }
    const horizon = t + LOOKAHEAD_DAYS * 864e5
    return { canPark: false, because, until: until >= horizon ? null : new Date(until) }
  }

  // Can park: the earliest of the next block starting, or a max stay running out.
  // The clock on a time limit only runs while its window is in force (park at 7am under 2P 8-6 -> until 10am),
  // and it does not restart when one limited rule hands straight over to another (2P 7-19 then 2P 19-22).
  let until = Infinity
  let limitedBy: Rule | null = null
  const nextBlock = blocks.find((w) => w.start > t)
  if (nextBlock) until = nextBlock.start
  const limited = ws.filter((w) => w.rule.max_stay_min !== null)
  for (const w of limited) {
    let chainStart = w.start
    for (let moved = true; moved; ) {
      moved = false
      for (const x of limited) if (x.start < chainStart && x.end >= chainStart) { chainStart = x.start; moved = true }
    }
    // Already past this rule's limit when it starts -> must move as it starts.
    const deadline = Math.max(Math.max(t, chainStart) + w.rule.max_stay_min! * 60_000, w.start)
    if (deadline < w.end && deadline < until) { until = deadline; limitedBy = w.rule }
  }
  const metered = ws.some((w) => w.rule.type === 'metered' && w.start <= t && t < w.end)
  const nextMeter = metered ? undefined : ws.find((w) => w.rule.type === 'metered' && w.start > t && w.start < until)
  let meterEnd = -Infinity
  if (metered) {
    meterEnd = t
    for (let moved = true; moved; ) {
      moved = false
      for (const w of ws) if (w.rule.type === 'metered' && w.start <= meterEnd && w.end > meterEnd) { meterEnd = w.end; moved = true }
    }
  }
  if (until !== Infinity && limitedBy === null && nextBlock) limitedBy = nextBlock.rule
  return {
    canPark: true, until: until === Infinity ? null : new Date(until), limitedBy, metered,
    meterFrom: nextMeter ? new Date(nextMeter.start) : null,
    meterTo: metered && meterEnd < until && meterEnd < t + LOOKAHEAD_DAYS * 864e5 ? new Date(meterEnd) : null, // always-on meter runs to the horizon: no end
  }
}

// ---------- display ----------

const DAY = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const TYPE_LABEL: Record<RuleType, string> = {
  timed: '', metered: 'Meter', permit: 'Permit zone', loading: 'Loading zone', disabled: 'Disabled only',
  no_parking: 'No parking', no_stopping: 'No stopping', clearway: 'Clearway',
}

/** "Mon–Fri", "Sat Sun", "Mon Wed Fri" */
export function formatDays(days: number[]): string {
  if (days.includes(8)) return `${formatDays(days.filter((x) => x !== 8))} & public hols`
  const d = [...new Set(days)].sort((a, b) => a - b)
  if (d.length === 7) return 'Every day'
  const contiguous = d.length > 2 && d.every((x, i) => i === 0 || x === d[i - 1] + 1)
  return contiguous ? `${DAY[d[0]]}–${DAY[d[d.length - 1]]}` : d.map((x) => DAY[x]).join(' ')
}

const shortTime = (s: string) => clockText(Number(s.slice(0, 2)), Number(s.slice(3, 5)))

/** "2P", "30min", "" for no max stay. */
export const stayLabel = (r: Rule) =>
  r.max_stay_min === null ? '' : r.max_stay_min % 60 === 0 ? `${r.max_stay_min / 60}P` : `${r.max_stay_min}min`

/** The rule to draw for a verdict: the limiting one if you can park, else the one stopping you. */
// Red-sign rules. When you can park, the glyph shows what lets you, never the red sign that ends it.
const RED: readonly RuleType[] = ['loading', 'no_parking', 'no_stopping', 'clearway']

/** The rule whose sign stands for the verdict: the time limit you're on, else a non-red rule in force now.
 *  Undefined when nothing applies yet (01:45 before a 07:00 loading zone): callers draw a plain green P. */
export function verdictRule(v: Verdict, rules: Rule[], now: Date = new Date(), region: Region = 'VIC'): Rule | undefined {
  if (!v.canPark) return rules.find((r) => r.type === v.because)
  if (v.limitedBy && !RED.includes(v.limitedBy.type)) return v.limitedBy
  const t = now.getTime()
  return windows(rules, t, region).find((w) => w.start <= t && !RED.includes(w.rule.type))?.rule
}

/** Label for the rule that ends your parking, so it doesn't read as in force: "Ends 07:00 • Loading zone", "Ends 10:00 • 2P limit". */
export function endsLabel(v: Verdict, now: Date = new Date()): string | null {
  if (!v.canPark || !v.until || !v.limitedBy) return null
  const r = v.limitedBy
  return `Ends ${formatUntil(v.until, now)} • ${BLOCKING.includes(r.type) ? TYPE_LABEL[r.type] : `${stayLabel(r)} limit`}`
}

/** Reads like the sign: "2P Meter 08:00–18:00 Mon–Fri" */
export function formatRule(r: Rule): string {
  const stay = stayLabel(r)
  const time = r.start_time === r.end_time ? 'Anytime' : `${shortTime(r.start_time)}–${shortTime(r.end_time)}`
  return [stay, TYPE_LABEL[r.type], time, formatDays(r.days), r.public_holidays_excepted ? '(not public hols)' : '']
    .filter(Boolean).join(' ')
}

// Menu > Time: 12-hour unless the driver picks 24-hour (localStorage 'clock' = '24', read at launch in _layout).
let clock24 = false
export const setClock24 = (on: boolean) => { clock24 = on }
export const isClock24 = () => clock24
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** "6:30pm" / "7am", or "18:30" / "07:00" in 24-hour mode. */
function clockText(h: number, m: number): string {
  const mm = String(m).padStart(2, '0')
  if (clock24) return `${String(h).padStart(2, '0')}:${mm}`
  return `${h % 12 || 12}${m ? `:${mm}` : ''}${h % 24 < 12 ? 'am' : 'pm'}` // sign end "24:00" -> 12am
}

/** "3:40pm" today, "Mon 10am" otherwise (device zone). */
export function formatUntil(d: Date, now: Date = new Date()): string {
  const sameDay = dateKey(wallOf(d.getTime())) === dateKey(wallOf(now.getTime()))
  const t = clockText(d.getHours(), d.getMinutes())
  return sameDay ? t : `${WEEKDAY[d.getDay()]} ${t}`
}

/** Short pin label: "2P" when the full limit applies from now, else park-until "16:30" / "Tue 08:00"; "No stopping", "No limit".
 *  Daytime 2P pins would otherwise all read the same time; a time now flags a spot cut short. Colour carries how long. */
export function pinLabel(v: Verdict, now: Date = new Date()): string {
  if (!v.canPark) return TYPE_LABEL[v.because]
  if (v.until === null) return v.metered ? 'Meter' : 'No limit'
  const r = v.limitedBy
  if (r?.max_stay_min && v.until.getTime() - now.getTime() === r.max_stay_min * 60_000) return stayLabel(r)
  return formatUntil(v.until, now)
}

/** The map's label from the sign. Nothing on file = a plain "P", never "No limit" (same test as the sheet's "No sign on file"). */
export const mapLabel = (rules: Rule[], v: Verdict, now: Date) => (rules.length ? pinLabel(v, now) : 'P')

/** Time left until `until`, floored at 0: "2h", "1h52", "8m". */
export function duration(until: Date, now: Date = new Date()): string {
  const mins = Math.max(0, Math.round((until.getTime() - now.getTime()) / 60_000))
  return mins >= 60 ? `${Math.floor(mins / 60)}h${mins % 60 ? String(mins % 60).padStart(2, '0') : ''}` : `${mins}m`
}

/** Rule types where the car is towed, not just fined. Only clearways: the council data has no separate tow-away type. */
export const TOWED: readonly RuleType[] = ['clearway']

/** Start of the next tow-away window (clearway) after `from`, or one in force at `from` (then `from` itself). Null if none within a week. */
export function nextTow(rules: Rule[], from: Date, region: Region = 'VIC'): Date | null {
  const t = from.getTime()
  const w = windows(rules, t, region).find((x) => TOWED.includes(x.rule.type))
  return w ? new Date(Math.max(w.start, t)) : null
}

/** "2-hour limit", "30-min limit": the sign's "2P" in words. */
const limitText = (r: Rule) => (r.max_stay_min! % 60 === 0 ? `${r.max_stay_min! / 60}-hour limit` : `${r.max_stay_min}-min limit`)

/** Hero copy: head "Until 15:40" / "No stopping", sub "1h52 • 2P limit" / "Until 18:30". */
export function verdictText(v: Verdict, now: Date = new Date()): { head: string; sub: string } {
  if (!v.canPark) return { head: TYPE_LABEL[v.because], sub: (v.until ? `${TYPE_LABEL[v.because]} until ${formatUntil(v.until, now)}` : `${TYPE_LABEL[v.because]}, all week`) + (TOWED.includes(v.because) ? '. You can be towed.' : '') }
  const meter = v.meterFrom ? `Meter from ${formatUntil(v.meterFrom, now)}` : ''
  if (!v.until) return { head: v.metered ? 'Meter, no time limit' : 'No time limit', sub: meter || 'Nothing on the sign for a week' }
  const r = v.limitedBy
  const why = !r ? '' : BLOCKING.includes(r.type) ? `${TYPE_LABEL[r.type]} from ${formatUntil(v.until, now)}${TOWED.includes(r.type) ? ': towed' : ''}` : limitText(r)
  return { head: `Until ${formatUntil(v.until, now)}`, sub: [duration(v.until, now), meter, why].filter(Boolean).join(' • ') }
}

export type Step = { at: Date | null; label: string; tone: 'go' | 'stop' | null }

/** The spot sheet's timeline: now, then what changes and when. `allow` must be the list the verdict was evaluated with. */
export function stepsFor(rules: Rule[], v: Verdict, region: Region = 'VIC', allow: readonly RuleType[] = [], carPark = false): Step[] {
  const out: Step[] = []
  const starts = (r: Rule | null): Step['tone'] => r && BLOCKING.includes(r.type) ? 'stop' : null
  const change = (r: Rule | null) => r && BLOCKING.includes(r.type) ? `${TYPE_LABEL[r.type]} starts${TOWED.includes(r.type) ? ', towed' : ''}` : 'Time limit ends'
  if (!v.canPark) {
    out.push({ at: null, label: TYPE_LABEL[v.because], tone: 'stop' })
    if (v.until) {
      out.push({ at: v.until, label: 'You can park again', tone: 'go' })
      const after = evaluate(rules, v.until, region, allow)
      if (after.canPark && after.until) out.push({ at: after.until, label: change(after.limitedBy), tone: starts(after.limitedBy) })
    }
    return out
  }
  out.push({ at: null, label: v.metered ? (carPark ? 'Pay to park' : 'Pay at the meter') : 'Free to park', tone: 'go' })
  if (v.meterFrom && (!v.until || v.meterFrom < v.until)) out.push({ at: v.meterFrom, label: 'Meter starts', tone: null })
  if (v.meterTo) out.push({ at: v.meterTo, label: 'Meter ends, free after', tone: null })
  if (v.until) {
    out.push({ at: v.until, label: change(v.limitedBy), tone: starts(v.limitedBy) })
    const after = evaluate(rules, v.until, region, allow)
    if (!after.canPark && after.until) out.push({ at: after.until, label: 'You can park again', tone: 'go' })
  }
  return out.slice(0, 4)
}

/** Whether the sheet's timeline adds anything over the hero: not for the plain "now, then the limit ends" pair. */
export const timelineAdds = (steps: Step[]) =>
  steps.length > 2 || (steps.length === 2 && steps.some((x) => x.tone === 'stop' || x.label.startsWith('Meter') || x.label === 'You can park again'))

/** Parked screen, under "Staying until": why the time is what it is, and what follows ("Clearway starts at 4:30pm. You can be towed.",
 *  "After 6:30pm: you can park again."). Overdue: warns if a clearway is in force now. */
export function stayNotes(rules: Rule[], start: Date, until: Date, now: Date, region: Region = 'VIC'): string[] {
  if (now >= until) {
    const v = evaluate(rules, now, region)
    return !v.canPark && TOWED.includes(v.because) ? [`${TYPE_LABEL[v.because]} is on. You can be towed.`] : []
  }
  const v = evaluate(rules, start, region)
  const r = v.canPark && v.until && Math.abs(v.until.getTime() - until.getTime()) < 60_000 ? v.limitedBy : null
  const out: string[] = []
  if (r) out.push(BLOCKING.includes(r.type) ? `${TYPE_LABEL[r.type]} starts at ${formatUntil(until, now)}.${TOWED.includes(r.type) ? ' You can be towed.' : ''}` : `That's the ${limitText(r)}.`)
  const after = evaluate(rules, until, region)
  if (!after.canPark && after.until) out.push(`After ${formatUntil(after.until, now)}: you can park again.`)
  return out
}

/** When a checked-in car must move: the sign's limit at check-in time, capped by the 4 h auto check-out. */
export function moveBy(v: Verdict, expiresAt: Date): Date {
  return v.canPark && v.until && v.until < expiresAt ? v.until : expiresAt
}

/** "Confirmed today 09:12", "Confirmed Mon 09:12", "Confirmed 3 Nov". */
export function confirmedLabel(at: Date, now: Date = new Date(), verb = 'Confirmed'): string {
  if (now.getTime() - at.getTime() > 6 * 864e5) {
    return `${verb} ${new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short' }).format(at)}`
  }
  const t = formatUntil(at, now)
  return `${verb} ${t.includes(' ') ? '' : 'today '}${t}`
}

/** Meter price in cents per hour, as shown: 320 -> "$3.20/h". */
/** Apps Australian councils use for meters. Empty = coins or card at the meter. */
export const PAY_APPS = ['PayStay', 'EasyPark', 'CellOPark', 'PayByPhone'] as const;
/** pay_app values that mean the meter itself, only one way (stored as text like the apps; no migration). */
export const METER_PAY = { Coins: 'coins only', Card: 'card only' } as const;
/** An app to open, not a meter-only value. */
export const isPayApp = (v: string | null): v is string => !!v && !(v in METER_PAY);
export const formatPrice = (cents: number) => `$${(cents / 100).toFixed(2)}/h`

type LatLng = { lat: number; lng: number }
const inPoly = ({ lat, lng }: LatLng, poly: [number, number][]) => {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ay, ax] = poly[i], [by, bx] = poly[j]
    if (ay > lat !== by > lat && lng < ((bx - ax) * (lat - ay)) / (by - ay) + ax) inside = !inside
  }
  return inside
}
// City of Melbourne meter fees (melbourne.vic.gov.au/kerbside-parking-and-fees, read 2026-12-13), cents/h.
// Central city = Hoddle Grid plus north to Dudley/William/Victoria St, south of the river to Clarendon St/City Rd/
// Southbank Blvd/St Kilda Rd, west to Siddeley St. Vertices sit ~40 m outside the boundary streets so they count as inside.
// ponytail: hand-traced from the council's segment data; edge streets may land on the wrong side, drivers fix via Update.
const COM_CENTRAL: [number, number][] = [
  [-37.8099, 144.9494], [-37.8081, 144.9541], [-37.8058, 144.9533], [-37.8053, 144.9545], [-37.8057, 144.9600],
  [-37.8063, 144.9640], [-37.8070, 144.9700], [-37.8074, 144.9719], [-37.8152, 144.9755], [-37.8200, 144.9708],
  [-37.8237, 144.9712], [-37.8247, 144.9670], [-37.8231, 144.9640], [-37.8251, 144.9616], [-37.8276, 144.9587],
  [-37.8282, 144.9570], [-37.8235, 144.9563], [-37.8238, 144.9505], [-37.8212, 144.9505], [-37.8210, 144.9542],
  [-37.8136, 144.9510],
]
// Southbank (river, St Kilda Rd, Dorcas St, Clarendon St/West Gate Fwy): off-peak starts at 4pm, not 7pm.
const SOUTHBANK: [number, number][] = [[-37.8228, 144.9555], [-37.8196, 144.9700], [-37.8195, 144.9725], [-37.8320, 144.9730], [-37.8325, 144.9600], [-37.8285, 144.9555]]
const COM_RATES = { central: { peak: 730, off: 420 }, outside: { peak: 420, off: 210 } }

/** Council meter rate at a City of Melbourne spot: peak weekdays until 7pm (4pm in Southbank), off-peak after and on weekends. */
export function comRate(at: LatLng, now: Date) {
  const rates = COM_RATES[inPoly(at, COM_CENTRAL) ? 'central' : 'outside']
  const offFrom = inPoly(at, SOUTHBANK) ? 16 : 19
  const w = wallOf(now.getTime(), REGIONS.VIC.tz)
  const peak = isoDow(w) <= 5 && w.h < offFrom
  return { cents: peak ? rates.peak : rates.off, peak, rates, offFrom }
}

type Priced = LatLng & { pay_zone: string | null; price_cents_per_hour: number | null; price_reported_at: string | null }
/** Meter price now. CoM spots (pay_zone set) use the council rate, unless a driver reported a price in the same
 *  peak/off-peak band: that report wins. Other spots show the driver report or nothing. */
export function meterPrice(s: Priced, now: Date = new Date()) {
  const reported = s.price_cents_per_hour
  if (!s.pay_zone) return reported === null ? null : { cents: reported, reported: true, com: null }
  const com = comRate(s, now)
  const same = reported !== null && s.price_reported_at !== null && comRate(s, new Date(s.price_reported_at)).peak === com.peak
  return { cents: same ? reported : com.cents, reported: same, com }
}

/** "3", "3.2", "$3.20" -> cents; null if not a price or over $20/h (the DB cap). */
export function parsePrice(text: string): number | null {
  const m = text.trim().replace(/^\$/, '').match(/^(\d{1,2})(?:\.(\d{1,2}))?$/)
  if (!m) return null
  const cents = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'))
  return cents <= 2000 ? cents : null
}

/** When to send the move-car reminder: `leadMin` before `until`, or in a minute if that's already past; null once `until` has gone. */
export function reminderAt(until: Date, now: Date = new Date(), leadMin = 10): Date | null {
  const t = now.getTime()
  if (until.getTime() <= t + 60_000) return null
  return new Date(Math.max(until.getTime() - leadMin * 60_000, t + 60_000))
}

/** When to send the tow alert, or null if the stay ends well before the clearway. Stays are capped in whole minutes at the
 *  clearway's start, so one that runs right up to it ends up to a minute early: that still needs the alert. */
export const towAlertAt = (tow: Date | null, expires: Date, now: Date, leadMin: number): Date | null =>
  tow && tow.getTime() <= expires.getTime() + 60_000 ? reminderAt(tow, now, leadMin) : null

// Sign order: earliest first day, then earliest start.
export const sortRules = (rules: Rule[]): Rule[] =>
  [...rules].sort((a, b) => Math.min(...a.days) - Math.min(...b.days) || a.start_time.localeCompare(b.start_time))

// Digits typed into a time field -> "HH:MM", colon inserted for the driver ("0830" -> "08:30").
// A leading 3-9, or a first pair over 23, can only be a one-digit hour: pad it ("730" -> "07:30").
export function typedTime(v: string): string {
  let d = v.replace(/\D/g, '')
  if (/^[3-9]/.test(d) || (d.length > 1 && Number(d.slice(0, 2)) > 23)) d = '0' + d
  d = d.slice(0, 4)
  return d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d
}

/** 12-hour field: digits plus am/pm -> "HH:MM", '' if not a time. "730" is 7:30, "7" is 7:00. 0 is always am, 13-23 always pm. */
export function time12(v: string, pm: boolean): string {
  const d = v.replace(/\D/g, '')
  const h = Number(d.length > 2 ? d.slice(0, -2) : d)
  const m = d.length > 2 ? Number(d.slice(-2)) : 0
  if (!d || d.length > 4 || h > 23 || m > 59) return ''
  const h24 = h === 0 || h > 12 ? h : (h % 12) + (pm ? 12 : 0)
  return `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** "HH:MM" (from typedTime) -> its next time after now on the device clock: "09:00" at 23:00 is tomorrow 09:00. Null if not a full time. */
export function nextAt(hhmm: string, now: Date): Date | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm)
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null
  const d = new Date(now)
  d.setHours(Number(m[1]), Number(m[2]), 0, 0)
  if (d <= now) d.setDate(d.getDate() + 1)
  return d
}

const QUARTER = 15 * 60_000
/** Arriving stepper: to the next/previous quarter hour. At or before now -> null ("Now"); never past 48 h ahead. */
export function stepArrival(at: Date | null, now: Date, dir: 1 | -1): Date | null {
  const b = (at ?? now).getTime()
  const t = dir > 0 ? Math.floor(b / QUARTER) * QUARTER + QUARTER : Math.ceil(b / QUARTER) * QUARTER - QUARTER
  if (t <= now.getTime()) return null
  return t - now.getTime() > 48 * 3_600_000 ? at : new Date(t)
}
