// Applies the migrations (in argv order) to PGlite with minimal Supabase stubs, then exercises the flows.
// node supabase/check.mjs supabase/migrations/*.sql
import { PGlite } from '@electric-sql/pglite'
import { postgis } from '@electric-sql/pglite-postgis'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const db = new PGlite({ extensions: { postgis } })
const migration = process.argv.slice(2).map((f) => readFileSync(f, 'utf8')).join('\n')

await db.exec(`
  create schema extensions;
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  grant usage on schema public to service_role;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id serial primary key, bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
  grant usage on schema public, extensions, auth, storage to anon, authenticated;
  grant select, insert, delete on storage.objects to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  grant execute on all functions in schema auth to anon, authenticated;
`)
await db.exec(migration)
console.log('migration applied')

const A = '11111111-1111-1111-1111-111111111111'
const B = '22222222-2222-2222-2222-222222222222'
const C = '33333333-3333-3333-3333-333333333333'
const D = '44444444-4444-4444-4444-444444444444'
await db.exec(`insert into auth.users values ('${A}'), ('${B}'), ('${C}'), ('${D}')`)

async function as(uid, sql, params) {
  await db.exec(`reset role; set request.jwt.claim.sub = '${uid ?? ''}'; set role ${uid ? 'authenticated' : 'anon'};`)
  try { return (await db.query(sql, params)).rows } finally { await db.exec('reset role') }
}
const fails = async (p, re) => assert.match(String(await p.then(() => 'no error', (e) => e.message)), re)

const LYGON = { lat: -37.7985, lng: 144.9670 }
const rules = JSON.stringify([
  { type: 'timed', days: [1, 2, 3, 4, 5], start_time: '08:00', end_time: '18:00', max_stay_min: 120, public_holidays_excepted: false },
  { type: 'clearway', days: [1, 2, 3, 4, 5], start_time: '16:30', end_time: '18:30', max_stay_min: null },
])

// create
const [{ create_spot: id }] = await as(A, `select public.create_spot('Lygon St east, Grattan–Elgin', $1, $2, 8::smallint, $3, $4::jsonb)`,
  [LYGON.lat, LYGON.lng, `${A}/sign1.jpg`, rules])
console.log('created spot', id)
await fails(as(null, `select public.create_spot('x y z', 0, 0, 1::smallint, null, '[]')`), /permission denied/)
await fails(as(A, `select public.create_spot('Bad rule', $1, $2, 1::smallint, null, $3::jsonb)`,
  [LYGON.lat, LYGON.lng, JSON.stringify([{ type: 'timed', days: [1], start_time: '08:00', end_time: '18:00', max_stay_min: null }])]), /check constraint/)
await fails(as(A, `select public.create_spot('Photo of someone else', $1, $2, 1::smallint, $3, $4::jsonb)`,
  [LYGON.lat, LYGON.lng, `${B}/x.jpg`, rules]), /check constraint/)

// anonymous map read
const cards = await as(null, `select * from public.spots_in_bbox(144.96, -37.80, 144.97, -37.79)`)
assert.equal(cards.length, 1)
const card = cards[0].spots_in_bbox
assert.equal(card.rules.length, 2)
assert.equal(card.rules[0].start_time, '08:00:00')
assert.equal(card.occupied, 0)
assert.ok(Math.abs(card.lat - LYGON.lat) < 1e-9 && Math.abs(card.lng - LYGON.lng) < 1e-9)
assert.equal((await as(null, `select * from public.spots_in_bbox(145.0, -37.80, 145.1, -37.79)`)).length, 0)

// check in: too far, near, second check-in replaces first, others can't see who
await fails(as(B, `select * from public.check_in($1, -37.81, 144.96)`, [id]), /within 150 m/)
await as(B, `select * from public.check_in($1, $2, $3)`, [id, LYGON.lat + 0.0005, LYGON.lng])
await as(B, `select * from public.check_in($1, $2, $3)`, [id, LYGON.lat, LYGON.lng])
await as(C, `select * from public.check_in($1, $2, $3)`, [id, LYGON.lat, LYGON.lng])
assert.equal((await as(null, `select public.get_spot($1) g`, [id]))[0].g.occupied, 2)
assert.equal((await as(C, `select * from public.check_ins`)).length, 1, 'C sees only own check-ins')
await fails(as(C, `insert into public.check_ins (spot_id, user_id) values ($1, $2)`, [id, C]), /row-level security|permission denied/)
await as(C, `select public.check_out()`)
assert.equal((await as(null, `select public.get_spot($1) g`, [id]))[0].g.occupied, 1)
// expired check-in no longer counts
await db.query(`update public.check_ins set started_at = now() - interval '5 hours', expires_at = now() - interval '1 hour' where user_id = $1 and ended_at is null`, [B])
assert.equal((await as(null, `select public.get_spot($1) g`, [id]))[0].g.occupied, 0)
await as(B, `select * from public.check_in($1, $2, $3)`, [id, LYGON.lat, LYGON.lng]) // expired one gets closed, no unique clash

