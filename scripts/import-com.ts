// City of Melbourne open data -> official spots. CC BY 4.0: credit "Contains City of Melbourne open data".
// Run weekly: npm run import:com [-- --dry-run]. Needs EXPO_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
// (service key stays on the machine that runs this, never in the app or an EXPO_PUBLIC_ var).
import { RuleSchema, type Rule } from '../src/rules.ts'

const BASE = 'https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets'

type Plate = { parkingzone: number; restriction_days: string; time_restrictions_start: string; time_restrictions_finish: string; restriction_display: string }
type Link = { parkingzone: number; onstreet: string | null; streetfrom: string | null; streetto: string | null; segment_id: number }
type Sensor = { zone_number: number | null; kerbsideid: number | null; location: { lat: number; lon: number } }
type Bay = { roadsegmentid: number; kerbsideid: string | null; latitude: number; longitude: number }
/** Road corridor outline per street segment (seg_id = roadsegmentid): the street's true direction. */
type Corridor = { seg_id: string | number; geo_shape: { geometry: { type: string; coordinates: number[][][][] } } | null }
type Meter = { latitude: number; longitude: number }
export type Feed = { plates: Plate[]; links: Link[]; sensors: Sensor[]; bays: Bay[]; corridors?: Corridor[]; meters?: Meter[] }

/**
 * Street direction (radians, x east / y north) = the corridor outline's longest edge: a corridor is a long thin
 * polygon whose long sides are the kerbs. Bays alone tilt the fit when few or bunched; the road outline doesn't.
 */
export function corridorAngle(c: Corridor): number | null {
  const g = c.geo_shape?.geometry
  if (!g) return null
  const rings = g.type === 'Polygon' ? [g.coordinates as unknown as number[][][]] : g.coordinates as unknown as number[][][][]
  const k = Math.cos((rings[0][0][0][1] * Math.PI) / 180) * M_PER_DEG
  let best = 0, t: number | null = null
  for (const ring of rings.flat()) for (let i = 1; i < ring.length; i++) {
    const dx = (ring[i][0] - ring[i - 1][0]) * k, dy = (ring[i][1] - ring[i - 1][1]) * M_PER_DEG
    if (Math.hypot(dx, dy) > best) { best = Math.hypot(dx, dy); t = Math.atan2(dy, dx) }
  }
  return t
}
/** Painted kerb: one straight line per kerb, endpoints as [lat, lng]. */
export type Kerb = [number, number][][]
export type OfficialSpot = { ref: string; label: string; lat: number; lng: number; approx_bays: number; rules: Rule[]; kerb: Kerb | null; kind?: 'kerb' | 'car_park' }

const DOW: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }

/** "Mon-Fri" -> [1..5], "Sat" -> [6]. null if unreadable. */
export function parseDays(s: string): number[] | null {
  const [a, b = a] = s.split('-').map((x) => DOW[x.trim()])
  if (!a || !b || b < a) return null
  return Array.from({ length: b - a + 1 }, (_, i) => a + i)
}

/**
 * One sign plate -> a rule, or null for codes we can't read. Codes read off the feed's times and places (Dec 2026):
 * FP15/FP1P = free 15 min / 1P (FP = free, inside metered zones); QP = quarter-hour park (1/4P);
 * SP = school drop-off (only at school times, beside Docklands Primary): shown as No Parking, which in Vic allows a 2-min drop-off.
 */
export function parsePlate(p: Plate): Rule | null {
  const code = p.restriction_display.trim()
  const hours = /^(MP|FP)?(\d+)P$/.exec(code) // MP2P meter 2P, FP2P free 2P, 2P
  const quarter = code === 'QP' || code === 'FP15'
  const maxStay = hours ? Number(hours[2]) * 60 : quarter ? 15 : null
  const type = hours ? (hours[1] === 'MP' ? 'metered' : 'timed')
    : quarter ? 'timed'
    : code === 'SP' ? 'no_parking'
    : /^LZ\d+$/.test(code) ? 'loading' // max stay applies to commercial vehicles only
    : code === 'PP' ? 'permit'
    : /^DP\d+P$/.test(code) ? 'disabled'
    : null
  const days = parseDays(p.restriction_days)
  if (!type || !days) return null
  const r = RuleSchema.safeParse({
    type, days,
    start_time: p.time_restrictions_start.slice(0, 5),
    end_time: p.time_restrictions_finish.slice(0, 5),
    max_stay_min: maxStay,
    public_holidays_excepted: false, // feed doesn't say; assume the sign applies (the cautious reading)
  })
  return r.success ? r.data : null
}

