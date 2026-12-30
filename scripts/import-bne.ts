// Brisbane City Council open data ("Parking - Sign locations", one point per sign) -> official spots.
// CC BY 4.0: credit "Contains Brisbane City Council data". npm run import:bne [-- --dry-run]. Same env as import-com.ts.
// Spots are evaluated in Brisbane time with QLD holidays (regionAt in src/rules.ts).
import { RuleSchema, type Rule } from '../src/rules.ts'
import { distanceM } from '../src/geo.ts'
import { centroid, kerbLines, type OfficialSpot } from './import-com.ts'
import { chunkDays, hhmm } from './import-gc.ts'

const EXPORT = 'https://data.brisbane.qld.gov.au/api/explore/v2.1/catalog/datasets/parking-sign-locations/exports/json'

export type BneSign = { type: string; times: string | null; dir?: string | null; street: string | null; suburb: string | null; lat: number; lng: number }
type Window = { days: number[]; start: string; end: string }

const ALL = [1, 2, 3, 4, 5, 6, 7]
const ALL_DAY: Window = { days: ALL, start: '00:00', end: '00:00' }
const TIME = String.raw`(\d{1,2}(?:[:.]\d{2})?\s*(?:AM|PM)|12\s*NOON|NOON|MIDNIGHT)`
const RANGE = new RegExp(`^${TIME}\\s*-\\s*${TIME}$`)

/**
 * "MON-FRI:8am-5:30pm ,SAT:8am-12noon" -> windows. No text on a parking sign = all day, every day.
 * School days: `school` says what to do (overlays read them as Mon-Fri, the cautious side; parking signs skip).
 * Event days and "all other times" are dropped for overlays (the app doesn't model events) and skip parking signs.
 * Returns null when anything can't be read.
 */
export function parseTimes(text: string | null, overlay: boolean): Window[] | null {
  if (text === null) return overlay ? null : [ALL_DAY] // a "Specified Times" sign with no times is unreadable
  const out: Window[] = []
  for (const chunk of text.toUpperCase().split(',')) {
    if (!chunk.trim()) continue
    const i = chunk.indexOf(':')
    if (i < 0) return null
    const dayText = chunk.slice(0, i).trim(), timeText = chunk.slice(i + 1).trim()
    if (/EVENT|OTHER/.test(dayText)) { if (overlay) continue; return null }
    let days: number[] | null
    if (/SCHOOL/.test(dayText)) { if (!overlay) return null; days = [1, 2, 3, 4, 5] }
    else if (/^(|NULL|DAILY|AT ALL TIMES)$/.test(dayText)) days = ALL // blank and "null" days: every day (cautious)
    // Only day names, dashes and "&" (chunkDays reads text with no day names as every day).
    else days = /^((MON|TUE|WED|THU|FRI|SAT|SUN)\w*|[\s&-])+$/.test(dayText) ? chunkDays(dayText) : null
    if (!days) return null
    if (/^(-|NULL-NULL)?$/.test(timeText)) { if (dayText !== 'AT ALL TIMES') return null; out.push({ ...ALL_DAY, days }); continue }
    // "6-9am": the start takes the end's am/pm, unless that puts it after the end ("11-1pm" = 11am).
    const bare = /^(\d{1,2}(?:[:.]\d{2})?)\s*-\s*(.+?(AM|PM))$/.exec(timeText)
    let range = timeText
    if (bare) { range = `${bare[1]}${bare[3]}-${bare[2]}`; const a = hhmm(`${bare[1]}${bare[3]}`), b = hhmm(bare[2]); if (a && b && a >= b) range = `${bare[1]}AM-${bare[2]}` }
    const m = RANGE.exec(range.replace(/\s+/g, ' '))
    const start = m && hhmm(m[1]), end = m && hhmm(m[2])
    if (!start || !end) return null
    out.push({ days, start, end })
  }
  return out.length ? out : null
}

const STAY: Record<string, number> = { '1/4': 15, '1/2': 30 }

/**
 * One sign -> what it says. park: a sign you can park under (rules may be [] = no limit). overlay: a part-time
 * no stopping / no parking / clearway on the same stretch. zone: a taxi, bus or loading zone (null = times we can't read). null: can't read it. 'ignore': not about free kerb parking.
 * ponytail: "any time" no-stopping and clearway signs are ignored (they mark corners and driveways, and would wipe out whole stretches);
 * use parking-line-locations geometry to place them if a spot shows parking where it shouldn't.
 */