// save + block
await as(B, `insert into public.saved_spots (spot_id) values ($1)`, [id])
assert.equal((await as(C, `select * from public.saved_spots`)).length, 0)
await as(B, `insert into public.blocks (blocked_id) values ($1)`, [A])
assert.equal((await as(B, `select * from public.spots_in_bbox(144.96, -37.80, 144.97, -37.79)`)).length, 0, 'blocked creator hidden')
assert.equal((await as(C, `select * from public.spots_in_bbox(144.96, -37.80, 144.97, -37.79)`)).length, 1)

// votes: one per user, upsert changes it; 3 net outdated hides the spot
for (const u of [B, C, D]) await as(u, `insert into public.spot_votes (spot_id, vote) values ($1, 'accurate')`, [id])
await fails(as(B, `insert into public.spot_votes (spot_id, vote, user_id) values ($1, 'outdated', $2)`, [id, C]), /row-level security|duplicate key/)
assert.equal((await as(null, `select public.get_spot($1) g`, [id]))[0].g.accurate, 3)
for (const u of [B, C, D]) await as(u, `insert into public.spot_votes (spot_id, vote) values ($1, 'outdated')
  on conflict (spot_id, user_id) do update set vote = excluded.vote, created_at = now()`, [id])
assert.equal((await db.query(`select status from public.spots where id = $1`, [id])).rows[0].status, 'hidden')
assert.equal((await as(null, `select public.get_spot($1) g`, [id]))[0].g, null, 'hidden spot gone for others')
assert.ok((await as(A, `select public.get_spot($1) g`, [id]))[0].g, 'owner still sees it')
// a vote can't be handed to another user (that would let one account vote over and over)
await fails(as(B, `update public.spot_votes set user_id = $2 where spot_id = $1`, [id, A]), /row-level security/)
await fails(as(B, `update public.spot_votes set user_id = $1`, [A]), /row-level security/) // no WHERE: SELECT policy isn't applied
await as(B, `update public.spot_votes set vote = 'accurate' where spot_id = $1`, [id])

// reports: 3 distinct reporters hide a spot; duplicates rejected
const [{ create_spot: id2 }] = await as(A, `select public.create_spot('Elgin St north', $1, $2, 4::smallint, null, $3::jsonb)`, [LYGON.lat, LYGON.lng, rules])
await as(B, `insert into public.reports (spot_id, reason) values ($1, 'wrong_rules')`, [id2])
await fails(as(B, `insert into public.reports (spot_id, reason) values ($1, 'spam')`, [id2]), /duplicate key/)
await as(C, `insert into public.reports (spot_id, reason) values ($1, 'wrong_rules')`, [id2])
assert.equal((await db.query(`select status from public.spots where id = $1`, [id2])).rows[0].status, 'active')
await as(D, `insert into public.reports (spot_id, reason) values ($1, 'wrong_rules')`, [id2])
assert.equal((await db.query(`select status from public.spots where id = $1`, [id2])).rows[0].status, 'hidden')
assert.equal((await as(B, `select * from public.reports`)).length, 0, 'reports not readable')

// spots can't be edited by their owner (no update policy)
await as(A, `update public.spots set status = 'active' where id = $1`, [id]).catch(() => {})
assert.equal((await db.query(`select status from public.spots where id = $1`, [id])).rows[0].status, 'hidden')