export const centroid = (pts: { lat: number; lng: number }[]) => ({
  lat: pts.reduce((s, p) => s + p.lat, 0) / pts.length,
  lng: pts.reduce((s, p) => s + p.lng, 0) / pts.length,
})

const M_PER_DEG = 111320
// A council meter this close (median over the spot's bays) means a plain "2P" there is probably paid. Errol St: 15 m.
const METER_M = 30
// Calibration knobs: lines shorter than this are hard to see and tap, so those spots keep their plate;
// bays spread wider than this across the street sit on both kerbs (a road is ~8 m+ kerb to kerb);
// one kerb's bays sit within ONE_KERB_M of its line, wider means a corner or bend (the fit cuts diagonally across the road).
const MIN_LINE_M = 10, TWO_KERBS_M = 8, ONE_KERB_M = 4

/**
 * Bay points -> kerb lines: fit the street's direction (principal axis), then one line per kerb along it.
 * Null when the bays don't make a clear line (too few, too short, or a blob), and the spot keeps its plate.
 * ponytail: straight lines; fine for the CBD grid, follow road-segment geometry if curved streets look wrong.
 */
export function kerbLines(pts: { lat: number; lng: number }[], axisPts = pts, axisAngle: number | null = null): Kerb | null {
  if (pts.length < 2) return null
  const c = centroid(pts), k = Math.cos((c.lat * Math.PI) / 180) * M_PER_DEG
  const toXY = (p: { lat: number; lng: number }) => [(p.lng - c.lng) * k, (p.lat - c.lat) * M_PER_DEG]
  const xy = pts.map(toXY)
  // Direction from axisPts (the whole street segment when known): a few bays alone tilt the fit, and zones
  // sharing a segment then draw lines that cross each other.
  const ac = toXY(centroid(axisPts))
  let sxx = 0, syy = 0, sxy = 0
  for (const [x, y] of axisPts.map(toXY)) { sxx += (x - ac[0]) ** 2; syy += (y - ac[1]) ** 2; sxy += (x - ac[0]) * (y - ac[1]) }
  const t = axisAngle ?? Math.atan2(2 * sxy, sxx - syy) / 2, ux = Math.cos(t), uy = Math.sin(t)
  const along = xy.map(([x, y]) => x * ux + y * uy), across = xy.map(([x, y]) => y * ux - x * uy)
  const span = (v: number[]) => Math.max(...v) - Math.min(...v)
  if (span(along) < MIN_LINE_M || span(across) > span(along) / 2) return null
  const mid = (Math.max(...across) + Math.min(...across)) / 2
  const sides = span(across) > TWO_KERBS_M ? [(v: number) => v < mid, (v: number) => v >= mid] : [() => true]
  const r6 = (n: number) => Math.round(n * 1e6) / 1e6
  const lines: Kerb = []
  for (const onSide of sides) {
    const idx = across.map((v, i) => (onSide(v) ? i : -1)).filter((i) => i >= 0)
    const a = idx.map((i) => along[i])
    if (span(a) < MIN_LINE_M || span(idx.map((i) => across[i])) > ONE_KERB_M) continue
    const off = idx.reduce((s, i) => s + across[i], 0) / idx.length
    lines.push([Math.min(...a), Math.max(...a)].map((s): [number, number] =>
      [r6(c.lat + (s * uy + off * ux) / M_PER_DEG), r6(c.lng + (s * ux - off * uy) / k)]))
  }
  return lines.length ? lines : null
}

