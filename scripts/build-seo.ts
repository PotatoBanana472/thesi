// Static SEO/AEO pages from live spot data: one "Free street parking in <suburb>" page per suburb, an index,
// sitemap.xml, robots.txt and llms.txt, written to web/public/ (served by the share site on Vercel).
// npm run build:seo   Env: EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (public values), SITE_URL.
// Read-only: it only calls spots_in_bbox. Counts are per street section, never per bay (~N bays).
import { mkdirSync, writeFileSync } from 'node:fs'
import { formatRule, type Rule } from '../src/rules.ts'
import { splitLabel } from '../src/geo.ts'
// Same text as OPEN_DATA_CREDIT in src/ui/index.tsx (an RN file, so not importable here).
const OPEN_DATA_CREDIT = 'Contains City of Melbourne open data (CC BY 4.0), City of Gold Coast data (CC BY 3.0), Brisbane City Council data (CC BY 4.0) and OpenStreetMap data (© OpenStreetMap contributors, ODbL).'

export type Spot = { label: string; lat: number; lng: number; approx_bays: number; rules: Rule[]; kind?: string }
type Ring = [number, number][]
type Area = { name: string; polys: Ring[][] }

const PLAY = 'https://play.google.com/apps/testing/com.thesi.app'
const CLUE = 'https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets/small-areas-for-census-of-land-use-and-employment-clue/exports/geojson'
// Areas we have council data for (lng/lat boxes). Tiles split until each returns under the RPC's 300 cap.
const REGIONS = [
  { city: 'Melbourne', box: [144.88, -37.86, 145.0, -37.77] },
  { city: 'Gold Coast', box: [153.18, -28.25, 153.56, -27.75] },
  { city: 'Brisbane', box: [152.85, -27.70, 153.25, -27.25] },
] as const

// ---- pure helpers (tested in build-seo.test.ts) ----

export const slug = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

function inRing(lng: number, lat: number, r: Ring) {
  let inside = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j]
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
export const inArea = (lng: number, lat: number, a: Area) => a.polys.some(([outer, ...holes]) => inRing(lng, lat, outer) && !holes.some((h) => inRing(lng, lat, h)))

/** Street name: "Lygon St, Carlton" (Gold Coast, Brisbane) or "Lygon St between X and Y" (Melbourne). */
export const streetOf = (label: string) => splitLabel(label.split(',')[0].trim()).title

const metered = (sp: Spot) => sp.rules.some((r) => r.type === 'metered')
const meteredOn = (sp: Spot, day: number) => sp.rules.some((r) => r.type === 'metered' && r.days.includes(day))
const sum = (xs: Spot[]) => xs.reduce((n, sp) => n + sp.approx_bays, 0)
function top<T>(xs: T[], n: number): [T, number][] {
  const m = new Map<T, number>()
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1)
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, n)
}
const limitOf = (r: Rule) => (r.max_stay_min === null ? null : r.max_stay_min % 60 === 0 ? `${r.max_stay_min / 60}P` : `${r.max_stay_min} min`)

/** Public street parking only: not car parks, and not a street signed just as a permit, loading or no-stopping zone (no meter, but not free parking). */
const isPublic = (sp: Spot) => sp.kind !== 'car_park' && sp.rules.some((r) => r.type === 'timed' || r.type === 'metered')

export function summarize(all: Spot[]) {
  const spots = all.filter(isPublic)
  const free = spots.filter((sp) => !metered(sp))
  const sunday = spots.filter((sp) => !meteredOn(sp, 7))
  const limits = top(free.flatMap((sp) => sp.rules.filter((r) => r.type === 'timed').map(limitOf).filter((l): l is string => !!l)), 3).map(([l]) => l)
  const meterHours = top(spots.flatMap((sp) => sp.rules.filter((r) => r.type === 'metered').map(formatRule)), 2).map(([m]) => m)
  const streets = [...Map.groupBy(spots, (sp) => streetOf(sp.label))].map(([name, ss]) => ({
    name, sections: ss.length, bays: sum(ss),
    meter: ss.every(metered) ? 'Yes' : ss.some(metered) ? 'Some' : 'No',
    rules: top(ss.flatMap((sp) => sp.rules.map(formatRule)), 3).map(([r]) => r),
  })).sort((a, b) => b.bays - a.bays)
  return { sections: spots.length, bays: sum(spots), freeSections: free.length, freeBays: sum(free), sundayBays: sum(sunday), limits, meterHours, streets }
}

