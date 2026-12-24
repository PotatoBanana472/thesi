// Train station park-and-rides from OpenStreetMap (ODbL): credit "© OpenStreetMap contributors".
// npm run import:pnr [-- --dry-run]. Same env as import-com.ts.
// They come in as car parks (kind 'car_park') with no rules: drivers report how full they are.
import { readFileSync } from 'node:fs'
import { distanceM } from '../src/geo.ts'
import type { OfficialSpot } from './import-com.ts'

// overpass-api.de has banned this machine; the others are often down. First one that answers wins.
const MIRRORS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
]
const BBOXES = ['-38.4,144.3,-37.35,145.8', '-28.1,152.6,-26.95,153.4'] // Melbourne, SEQ
const NEAR_STATION_M = 1000 // calibration knob: drops trailheads and shopping-centre P&Rs far from a train
const DEFAULT_BAYS = 50
// Counts OSM lacks, by OSM id. Public Transport Victoria, Train Car Park dataset (2013), CC BY 4.0.
// Only stations with a single car park here: the dataset gives one total per station.
const KNOWN_BAYS: Record<string, number> = {
  w10631556: 676, // East Malvern
  w12460964: 413, // Frankston
  w25699283: 107, // Moonee Ponds
  w31954775: 364, // Pakenham
  w46342322: 292, // Murrumbeena
  w84719803: 70, // Kooyong
  w85546043: 353, // Bayswater
  w107693055: 122, // Sandringham
  w182936544: 214, // Mount Waverley
  w201513558: 255, // Yarraman
  w201705913: 590, // Hallam
  w395921785: 300, // Heidelberg
  w474296926: 125, // Canterbury
  w641044685: 6, // Merri
  w641099885: 159, // Regent
  w1023107880: 26, // Darebin
  w1212630005: 261, // Preston
  r951995: 486, // Coolaroo
  r19270519: 444, // South Morang
}

export type OsmParking = { type: string; id: number; center?: { lat: number; lon: number }; lat?: number; lon?: number; tags: Record<string, string> }
type Station = [name: string, lat: number, lng: number]

export function transform(els: OsmParking[], stations: Station[]): OfficialSpot[] {
  const out: OfficialSpot[] = []
  for (const e of els) {
    const lat = e.center?.lat ?? e.lat, lng = e.center?.lon ?? e.lon
    if (lat === undefined || lng === undefined) continue
    if (/^(private|no)$/.test(e.tags.access ?? '')) continue // customers = train passengers here, keep
    let near: Station | null = null, best = Infinity
    for (const s of stations) {
      const d = distanceM({ lat, lng }, { lat: s[1], lng: s[2] })
      if (d < best) { best = d; near = s }
    }
    if (!near || best > NEAR_STATION_M) continue
    const cap = parseInt(e.tags.capacity ?? '', 10)
    out.push({
      ref: `pnr:${e.type[0]}${e.id}`,
      label: (e.tags.name ?? `${near[0]} Station car park`).slice(0, 120),
      lat, lng,
      approx_bays: Number.isFinite(cap) ? Math.min(2000, Math.max(1, cap)) : KNOWN_BAYS[`${e.type[0]}${e.id}`] ?? DEFAULT_BAYS,
      rules: [], kerb: null, kind: 'car_park',
    })
  }
  return out
}

async function overpass(bbox: string): Promise<OsmParking[]> {
  const q = `[out:json][timeout:120];nwr[amenity=parking][park_ride~"^(yes|train|bus|tram)"](${bbox});out center tags;`
  for (const m of MIRRORS) {
    try {
      const res = await fetch(m, { method: 'POST', body: new URLSearchParams({ data: q }), signal: AbortSignal.timeout(150_000) })
      const text = await res.text()
      if (res.ok && text.startsWith('{')) return (JSON.parse(text) as { elements: OsmParking[] }).elements
      console.log(`${m}: HTTP ${res.status}, trying the next mirror`)
    } catch (e) { console.log(`${m}: ${(e as Error).message}, trying the next mirror`) }
  }
  throw new Error(`No Overpass mirror answered for ${bbox}`)
}

async function main() {
  const stations = JSON.parse(readFileSync(new URL('../src/stations.json', import.meta.url), 'utf8')) as Station[]
  const els = (await Promise.all(BBOXES.map(overpass))).flat()
  const spots = transform(els, stations)
  console.log(`${els.length} park-and-rides -> ${spots.length} near a station, ${spots.filter((s) => s.approx_bays !== DEFAULT_BAYS).length} with a capacity`)
  if (spots.length < 100) throw new Error(`Only ${spots.length} car parks; feed looks broken, not importing`)
  if (process.argv.includes('--dry-run')) return

  const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Set EXPO_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  const { createClient } = await import('@supabase/supabase-js')
  const db = createClient(url, key, { auth: { persistSession: false } })
  const { data, error } = await db.rpc('import_official', { p_spots: spots, p_source: 'pnr' })
  if (!error) await db.from('official_imports').upsert({ source: 'pnr', imported_at: new Date().toISOString() }).throwOnError()
  if (error) throw error
  console.log('imported', data)
}

if (import.meta.main) await main()