/** Do council meters stand beside these bays? */
function byMeter(pts: { lat: number; lng: number }[], meters: Meter[]) {
  const d = pts.map((p) => Math.min(...meters.map((m) =>
    Math.hypot((p.lng - m.longitude) * M_PER_DEG * Math.cos((p.lat * Math.PI) / 180), (p.lat - m.latitude) * M_PER_DEG))))
  return d.sort((a, b) => a - b)[d.length >> 1] <= METER_M
}

const group = <T, K>(xs: T[], key: (x: T) => K) => {
  const m = new Map<K, T[]>()
  for (const x of xs) m.set(key(x), [...(m.get(key(x)) ?? []), x])
  return m
}

/** One spot per (zone, street segment). Zones with any unreadable plate are skipped whole, so no spot shows half its rules. */
/** Also returns which spot each sensor belongs to (by ref), for live counts (migration 0015). */
export function transform({ plates, links, sensors, bays, corridors = [], meters = [] }: Feed): { spots: OfficialSpot[]; skipped: string[]; sensorRefs: { kerbsideid: number; ref: string }[] } {
  const skipped: string[] = []
  const sensorRefs: { kerbsideid: number; ref: string }[] = []
  const rulesByZone = new Map<number, Rule[]>()
  const plain = new Set<Rule>() // from a bare "nP" plate: the feed doesn't say whether it's paid
  const meterZones = new Set(plates.filter((p) => p.restriction_display.trim().startsWith('MP')).map((p) => p.parkingzone))
  for (const [zone, ps] of group(plates, (p) => p.parkingzone)) {
    const rules = ps.map(parsePlate)
    const bad = ps.filter((_, i) => !rules[i]).map((p) => p.restriction_display)
    if (bad.length) skipped.push(`zone ${zone}: unreadable ${[...new Set(bad)].join(', ')}`)
    else rulesByZone.set(zone, rules as Rule[])
    ps.forEach((p, i) => { if (rules[i] && /^\d+P$/.test(p.restriction_display.trim())) plain.add(rules[i]) })
  }

  const segOfKerb = new Map(bays.filter((b) => b.kerbsideid).map((b) => [Number(b.kerbsideid), b.roadsegmentid]))
  const baysBySeg = group(bays, (b) => b.roadsegmentid)
  const angleOfSeg = new Map(corridors.map((c) => [Number(c.seg_id), corridorAngle(c)]))
  const sensorsByZone = group(sensors.filter((s) => s.zone_number && s.location), (s) => s.zone_number!)
  const linksByZone = group(links, (l) => l.parkingzone)
  const zonesBySeg = group(links, (l) => l.segment_id)

  const spots: OfficialSpot[] = []
  for (const l of links) {
    const rules = rulesByZone.get(l.parkingzone)
    if (!rules || !l.onstreet) continue
    // Best pin: this zone's sensor bays on this segment, else all its sensor bays (one-segment zone),
    // else the middle of every bay on the segment.
    const zoneSensors = sensorsByZone.get(l.parkingzone) ?? []
    let sensed = zoneSensors.filter((s) => s.kerbsideid != null && segOfKerb.get(s.kerbsideid) === l.segment_id)
    if (!sensed.length && linksByZone.get(l.parkingzone)!.length === 1) sensed = zoneSensors
    const segBays = baysBySeg.get(l.segment_id) ?? []
    // ponytail: zones sharing a segment with no sensors get the same pin; offset by kerb side if it gets crowded.
    const pts = sensed.length ? sensed.map((s) => ({ lat: s.location.lat, lng: s.location.lon }))
      : segBays.map((b) => ({ lat: b.latitude, lng: b.longitude }))
    if (!pts.length) { skipped.push(`zone ${l.parkingzone} segment ${l.segment_id}: no bay locations`); continue }
    const bayCount = sensed.length || Math.round(segBays.length / zonesBySeg.get(l.segment_id)!.length)
    const ref = `com:${l.parkingzone}:${l.segment_id}`
    // Meters on a block with an MP zone are already explained by it; otherwise a meter beside the bays is theirs.
    const paid = !zonesBySeg.get(l.segment_id)!.some((z) => meterZones.has(z.parkingzone)) && byMeter(pts, meters)
    for (const x of sensed) if (x.kerbsideid != null) sensorRefs.push({ kerbsideid: x.kerbsideid, ref })
    spots.push({
      ref,
      label: (l.streetfrom && l.streetto ? `${l.onstreet} between ${l.streetfrom} and ${l.streetto}` : l.onstreet).slice(0, 120),
      ...centroid(pts),
      approx_bays: Math.min(50, Math.max(1, bayCount)),
      rules: paid ? rules.map((r): Rule => (plain.has(r) ? { ...r, type: 'metered' } : r)) : rules,
      kerb: kerbLines(pts, segBays.length >= 2 ? segBays.map((b) => ({ lat: b.latitude, lng: b.longitude })) : pts, angleOfSeg.get(l.segment_id) ?? null),
    })
  }
  return { spots, skipped, sensorRefs }
}