/** import-gc skips paid bays, so on the Gold Coast "no meter" is true of the bays we have but says nothing about the rest. */
const noMeterData = (city: string) => city === 'Gold Coast'

export function faqs(place: string, s: ReturnType<typeof summarize>, city = ''): [string, string][] {
  const app: [string, string] = ['How do I know if I can park in a spot right now?', 'ParkTill reads the parking sign for you: it shows whether you can park now, until when, and roughly how many bays are free where that is known. It is free on Android.']
  if (noMeterData(city)) return [
    [`Is there free street parking in ${place}?`, `Yes. We track about ${s.freeBays} street parking bays with no meter in ${place}, on ${s.freeSections} street sections.${s.limits.length ? ` Most are time-limited: ${s.limits.join(', ')}.` : ''} Some streets also have paid bays, which are not counted here, so check the sign.`],
    app,
  ]
  const pct = (n: number) => Math.round((100 * n) / Math.max(1, s.bays))
  return [
    [`Is there free street parking in ${place}?`, s.freeBays
      ? `Yes. About ${s.freeBays} of the ~${s.bays} street parking bays we track in ${place} (${pct(s.freeBays)}%) have no meter, on ${s.freeSections} street sections.${s.limits.length ? ` Most are time-limited: ${s.limits.join(', ')}.` : ''}`
      : `Not much. All ~${s.bays} street parking bays we track in ${place} are metered at some time of the week.`],
    [`Is street parking free on Sundays in ${place}?`, `About ${s.sundayBays} of ~${s.bays} bays (${pct(s.sundayBays)}%) have no meter at any time on Sundays. Time limits can still apply, so check the sign.`],
    ...(s.meterHours.length ? [[`When do parking meters apply in ${place}?`, `The most common meter signs here are ${s.meterHours.join(' and ')}. Many streets have separate day and evening rules, so read the whole sign.`] as [string, string]] : []),
    app,
  ]
}

const CSS = `:root{--bg:#F2F1EC;--surface:#fff;--text:#16181A;--muted:#5C6166;--border:#C9C8C2;--accent:#0B6E75}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 -apple-system,system-ui,sans-serif;font-variant-numeric:tabular-nums}
main{max-width:760px;margin:0 auto;padding:16px;display:grid;gap:20px}h1{font-size:30px;line-height:1.2;margin:8px 0 0}h2{font-size:20px;margin:8px 0 0}
.muted{color:var(--muted);font-size:14px}.card{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:16px}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--border);vertical-align:top}
a{color:var(--accent)}a.btn{display:inline-block;padding:12px 20px;border-radius:12px;background:var(--accent);color:#fff;text-decoration:none;font-weight:600}
dt{font-weight:600;margin-top:12px}dd{margin:4px 0 0}ul.cols{columns:2;padding-left:20px}`

function page(o: { title: string; desc: string; path: string; body: string; ld: object[]; site: string }) {
  return `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(o.title)}</title><meta name="description" content="${esc(o.desc)}"><link rel="canonical" href="${o.site}${o.path}">
<meta property="og:title" content="${esc(o.title)}"><meta property="og:description" content="${esc(o.desc)}"><meta property="og:type" content="website">
${o.ld.map((x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('')}
<style>${CSS}</style></head><body><main>${o.body}
<footer class="muted">ParkTill: free street parking, read off the sign. ${esc(OPEN_DATA_CREDIT)} Rules change: always check the sign.
Contact <a href="mailto:thesi.parking.app@gmail.com">thesi.parking.app@gmail.com</a>.</footer></main></body></html>`
}

const cta = `<p><a class="btn" href="/#join">Get ParkTill on Android (free beta)</a></p>`