export function parseSign(type: string, times: string | null): { park: Rule[] } | { overlay: Rule[] } | { zone: Rule[] | null } | null | 'ignore' {
  const t = type.trim()
  const make = (rule: Omit<Rule, 'days' | 'start_time' | 'end_time' | 'public_holidays_excepted'>, overlay: boolean) => {
    const ws = parseTimes(times, overlay)
    if (!ws) return null
    const rules: Rule[] = []
    for (const w of ws) {
      const r = RuleSchema.safeParse({ ...rule, days: w.days, start_time: w.start, end_time: w.end, public_holidays_excepted: false })
      if (!r.success) return null
      rules.push(r.data)
    }
    return rules
  }
  let m = /^(\d+|1\/4|1\/2)P (Parallel|Angle)$/.exec(t) ?? /^P (10) Minute Parallel$/.exec(t)
  if (m) {
    const min = STAY[m[1]] ?? (t.includes('Minute') ? +m[1] : +m[1] * 60)
    const rules = make({ type: 'timed', max_stay_min: min }, false)
    return rules && { park: rules }
  }
  if ((m = /^(\d+)P (Meter|Pay By App)$/.exec(t))) {
    const rules = make({ type: 'metered', max_stay_min: +m[1] * 60 }, false)
    return rules && { park: rules }
  }
  if (t === 'P (No Limit)' || t === 'P Angle (No Limit)') return times === null ? { park: [] } : null
  const block = t === 'No Stopping Specified Times' ? 'no_stopping' : t === 'No Parking Specified Times' ? 'no_parking'
    : /^Clearway.*Specified Times$/.test(t) ? 'clearway'
    : /^(Clearway C|C Tow Away)$/.test(t) && times !== null && !/^\s*AT ALL TIMES/i.test(times) ? 'clearway' : null
  if (block) {
    const rules = make({ type: block, max_stay_min: null }, true)
    return rules && { overlay: rules }
  }
  const zone = /^(Taxi|Bus) Zone/.test(t) ? 'no_stopping' : /^Loading Zone/.test(t) ? 'loading' : null
  if (zone) return { zone: make({ type: zone, max_stay_min: null }, true) }
  return 'ignore'
}

const title = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
// Calibration knobs: one spot per ~200 m stretch (as Gold Coast); ~6 m of kerb per car; a lone sign guesses a few cars.
const CELL_DEG = 0.002, M_PER_CAR = 6, LONE_SIGN_CARS = 4

// Signs on one post are drawn up to ~0.4 m apart; the next nearest pairs are metres away. Opposite arrows are different bays.
const SAME_POST_M = 1
const sameBays = (a: BneSign, b: BneSign) =>
  a.street === b.street && distanceM(a, b) <= SAME_POST_M && ![a.dir, b.dir].sort().join().startsWith('Left,Right')

const kerbLength = (k: [number, number][][]) => k.reduce((s, [a, b]) => s + distanceM({ lat: a[0], lng: a[1] }, { lat: b[0], lng: b[1] }), 0)

// A part-time restriction this close along the street joins the parking even across a cell edge.
const NEAR_M = 50

/** One spot per (street, suburb, ~200 m cell, rules); part-time overlays in the same cell, or on the same street within NEAR_M of its signs,
 *  join every spot there, zones only the parking on their own post. */