// delete your own spot: only the poster, and not once 3 other drivers have confirmed it
const [{ create_spot: wrong }] = await as(A, `select public.create_spot('Wrong spot', $1, $2, 1::smallint, null, $3::jsonb)`, [LYGON.lat, LYGON.lng, rules])
await fails(as(null, `select public.delete_spot($1)`, [wrong]), /permission denied/)
await fails(as(B, `select public.delete_spot($1)`, [wrong]), /only delete spots you posted/)
for (const u of [A, B, C, D]) await as(u, `insert into public.spot_votes (spot_id, vote) values ($1, 'accurate')`, [wrong])
await fails(as(A, `select public.delete_spot($1)`, [wrong]), /confirmed this spot/)
await as(A, `delete from public.spots where id = $1`, [wrong]) // no delete policy, so this can't get round the lock
await as(D, `update public.spot_votes set vote = 'outdated' where spot_id = $1`, [wrong])
assert.equal((await db.query(`select 1 from public.spots where id = $1`, [wrong])).rows.length, 1)
await as(A, `select public.delete_spot($1)`, [wrong]) // 2 others plus the poster's own vote: still deletable
assert.equal((await db.query(`select 1 from public.spots where id = $1`, [wrong])).rows.length, 0)

// ban blocks writes
await db.query(`update public.profiles set banned = true where id = $1`, [D])
await fails(as(D, `select public.create_spot('Banned user', $1, $2, 1::smallint, null, $3::jsonb)`, [LYGON.lat, LYGON.lng, rules]), /not allowed|banned/i)

// delete account cascades
// deleting an account lists the user's sign photos first, then removes them: only their own folder shows
await db.query(`insert into storage.objects (bucket_id, name) values ('sign-photos', $1), ('sign-photos', $2)`, [`${A}/sign1.jpg`, `${B}/sign2.jpg`])
assert.deepEqual((await as(A, `select name from storage.objects`)).map((o) => o.name), [`${A}/sign1.jpg`])
assert.equal((await as(null, `select name from storage.objects`)).length, 0)
assert.equal((await as(A, `delete from storage.objects returning name`)).length, 1)
await as(A, `select public.delete_account()`)
assert.equal((await db.query(`select count(*)::int n from public.spots`)).rows[0].n, 0)
assert.equal((await db.query(`select count(*)::int n from public.profiles where id = $1`, [A])).rows[0].n, 0)

// official import (0002): service_role only; upsert keeps ids, replaces rules, drops missing spots to 'removed'
const METER = { type: 'metered', days: [1, 2, 3, 4, 5], start_time: '07:00', end_time: '19:00', max_stay_min: 120 }
const LZ = { type: 'loading', days: [1, 2, 3, 4, 5], start_time: '07:00', end_time: '09:00', max_stay_min: null }
const off = (ref, rules) => ({ ref, label: 'Lygon Street between Grattan and Elgin', lat: LYGON.lat, lng: LYGON.lng, approx_bays: 6, rules })
async function importAs(role, spots) {
  await db.exec(`set role ${role}`)
  try { return (await db.query(`select public.import_official($1::jsonb, 'com') r`, [JSON.stringify(spots)])).rows[0].r } finally { await db.exec('reset role') }
}
const status = async (ref) => (await db.query(`select id, status from public.spots where official_ref = $1`, [ref])).rows[0]
await fails(importAs('authenticated', [off('com:1:1', [METER])]), /permission denied/)
await fails(importAs('anon', [off('com:1:1', [METER])]), /permission denied/)
assert.deepEqual(await importAs('service_role', [off('com:1:1', [METER]), off('com:2:1', [METER])]), { upserted: 2, removed: 0 })
const offCard = (await as(null, `select * from public.spots_in_bbox(144.96, -37.80, 144.97, -37.79)`))[0].spots_in_bbox
assert.equal(offCard.official, true)
assert.equal('created_by' in offCard, false, 'poster id never sent (0008)')
assert.equal(offCard.rules.length, 1)
const first = await status('com:1:1')
await db.query(`update public.spots set status = 'hidden' where official_ref = 'com:1:1'`) // hidden by votes
assert.deepEqual(await importAs('service_role', [off('com:1:1', [METER, LZ])]), { upserted: 1, removed: 1 })
assert.deepEqual(await status('com:1:1'), { ...first, status: 'hidden' }, 'same id, stays hidden')
assert.equal((await db.query(`select count(*)::int n from public.spot_rules where spot_id = $1`, [first.id])).rows[0].n, 2, 'rules replaced')
assert.equal((await status('com:2:1')).status, 'removed')
await importAs('service_role', [off('com:1:1', [METER]), off('com:2:1', [METER])])
assert.equal((await status('com:2:1')).status, 'active', 'reappearing spot comes back')
await fails(db.query(`insert into public.spots (label, location, approx_bays) values ('No owner', extensions.st_point(0, 0, 4326)::extensions.geography, 1)`), /check constraint|not-null/)

