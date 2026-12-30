// City of Gold Coast open data (Parking Bays layer) -> official spots. CC BY 3.0 (layer metadata): credit "Contains City of Gold Coast data".
// npm run import:gc [-- --dry-run]. Same env as import-com.ts.
// Spots north of -28.175 are evaluated in Brisbane time with QLD holidays (regionAt in src/rules.ts): keep them inside that line.
import { RuleSchema, type Rule } from '../src/rules.ts'
import { centroid, kerbLines, type OfficialSpot } from './import-com.ts'

const SERVICES = 'https://services.arcgis.com/3vStCH7NDoBOZ5zn/arcgis/rest/services'
const LAYER = `${SERVICES}/ParkingBays/FeatureServer/0`

export type GcBay = { type: string; desc: string | null; street: string | null; suburb: string | null; lat: number; lng: number }

const DOW: Record<string, number> = { MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6, SUN: 7 }
const ALL = [1, 2, 3, 4, 5, 6, 7]
const UNRESTRICTED_DESC = new Set(['', 'UNRESTRICTED', 'NO LIMIT', 'NO SIGN'])

// A second restriction on the sign that we can't model: a zone, a no-stopping window (NSAT), a sub-hour limit, or bays for some drivers only.
const RESTRICTED = /\bNSAT\b|\bZONE\b|\bONLY\b|\bEXCEPTED\b|\d\/\d+P\b/

const TIME = String.raw`(\d{1,2}(?:[:.]\d{2})?\s*(?:AM|PM)|12\s*NOON|NOON|MIDNIGHT)`
const RANGE = new RegExp(`${TIME}\\s*(?:-|TO)\\s*${TIME}`)

/** "9AM" -> "09:00", "5:30PM" -> "17:30", "12NOON" -> "12:00", "MIDNIGHT" -> "00:00". */
export function hhmm(t: string): string | null {
  const s = t.replace(/\s/g, '')
  if (s.endsWith('NOON')) return '12:00'
  if (s === 'MIDNIGHT') return '00:00'
  const m = /^(\d{1,2})(?:[:.](\d{2}))?(AM|PM)$/.exec(s)
  if (!m || +m[1] < 1 || +m[1] > 12) return null
  const h = (+m[1] % 12) + (m[3] === 'PM' ? 12 : 0)
  return `${String(h).padStart(2, '0')}:${m[2] ?? '00'}`
}

/** Day words in a chunk -> ISO days. No day words, DAILY or MON-SUN -> every day. null if it names something we can't read. */
export function chunkDays(s: string): number[] | null {
  const days = new Set<number>()
  const rest = s.replace(/\b(MON|TUE|WED|THU|FRI|SAT|SUN)\w*\s*-\s*(MON|TUE|WED|THU|FRI|SAT|SUN)\w*/g, (_, a, b) => {
    for (let d = DOW[a]; ; d = (d % 7) + 1) { days.add(d); if (d === DOW[b]) break }
    return ' '
  }).replace(/\b(MON|TUE|WED|THU|FRI|SAT|SUN)\w*/g, (_, a) => { days.add(DOW[a]); return ' ' })
  if (/\b(WEEKDAYS?|WEEKENDS?|SCHOOL|EVENT)\b/.test(rest)) return null
  return days.size ? [...days].sort() : ALL
}

/**
 * One bay's type + sign text -> rules. [] = unrestricted. null = can't read it, skip the spot.
 * "SAT, SUN & PUBLIC HOLS" -> days 6, 7, 8 (8 = public holidays).
 */