async function fetchDataset<T>(id: string): Promise<T[]> {
  const res = await fetch(`${BASE}/${id}/exports/json`)
  if (!res.ok) throw new Error(`${id}: HTTP ${res.status}`)
  return res.json() as Promise<T[]>
}

async function main() {
  const [plates, links, sensors, bays, corridors, meters] = await Promise.all([
    fetchDataset<Plate>('sign-plates-located-in-each-parking-zone'),
    fetchDataset<Link>('parking-zones-linked-to-street-segments'),
    fetchDataset<Sensor>('on-street-parking-bay-sensors'),
    fetchDataset<Bay>('on-street-parking-bays'),
    fetchDataset<Corridor>('road-corridors'),
    fetchDataset<Meter>('on-street-car-parking-meters-with-location'),
  ])
  const { spots, skipped, sensorRefs } = transform({ plates, links, sensors, bays, corridors, meters })
  console.log(`${spots.length} spots, ${spots.reduce((n, s) => n + s.rules.length, 0)} rules, ${spots.filter((s) => s.kerb).length} with kerb lines; skipped ${skipped.length}`)
  for (const s of skipped) console.log(`  skipped ${s}`)
  // A broken or half-empty feed would otherwise mark every official spot removed.
  if (spots.length < 600) // about 10% under the 676 of Dec 2026
    throw new Error(`Only ${spots.length} spots; feed looks broken, not importing`)
  if (meters.length < 500) throw new Error(`Only ${meters.length} meters; paid bays would import as free, not importing`)
  if (process.argv.includes('--dry-run')) return

  const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Set EXPO_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  const { createClient } = await import('@supabase/supabase-js')
  const db = createClient(url, key, { auth: { persistSession: false } })
  const { data, error } = await db.rpc('import_official', { p_spots: spots, p_source: 'com' })
  if (!error) await db.from('official_imports').upsert({ source: 'com', imported_at: new Date().toISOString() }).throwOnError()
  if (error) throw error
  console.log('imported', data)

  // Sensor -> spot map for live counts. Only id columns: the 5-min refresh owns occupied/updated_at.
  // ponytail: sensors the council removes stay mapped; they go stale and spot_card ignores them after 45 min.
  const ids = new Map<string, number>()
  for (let from = 0; ; from += 1000) {
    const { data: page, error: e } = await db.from('spots').select('id, official_ref').like('official_ref', 'com:%').range(from, from + 999)
    if (e) throw e
    for (const r of page) ids.set(r.official_ref, r.id)
    if (page.length < 1000) break
  }
  const rows = sensorRefs.filter((r) => ids.has(r.ref)).map((r) => ({ kerbsideid: r.kerbsideid, spot_id: ids.get(r.ref)! }))
  const unique = [...new Map(rows.map((r) => [r.kerbsideid, r])).values()]
  for (let i = 0; i < unique.length; i += 1000) {
    const { error: e } = await db.from('official_sensors').upsert(unique.slice(i, i + 1000), { onConflict: 'kerbsideid' })
    if (e) throw e
  }
  console.log('sensors mapped', unique.length)
}

if (import.meta.main) await main()