// reported meter price (0007): active users, metered visible spots, 0..2000 cents, survives re-import
await importAs('service_role', [off('com:1:1', [METER]), off('com:2:1', [METER]), off('com:3:1', [LZ])])
const meterId = (await status('com:2:1')).id
const price = (uid, id, c) => as(uid, `select public.report_price($1, $2::smallint)`, [id, c])
await fails(price(null, meterId, 320), /permission denied/)
await fails(price(D, meterId, 320), /not allowed/)
await fails(price(B, meterId, 2001), /check constraint/)
await fails(price(B, (await status('com:3:1')).id, 320), /no metered spot/)
await fails(price(B, (await status('com:1:1')).id, 320), /no metered spot/, 'hidden spot')
await price(B, meterId, 320)
await importAs('service_role', [off('com:1:1', [METER]), off('com:2:1', [METER]), off('com:3:1', [LZ])])
const priced = (await as(B, `select public.get_spot($1) c`, [meterId]))[0].c
assert.equal(priced.price_cents_per_hour, 320, 'price survives import')
assert.ok(priced.price_reported_at)
// pay app (0012): reported with or without a price, '' clears it, price kept
await as(B, `select public.report_price($1, null, 'PayStay')`, [meterId])
assert.equal((await as(B, `select public.get_spot($1) c`, [meterId]))[0].c.pay_app, 'PayStay')
await as(B, `select public.report_price($1, null, '')`, [meterId])
const cleared = (await as(B, `select public.get_spot($1) c`, [meterId]))[0].c
assert.equal(cleared.pay_app, 'EasyPark') // cleared: City of Melbourne meters fall back to EasyPark (0016)
assert.equal(cleared.price_cents_per_hour, 320, 'app-only report keeps the price')

// stays, capacity, car-park fullness (0009)
const cardOf = async (sid, uid = null) => (await as(uid, `select public.get_spot($1) g`, [sid]))[0].g
const [{ create_spot: park }] = await as(C, `select public.create_spot('Station car park', $1, $2, 300::smallint, null, $3::jsonb, 'car_park')`,
  [LYGON.lat, LYGON.lng, rules])