export function parseBay(type: string, desc: string | null): Rule[] | null {
  const d = (desc ?? '').toUpperCase().replace(/\s+/g, ' ').trim()
  if (type === 'UNRESTRICTED') return UNRESTRICTED_DESC.has(d) ? [] : null
  const hours = /^(\d+) HOUR TIMED$/.exec(type)
  if (!hours || !d || RESTRICTED.test(d)) return null
  const signP = /\b(\d+)P\b/.exec(d)
  if (signP && signP[1] !== hours[1]) return null // type and sign disagree: trust neither
  const allDay = /\bALL DAY\b/.test(d) || (!!signP && !/\d/.test(d.replace(signP[0], ''))) // "8P SAT, SUN": all day on those days
  // Split "2P 9AM-5PM MON-FRI, 9AM-12NOON SAT" into one chunk per time range; days after a range belong to it.
  const chunks = allDay ? [d] : d.split(/[,&]|\bAND\b/).reduce<string[]>((acc, part) => {
    if (RANGE.test(part) || !acc.length) acc.push(part); else acc[acc.length - 1] += ' ' + part
    return acc
  }, [])
  const rules: Rule[] = []
  for (const c of chunks) {
    const range = RANGE.exec(c)
    const start = allDay ? '00:00' : range && hhmm(range[1]), end = allDay ? '00:00' : range && hhmm(range[2])
    const days = chunkDays(c.replace(/PUBLIC HOL\w*|INCLUDING/g, ' '))
    if (!start || !end || !days) return null
    if (days.length < 7 && /PUBLIC HOL/.test(c)) days.push(8)
    const r = RuleSchema.safeParse({
      type: 'timed', days, start_time: start, end_time: end,
      max_stay_min: +hours[1] * 60, public_holidays_excepted: false, // cautious: the sign applies
    })
    if (!r.success) return null
    rules.push(r.data)
  }
  return rules
}

/** A council Traffic Area: its limit applies on every street inside, signed or not, unless a sign says otherwise. */
export type TrafficArea = { rule: Rule; ring: number[][] }

/** "3P 9-5 MF" -> rule, "4P 9-5" -> every day. null = event days only, or not in force. */
export function areaRule(name: string, interval: string): Rule | null {
  if (/MERMAID BEACH TO BURLEIGH/.test(name)) return null // in the layer, but the City postponed it (checked 30 Dec 2026)
  const m = /^(\d)P 9-5( MF)?$/.exec(interval.trim())
  return m && RuleSchema.parse({
    type: 'timed', days: m[2] ? [1, 2, 3, 4, 5] : ALL, start_time: '09:00', end_time: '17:00',
    max_stay_min: +m[1] * 60, public_holidays_excepted: false,
  })
}

const inRing = ({ lat, lng }: { lat: number; lng: number }, ring: number[][]) =>
  ring.reduce((inside, [x, y], i) => {
    const [px, py] = ring[(i || ring.length) - 1]
    return (y > lat) !== (py > lat) && lng < ((px - x) * (lat - y)) / (py - y) + x ? !inside : inside
  }, false)

const title = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
// Calibration knob: one spot per ~200 m stretch of a street, so a long road isn't one pin in its middle.
const CELL_DEG = 0.002

/** One spot per (street, suburb, rules, ~200 m cell). Bays we can't read are skipped. */
export function transform(bays: GcBay[], areas: TrafficArea[] = []): { spots: OfficialSpot[]; skipped: Map<string, number> } {
  const skipped = new Map<string, number>()
  const groups = new Map<string, { bays: GcBay[]; rules: Rule[] }>()
  for (const b of bays) {
    let rules = parseBay(b.type, b.desc)
    // Even a bay listed as "Unrestricted": the area's limit is the cautious reading.
    if (rules && !rules.length) rules = areas.filter((a) => inRing(b, a.ring)).slice(0, 1).map((a) => a.rule)
    if (!rules || !b.street) {
      const why = `${b.type} | ${b.desc ?? ''}`
      skipped.set(why, (skipped.get(why) ?? 0) + 1)
      continue
    }
    const key = [b.street, b.suburb, JSON.stringify(rules), Math.floor(b.lat / CELL_DEG), Math.floor(b.lng / CELL_DEG)].join('|')
    const g = groups.get(key) ?? { bays: [], rules }
    g.bays.push(b)
    groups.set(key, g)
  }
  const spots = [...groups].map(([key, g]): OfficialSpot => {
    const pts = g.bays.map((b) => ({ lat: b.lat, lng: b.lng }))
    const [street, suburb] = key.split('|')
    return {
      ref: `gc:${key}`,
      label: `${title(street)}, ${title(suburb ?? '')}`.slice(0, 120),
      ...centroid(pts),
      approx_bays: Math.min(50, g.bays.length),
      rules: g.rules,
      kerb: kerbLines(pts),
    }
  })
  return { spots, skipped }
}