export function suburbPage(place: string, city: string, spots: Spot[], site: string, updated: string) {
  const s = summarize(spots)
  const qa = faqs(place, s, city)
  const path = `/parking/${slug(city)}/${slug(place)}/`
  const answer = qa[0][1]
  const rows = s.streets.slice(0, 40).map((st) => `<tr><td>${esc(st.name)}</td><td>~${st.bays}</td>${noMeterData(city) ? '' : `<td>${st.meter}</td>`}<td>${st.rules.map(esc).join('<br>')}</td></tr>`).join('')
  const body = `<p class="muted"><a href="/parking/">Free parking guide</a> › <a href="/parking/${slug(city)}/">${esc(city)}</a></p>
<h1>Free street parking in ${esc(place)}, ${esc(city)}</h1>
<p><strong>${esc(answer)}</strong></p>
<p class="muted">From council open data, ${s.sections} street sections, updated ${updated}.</p>${cta}
<section class="card"><h2>Common questions</h2><dl>${qa.map(([q, a]) => `<dt>${esc(q)}</dt><dd>${esc(a)}</dd>`).join('')}</dl></section>
<section><h2>Streets in ${esc(place)}</h2><table><thead><tr><th>Street</th><th>${noMeterData(city) ? 'Bays with no meter' : 'Bays'}</th>${noMeterData(city) ? '' : '<th>Meter</th>'}<th>Signs (most common)</th></tr></thead><tbody>${rows}</tbody></table>
<p class="muted">"2P" means a 2-hour limit. Bay counts are approximate.</p></section>`
  const ld = [
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qa.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Free parking guide', item: `${site}/parking/` },
      { '@type': 'ListItem', position: 2, name: city, item: `${site}/parking/${slug(city)}/` },
      { '@type': 'ListItem', position: 3, name: place, item: `${site}${path}` }] },
  ]
  return { path, html: page({ title: `Free street parking in ${place}, ${city} | ParkTill`, desc: answer, path, body, ld, site }) }
}

/** "Free street parking in Melbourne": the whole city's answer, then its suburbs. */
export function cityPage(city: string, spots: Spot[], suburbs: { place: string; path: string; bays: number }[], site: string, updated: string) {
  const s = summarize(spots)
  const qa = faqs(city, s, city)
  const path = `/parking/${slug(city)}/`
  const covers = city === 'Melbourne' ? 'Covers the City of Melbourne council area: the CBD and the inner suburbs below, not the wider metro area.' : `Covers the streets in ${city === 'Gold Coast' ? 'City of Gold Coast' : 'Brisbane City Council'} parking data, not every street.`
  const body = `<p class="muted"><a href="/parking/">Free parking guide</a></p>
<h1>Free street parking in ${esc(city)}</h1>
<p><strong>${esc(qa[0][1])}</strong></p>
<p class="muted">${esc(covers)} From council open data, ${s.sections} street sections, updated ${updated}.</p>${cta}
<section><h2>By suburb</h2><ul class="cols">${[...suburbs].sort((a, b) => a.place.localeCompare(b.place)).map((x) => `<li><a href="${x.path}">${esc(x.place)}</a> <span class="muted">~${x.bays} bays</span></li>`).join('')}</ul></section>
<section class="card"><h2>Common questions</h2><dl>${qa.map(([q, a]) => `<dt>${esc(q)}</dt><dd>${esc(a)}</dd>`).join('')}</dl></section>`
  const ld = [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Free parking guide', item: `${site}/parking/` },
    { '@type': 'ListItem', position: 2, name: city, item: `${site}${path}` }] }]
  return { path, html: page({ title: `Free street parking in ${city}, by suburb | ParkTill`, desc: qa[0][1], path, body, ld, site }) }
}

export function indexPage(list: { place: string; city: string; path: string; bays: number }[], site: string) {
  const body = `<h1>Free street parking guide</h1>
<p><strong>Where you can park for free, suburb by suburb: time limits, meter hours and Sunday rules, from council open data.</strong></p>${cta}
${[...Map.groupBy(list, (x) => x.city)].map(([city, xs]) => `<section><h2><a href="/parking/${slug(city)}/">${esc(city)}</a></h2><ul class="cols">${xs.sort((a, b) => a.place.localeCompare(b.place)).map((x) => `<li><a href="${x.path}">${esc(x.place)}</a> <span class="muted">~${x.bays} bays</span></li>`).join('')}</ul></section>`).join('')}
<section class="card"><h2>What is ParkTill?</h2><p>ParkTill is a free Android app that shows where you can park on the street right now. It reads the parking sign for you (time limit, meter, clearway, public holidays), shows roughly how many bays are free where council sensors or drivers report it, and reminds you before your time runs out. It is not a payment app.</p></section>`
  const ld = [{ '@context': 'https://schema.org', '@type': 'MobileApplication', name: 'ParkTill', operatingSystem: 'Android', applicationCategory: 'TravelApplication',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'AUD' }, description: 'Free street parking app: reads the parking sign, shows until when you can park, and reminds you before your time runs out.', url: PLAY }]
  return page({ title: 'Free street parking guide by suburb | ParkTill', desc: 'Where to park for free in Melbourne, Brisbane and the Gold Coast: time limits, meter hours and Sunday rules by suburb.', path: '/parking/', body, ld, site })
}

// ---- I/O ----