export function transform(signs: BneSign[]): { spots: OfficialSpot[]; skipped: Map<string, number> } {
  const skipped = new Map<string, number>()
  const skip = (why: string) => skipped.set(why, (skipped.get(why) ?? 0) + 1)
  const overlays = new Map<string, { cell: string; sign: BneSign; rules: Rule[] | null }[]>() // by street; null = can't read it
  const groups = new Map<string, { cell: string; street: string; suburb: string; signs: BneSign[]; rules: Rule[] }>()
  const zones = signs.flatMap((sign) => {
    const r = parseSign(sign.type, sign.times)
    return r && r !== 'ignore' && 'zone' in r ? [{ sign, rules: r.zone }] : []
  })
  for (const s of signs) {
    if (!s.street || !s.suburb) continue
    const cell = [s.street, s.suburb, Math.floor(s.lat / CELL_DEG), Math.floor(s.lng / CELL_DEG)].join('|')
    const r = parseSign(s.type, s.times)
    if (r === 'ignore' || (r && 'zone' in r)) continue
    if (r === null || 'overlay' in r) {
      if (r || !/^(\d|1\/|P )/.test(s.type)) { // an overlay we can't read taints its stretch
        const o = overlays.get(s.street) ?? []
        o.push({ cell, sign: s, rules: r && r.overlay })
        overlays.set(s.street, o)
      }
      if (r === null) skip(`${s.type} | ${s.times ?? ''}`)
      continue
    }
    const shared = zones.filter((z) => sameBays(s, z.sign))
    if (shared.some((z) => !z.rules)) { skip("shares its post with a zone we can't read"); continue }
    const park = [...r.park, ...shared.flatMap((z) => z.rules ?? [])]
    const key = `${cell}|${JSON.stringify(park)}`
    const g = groups.get(key) ?? { cell, street: s.street, suburb: s.suburb, signs: [], rules: park }
    g.signs.push(s)
    groups.set(key, g)
  }
  const spots: OfficialSpot[] = []
  for (const [key, g] of groups) {
    const near = (overlays.get(g.street) ?? []).filter((o) => o.cell === g.cell || g.signs.some((s) => distanceM(s, o.sign) <= NEAR_M))
    if (near.some((o) => !o.rules)) { skip('stretch has an unreadable part-time restriction'); continue }
    const seen = new Set<string>()
    const rules = [...g.rules, ...near.flatMap((o) => o.rules ?? [])].filter((r) => { const k = JSON.stringify(r); return !seen.has(k) && !!seen.add(k) })
    const pts = g.signs.map((s) => ({ lat: s.lat, lng: s.lng }))
    const kerb = kerbLines(pts)
    spots.push({
      ref: `bne:${key}`,
      label: `${title(g.street)}, ${title(g.suburb)}`.slice(0, 120),
      ...centroid(pts),
      approx_bays: Math.max(1, Math.min(50, kerb ? Math.round(kerbLength(kerb) / M_PER_CAR) : LONE_SIGN_CARS)),
      rules,
      kerb,
    })
  }
  return { spots, skipped }
}

type Row = {
  parkingrestrictiontype: string | null; parkingrestrictiondaysandtimes: string | null
  street: string | null; suburb: string | null; signdirection: string | null; geo_point_2d: { lat: number; lon: number } | null
}

async function fetchSigns(): Promise<BneSign[]> {
  const res = await fetch(EXPORT)
  if (!res.ok) throw new Error(`Brisbane signs: HTTP ${res.status}`)
  const rows = (await res.json()) as Row[]
  return rows.filter((r) => r.geo_point_2d && r.parkingrestrictiontype).map((r) => ({
    type: r.parkingrestrictiontype!, times: r.parkingrestrictiondaysandtimes, dir: r.signdirection,
    street: r.street, suburb: r.suburb, lat: r.geo_point_2d!.lat, lng: r.geo_point_2d!.lon,
  }))
}

async function main() {
  const signs = await fetchSigns()
  const { spots, skipped } = transform(signs)
  const nSkipped = [...skipped.values()].reduce((a, b) => a + b, 0)
  console.log(`${signs.length} signs -> ${spots.length} spots, ${spots.filter((s) => s.kerb).length} with kerb lines; skipped ${nSkipped}`)
  for (const [why, n] of [...skipped].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`  ${n} skipped: ${why}`)
  if (spots.length < 4100) // about 10% under the 4634 of Dec 2026: spots missing from the feed get removed
    throw new Error(`Only ${spots.length} spots; feed looks broken, not importing`)
  if (process.argv.includes('--dry-run')) return

  const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Set EXPO_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  const { createClient } = await import('@supabase/supabase-js')
  const db = createClient(url, key, { auth: { persistSession: false } })
  const { data, error } = await db.rpc('import_official', { p_spots: spots, p_source: 'bne' })
  if (!error) await db.from('official_imports').upsert({ source: 'bne', imported_at: new Date().toISOString() }).throwOnError()
  if (error) throw error
  console.log('imported', data)
}

if (import.meta.main) await main()