type Feature = { properties: { PARKING_TYPE: string; DESCRIPTION: string | null; STREET_NAME: string | null; SUBURB: string | null }; geometry: { coordinates: number[][][] } | null }

async function fetchBays(): Promise<GcBay[]> {
  const out: GcBay[] = []
  for (let offset = 0; ; offset += 2000) {
    const q = new URLSearchParams({
      where: "PARKING_TYPE = 'UNRESTRICTED' OR PARKING_TYPE LIKE '% HOUR TIMED'",
      outFields: 'PARKING_TYPE,DESCRIPTION,STREET_NAME,SUBURB', outSR: '4326', f: 'geojson',
      orderByFields: 'OBJECTID', resultOffset: String(offset), resultRecordCount: '2000',
    })
    const res = await fetch(`${LAYER}/query?${q}`)
    if (!res.ok) throw new Error(`Gold Coast bays: HTTP ${res.status}`)
    const { features } = (await res.json()) as { features: Feature[] }
    for (const f of features) {
      const ring = f.geometry?.coordinates[0]
      if (!ring?.length) continue
      const p = f.properties
      out.push({
        type: p.PARKING_TYPE, desc: p.DESCRIPTION, street: p.STREET_NAME, suburb: p.SUBURB,
        lng: ring.reduce((s, c) => s + c[0], 0) / ring.length, lat: ring.reduce((s, c) => s + c[1], 0) / ring.length,
      })
    }
    if (features.length < 2000) return out
  }
}

async function fetchAreas(): Promise<TrafficArea[]> {
  const res = await fetch(`${SERVICES}/Traffic_Area/FeatureServer/0/query?where=1%3D1&outFields=TRAFFIC_AREA,PARKING_INTERVAL&outSR=4326&f=geojson`)
  if (!res.ok) throw new Error(`Gold Coast traffic areas: HTTP ${res.status}`)
  const { features } = (await res.json()) as { features: { properties: { TRAFFIC_AREA: string; PARKING_INTERVAL: string }; geometry: { coordinates: number[][][] } }[] }
  const areas = features.flatMap(({ properties: p, geometry }) => {
    const rule = areaRule(p.TRAFFIC_AREA, p.PARKING_INTERVAL)
    console.log(`  area ${rule ? p.PARKING_INTERVAL : 'not used'}: ${p.TRAFFIC_AREA}`)
    return rule ? [{ rule, ring: geometry.coordinates[0] }] : []
  })
  if (areas.length < 6) throw new Error(`Only ${areas.length} traffic areas; feed looks changed, not importing`) // six in force, Dec 2026
  return areas
}

async function main() {
  const [bays, areas] = await Promise.all([fetchBays(), fetchAreas()])
  const { spots, skipped } = transform(bays, areas)
  const nSkipped = [...skipped.values()].reduce((a, b) => a + b, 0)
  console.log(`${bays.length} bays -> ${spots.length} spots, ${spots.filter((s) => s.kerb).length} with kerb lines; skipped ${nSkipped} bays`)
  for (const [why, n] of [...skipped].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`  ${n} skipped: ${why}`)
  if (spots.length < 740) // about 10% under the 831 of Dec 2026: spots missing from the feed get removed
    throw new Error(`Only ${spots.length} spots; feed looks broken, not importing`)
  if (process.argv.includes('--dry-run')) return

  const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Set EXPO_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  const { createClient } = await import('@supabase/supabase-js')
  const db = createClient(url, key, { auth: { persistSession: false } })
  const { data, error } = await db.rpc('import_official', { p_spots: spots, p_source: 'gc' })
  if (!error) await db.from('official_imports').upsert({ source: 'gc', imported_at: new Date().toISOString() }).throwOnError()
  if (error) throw error
  console.log('imported', data)
}

if (import.meta.main) await main()