assert.equal((await cardOf(park)).kind, 'car_park')
await fails(as(B, `select * from public.check_in($1, $2, $3, 5)`, [park, LYGON.lat, LYGON.lng]), /stay between/)
const [stay] = await as(B, `select * from public.check_in($1, $2, $3, 60)`, [park, LYGON.lat + 0.003, LYGON.lng]) // 330 m: ok for a car park
const mins = (r) => Math.round((new Date(r.expires_at) - new Date(r.started_at)) / 60000)
assert.equal(mins(stay), 60)
assert.equal((await cardOf(park)).next_free_at, null, 'one stay: no end time shown')
await as(C, `select * from public.check_in($1, $2, $3, 90)`, [park, LYGON.lat, LYGON.lng])
const nf = new Date((await cardOf(park)).next_free_at)
assert.equal(nf.getTime() % (15 * 60000), 0, 'rounded to 15 min')
assert.ok(nf >= new Date(stay.expires_at))
assert.equal(mins((await as(B, `select * from public.extend_stay(30)`))[0]), 90)
await fails(as(D, `select * from public.extend_stay(30)`), /No stay/)
await fails(as(B, `select * from public.extend_stay(600)`), /extend by/)
// capacity: median of poster + corrections
await as(B, `select public.estimate_capacity($1, 200::smallint)`, [park])
await as(C, `select public.estimate_capacity($1, 220::smallint)`, [park])
assert.equal((await cardOf(park)).approx_bays, 220)
await as(C, `select public.estimate_capacity($1, 260::smallint)`, [park]) // re-estimate replaces
assert.equal((await cardOf(park)).approx_bays, 260)
await fails(as(null, `select public.estimate_capacity($1, 5::smallint)`, [park]), /permission denied/)
// fullness: nearby, latest wins; same answer since the last different one = agree (0013)
assert.equal((await cardOf(park)).fullness, null)
const [{ create_spot: k }] = await as(C, `select public.create_spot('Lygon St west', $1, $2, 6::smallint, null, $3::jsonb)`, [LYGON.lat, LYGON.lng, rules])
await fails(as(B, `select public.report_fullness($1, 2::smallint, -37.81, 144.96)`, [park]), /need to be there/)
await fails(as(B, `select public.report_fullness($1, 3::smallint, -37.8005, 144.9670)`, [k]), /need to be there/) // kerb: 222 m away
await as(B, `select public.report_fullness($1, 3::smallint, $2, $3)`, [k, LYGON.lat, LYGON.lng])
assert.deepEqual([(await cardOf(k)).fullness.level, (await cardOf(k)).fullness.n], [3, 1])
await as(C, `select public.report_fullness($1, 3::smallint, $2, $3)`, [k, LYGON.lat, LYGON.lng])
await as(B, `select public.report_fullness($1, 3::smallint, $2, $3)`, [k, LYGON.lat, LYGON.lng]) // same driver twice counts once
assert.equal((await cardOf(k)).fullness.n, 2)
await as(B, `select public.report_fullness($1, 0::smallint, $2, $3)`, [k, LYGON.lat, LYGON.lng]) // spaces free: starts over
assert.deepEqual([(await cardOf(k)).fullness.level, (await cardOf(k)).fullness.n], [0, 1])
await as(B, `select public.report_fullness($1, 1::smallint, $2, $3)`, [park, LYGON.lat, LYGON.lng])
await as(C, `select public.report_fullness($1, 3::smallint, $2, $3)`, [park, LYGON.lat, LYGON.lng])
assert.equal((await cardOf(park)).fullness.level, 3)
await fails(as(B, `select public.report_fullness($1, 4::smallint, $2, $3)`, [park, LYGON.lat, LYGON.lng]), /check constraint/)

// Search-as-you-type: word-start match, one row per street, wildcards are literal, 1 char gives nothing.
const streets = async (q) => (await as(B, `select street from public.search_streets($1, $2, $3)`, [q, LYGON.lat, LYGON.lng])).map((r) => r.street)
assert.deepEqual((await streets('lyg')).sort(), ['Lygon St west', 'Lygon Street'])
assert.deepEqual(await streets('STREET'), ['Lygon Street'])
assert.deepEqual(await streets('%'), [])
assert.deepEqual(await streets('l'), [])

// Import kind (0018): a feed can bring car parks; no kind means kerb.
await db.exec('set role service_role')
await db.query(`select public.import_official($1::jsonb, 'pnr')`, [JSON.stringify([{ ...off('pnr:w1', []), kind: 'car_park' }, off('pnr:w2', [])])])
await db.exec('reset role')
const kinds = (await db.query(`select official_ref, kind from public.spots where official_ref like 'pnr:%' order by 1`)).rows
assert.deepEqual(kinds.map((r) => r.kind), ['car_park', 'kerb'])

// Your spots (0023): own posts newest first, each other driver counted once, the poster never.
const E = '00000000-0000-0000-0000-0000000000e1'
await db.query(`insert into auth.users (id) values ($1)`, [E])
await fails(as(null, `select public.my_spots()`), /permission denied/)
const mine = async (u) => (await as(u, `select public.my_spots() m`))[0].m
assert.deepEqual(await mine(E), { drivers: 0, spots: [] })
const post = async (label) => (await as(E, `select public.create_spot($4, $1, $2, 1::smallint, null, $3::jsonb)`, [LYGON.lat, LYGON.lng, rules, label]))[0].create_spot
const [e1, e2] = [await post('First of E'), await post('Second of E')]
for (const [s, u] of [[e1, E], [e1, B], [e2, B]]) await db.query(`insert into public.check_ins (spot_id, user_id, expires_at, ended_at) values ($1, $2, now(), now())`, [s, u])
assert.equal((await mine(E)).drivers, 1)
await db.query(`insert into public.check_ins (spot_id, user_id, expires_at, ended_at) values ($1, $2, now(), now())`, [e2, C])
assert.equal((await mine(E)).drivers, 2)
assert.deepEqual((await mine(E)).spots.map((s) => [s.id, s.mine]), [[e2, true], [e1, true]])

console.log('all database checks passed')