async function rpc(b: number[]): Promise<Spot[]> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new Error('Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY')
  const r = await fetch(`${url}/rest/v1/rpc/spots_in_bbox`, {
    method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ min_lng: b[0], min_lat: b[1], max_lng: b[2], max_lat: b[3] }),
  })
  if (!r.ok) throw new Error(`spots_in_bbox ${r.status}: ${await r.text()}`)
  return r.json()
}

/** Every spot in a box: quarter the box while it hits the 300 cap. */
async function allIn(b: number[]): Promise<Spot[]> {
  const got = await rpc(b)
  if (got.length < 300) return got
  const [x0, y0, x1, y1] = b, mx = (x0 + x1) / 2, my = (y0 + y1) / 2
  const parts = await Promise.all([[x0, y0, mx, my], [mx, y0, x1, my], [x0, my, mx, y1], [mx, my, x1, y1]].map(allIn))
  return parts.flat()
}

async function main() {
  const site = (process.env.SITE_URL ?? 'https://thesi-umber.vercel.app').replace(/\/$/, '')
  const updated = new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Australia/Melbourne' })
  const clue = await (await fetch(CLUE)).json() as { features: { properties: { featurenam: string }; geometry: { type: string; coordinates: any } }[] }
  const areas: Area[] = clue.features
    .filter((f) => f.properties.featurenam !== 'Melbourne (Remainder)') // scattered parkland/rail: not a suburb people search
    .map((f) => ({
      name: f.properties.featurenam.replace(/ \((Residential|Industrial)\)/, '').replace('Melbourne (CBD)', 'Melbourne CBD'),
      polys: f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates,
    }))

  const groups = new Map<string, { place: string; city: string; spots: Spot[] }>()
  for (const { city, box } of REGIONS) {
    const seen = new Set<string>()
    for (const sp of await allIn([...box])) {
      const k = `${sp.lat},${sp.lng},${sp.label}`
      if (seen.has(k) || !sp.rules.length) continue
      seen.add(k)
      const place = city === 'Melbourne' ? areas.find((a) => inArea(sp.lng, sp.lat, a))?.name : sp.label.split(',')[1]?.trim()
      if (!place) continue
      const g = groups.get(`${city}|${place}`) ?? { place, city, spots: [] }
      g.spots.push(sp)
      groups.set(`${city}|${place}`, g)
    }
  }

  const out = 'web/public'
  const list: { place: string; city: string; path: string; bays: number }[] = []
  for (const g of groups.values()) {
    if (g.spots.filter(isPublic).length < 5) continue // ponytail: thin pages hurt more than they rank; lower when data fills in
    const { path, html } = suburbPage(g.place, g.city, g.spots, site, updated)
    mkdirSync(out + path, { recursive: true })
    writeFileSync(`${out}${path}index.html`, html)
    list.push({ place: g.place, city: g.city, path, bays: sum(g.spots.filter(isPublic)) })
  }
  const cities = REGIONS.map(({ city }) => {
    const { path, html } = cityPage(city, [...groups.values()].filter((g) => g.city === city).flatMap((g) => g.spots), list.filter((x) => x.city === city), site, updated)
    writeFileSync(`${out}${path}index.html`, html)
    return path
  })
  mkdirSync(`${out}/parking`, { recursive: true })
  writeFileSync(`${out}/parking/index.html`, indexPage(list, site))
  const urls = ['/', '/terms/', '/parking/', ...cities, ...list.map((x) => x.path)]
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Melbourne' }) // the data pages are rebuilt each run
  writeFileSync(`${out}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${site}${u}</loc>${u.startsWith('/parking/') ? `<lastmod>${today}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`)
  // AI answer engines are welcome: being cited in their answers is the point (AEO).
  writeFileSync(`${out}/robots.txt`, `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`)
  writeFileSync(`${out}/llms.txt`, `# ParkTill\n\n> Free Android app for street parking in Australia: reads the parking sign (time limits, meters, clearways, public holidays), shows roughly how many bays are free where council sensors or drivers report it, and reminds you before your time runs out. Not a payment app. Covers Melbourne (City of Melbourne), Brisbane and the Gold Coast, plus spots drivers add anywhere. Formerly called Thesi.\n\n- Download (Android beta): ${PLAY}\n- Contact: thesi.parking.app@gmail.com\n\n## Free street parking by suburb\n\n${list.map((x) => `- [${x.place}, ${x.city}](${site}${x.path}): ~${x.bays} bays tracked`).join('\n')}\n`)
  console.log(`${list.length} suburb pages, ${[...groups.values()].reduce((n, g) => n + g.spots.length, 0)} spots -> ${out}/ (site ${site})`)
}

if (import.meta.main) await main()
