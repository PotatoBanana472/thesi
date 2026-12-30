// Run: npm test   (Node's built-in runner; Node 24 strips the types itself)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setClock24, comRate, confirmedLabel, isPayApp, meterPrice, duration, endsLabel, importSource, mapLabel, dataDateText, clearwayNote, evaluate, formatPrice, formatRule, moveBy, parsePrice, pinLabel, regionAt, reminderAt, RuleSchema, sortRules, time12, towAlertAt, typedTime, nextAt, nextTow, stayNotes, stepArrival, stepsFor, timelineAdds, verdictRule, verdictText, type Rule, type Step } from './rules.ts'

setClock24(true) // most labels below are pinned to 24-hour; '12-hour clock' covers the default

test('12-hour clock (default): 6:30pm, 7am, sign end 24:00 = 12am', () => {
  setClock24(false)
  try {
    assert.equal(formatRule(rule({ start_time: '07:00', end_time: '18:30' })), '2P 7am–6:30pm Mon–Fri')
    assert.equal(formatRule(rule({ start_time: '00:30', end_time: '24:00' })), '2P 12:30am–12am Mon–Fri')
    const now = AEDT('2026-11-30T10:00')
    assert.equal(verdictText(evaluate([rule({})], now), now).head, 'Until 12pm')
  } finally { setClock24(true) }
})

test('nextAt: typed time is its next occurrence; bad input is null', () => {
  const now = new Date(2026, 11, 12, 23, 0)
  assert.deepEqual(nextAt('09:00', now), new Date(2026, 11, 13, 9, 0))
  assert.deepEqual(nextAt('23:30', now), new Date(2026, 11, 12, 23, 30))
  assert.deepEqual(nextAt('23:00', now), new Date(2026, 11, 13, 23, 0))
  assert.equal(nextAt('25:00', now), null)
  assert.equal(nextAt('9', now), null)
})

test('stepArrival: quarter-hour steps, back past now is Now, capped at 48 h', () => {
  const now = new Date(2026, 11, 12, 23, 7)
  const a = stepArrival(null, now, 1)
  assert.deepEqual(a, new Date(2026, 11, 12, 23, 15))
  assert.deepEqual(stepArrival(a, now, 1), new Date(2026, 11, 12, 23, 30))
  assert.equal(stepArrival(a, now, -1), null)
  const far = new Date(now.getTime() + 47.9 * 3_600_000)
  assert.equal(stepArrival(far, now, 1), far)
})

test('sortRules: by first day, then start time', () => {
  const r = (days: number[], start_time: string): Rule =>
    ({ type: 'timed', days, start_time, end_time: '23:00', max_stay_min: 60, public_holidays_excepted: false })
  const got = sortRules([r([6, 7], '08:00'), r([1, 2], '18:30'), r([1, 2], '07:00')])
  assert.deepEqual(got.map((x) => `${x.days[0]} ${x.start_time}`), ['1 07:00', '1 18:30', '6 08:00'])
})

test('time12: digits plus am/pm to 24-hour', () => {
  const cases: [string, boolean, string][] = [
    ['730', false, '07:30'], ['7', true, '19:00'], ['1130', true, '23:30'], ['12', false, '00:00'], ['1200', true, '12:00'],
    ['130', true, '13:30'], ['1830', false, '18:30'], ['0', true, '00:00'], ['760', false, ''], ['', true, ''],
  ]
  for (const [typed, pm, want] of cases) assert.equal(time12(typed, pm), want, `${typed} ${pm ? 'pm' : 'am'}`)
})

test('typedTime: inserts the colon, drops junk', () => {
  assert.equal(typedTime('0830'), '08:30')
  assert.equal(typedTime('083'), '08:3')
  assert.equal(typedTime('08'), '08')
  assert.equal(typedTime('08:30'), '08:30')
  assert.equal(typedTime('18.30x9'), '18:30')
  assert.equal(typedTime('730'), '07:30')
  assert.equal(typedTime('7'), '07')
  assert.equal(typedTime('250'), '02:50')
  assert.equal(typedTime('130'), '13:0')
  assert.equal(typedTime('07:30'), '07:30')
})

test('duration: "1h52", "2h", "8m", never negative', () => {
  const now = new Date('2026-11-30T01:00:00Z')
  const plus = (m: number) => new Date(now.getTime() + m * 60_000)
  assert.equal(duration(plus(112), now), '1h52')
  assert.equal(duration(plus(120), now), '2h')
  assert.equal(duration(plus(8), now), '8m')
  assert.equal(duration(plus(-5), now), '0m')
})

test('reminderAt: 10 min early, else in a minute, else none', () => {
  const now = new Date('2026-11-30T01:00:00Z')
  const plus = (m: number) => new Date(now.getTime() + m * 60_000)
  assert.equal(reminderAt(plus(60), now)?.toISOString(), plus(50).toISOString())
  assert.equal(reminderAt(plus(5), now)?.toISOString(), plus(1).toISOString())
  assert.equal(reminderAt(plus(1), now), null)
  assert.equal(reminderAt(plus(60), now, 30)?.toISOString(), plus(30).toISOString())
  assert.equal(reminderAt(plus(20), now, 30)?.toISOString(), plus(1).toISOString()) // longer than the time left: in a minute
})

const AEDT = (s: string) => new Date(`${s}+11:00`) // Melbourne summer time
const rule = (r: Partial<Rule>): Rule => ({
  type: 'timed', days: [1, 2, 3, 4, 5], start_time: '08:00', end_time: '18:00',
  max_stay_min: 120, public_holidays_excepted: false, ...r,
})
const TWO_P = rule({})
const until = (rules: Rule[], at: Date) => evaluate(rules, at).until?.toISOString() ?? null

// 2026-11-30 is a Monday.
test('2P mid-window: two hours from now', () => {
  assert.equal(until([TWO_P], AEDT('2026-11-30T10:00')), AEDT('2026-11-30T12:00').toISOString())
})

test('parked before the window: clock starts when the restriction does', () => {
  assert.equal(until([TWO_P], AEDT('2026-11-30T07:00')), AEDT('2026-11-30T10:00').toISOString())
})

test('parked late: limit lands next morning', () => {
  assert.equal(until([TWO_P], AEDT('2026-11-30T17:00')), AEDT('2026-12-01T10:00').toISOString())
})

test('Friday evening: free all weekend, limit Monday 10:00', () => {
  assert.equal(until([TWO_P], AEDT('2026-12-04T17:00')), AEDT('2026-12-07T10:00').toISOString())
})

test('clearway cuts the stay short, then blocks', () => {
  const rules = [TWO_P, rule({ type: 'clearway', start_time: '16:30', end_time: '18:30', max_stay_min: null })]
  const v = evaluate(rules, AEDT('2026-11-30T15:00'))
  assert.ok(v.canPark)
  assert.equal(v.until?.toISOString(), AEDT('2026-11-30T16:30').toISOString())
  assert.equal(v.limitedBy?.type, 'clearway')
  const blocked = evaluate(rules, AEDT('2026-11-30T17:00'))
  assert.deepEqual(blocked, { canPark: false, because: 'clearway', until: AEDT('2026-11-30T18:30') })
})

test('no stopping anytime: blocked with no end', () => {
  const v = evaluate([rule({ type: 'no_stopping', days: [1, 2, 3, 4, 5, 6, 7], start_time: '00:00', end_time: '00:00', max_stay_min: null })], AEDT('2026-11-30T12:00'))
  assert.deepEqual(v, { canPark: false, because: 'no_stopping', until: null })
})

test('strictest overlapping block wins', () => {
  const rules = [
    rule({ type: 'loading', max_stay_min: null }),
    rule({ type: 'no_stopping', start_time: '07:00', end_time: '09:00', max_stay_min: null }),
  ]
  const v = evaluate(rules, AEDT('2026-11-30T08:30'))
  assert.equal(!v.canPark && v.because, 'no_stopping')
  assert.equal(v.until?.toISOString(), AEDT('2026-11-30T18:00').toISOString()) // loading zone chains on
})

test('overnight window', () => {
  const rules = [rule({ type: 'no_parking', days: [1, 2, 3, 4, 5, 6, 7], start_time: '22:00', end_time: '06:00', max_stay_min: null })]
  assert.equal(until(rules, AEDT('2026-11-30T23:00')), AEDT('2026-12-01T06:00').toISOString())
  assert.equal(evaluate(rules, AEDT('2026-12-01T03:00')).canPark, false) // started "yesterday"
  assert.equal(until(rules, AEDT('2026-11-30T21:00')), AEDT('2026-11-30T22:00').toISOString())
})

test('2P anytime does not reset at midnight', () => {
  const rules = [rule({ days: [1, 2, 3, 4, 5, 6, 7], start_time: '00:00', end_time: '00:00' })]
  assert.equal(until(rules, AEDT('2026-11-30T23:00')), AEDT('2026-12-01T01:00').toISOString())
})

test('limit does not reset when one rule hands over to the next', () => {
  // Lonsdale St: 2P meter 07-19 then 2P meter 19-22. Parked 18:00 -> 20:00, not 21:00.
  const lonsdale = [rule({ type: 'metered', start_time: '07:00', end_time: '19:00' }), rule({ type: 'metered', start_time: '19:00', end_time: '22:00' })]
  assert.equal(until(lonsdale, AEDT('2026-11-30T18:00')), AEDT('2026-11-30T20:00').toISOString())
  // 1P until 18:00 then 2P: parked 17:30 -> 2P counted from 17:30.
  const oneThenTwo = [rule({ max_stay_min: 60 }), rule({ start_time: '18:00', end_time: '22:00' })]
  assert.equal(until(oneThenTwo, AEDT('2026-11-30T17:30')), AEDT('2026-11-30T19:30').toISOString())
  // 3P then 30min: parked 16:00, already past 30 min when it starts -> move at 18:00.
  const threeThenHalf = [rule({ max_stay_min: 180 }), rule({ start_time: '18:00', end_time: '22:00', max_stay_min: 30 })]
  assert.equal(until(threeThenHalf, AEDT('2026-11-30T16:00')), AEDT('2026-11-30T18:00').toISOString())
  // A gap between rules still resets: 2P 8-18, 2P 19-22, parked 17:00 -> 21:00.
  const gap = [TWO_P, rule({ start_time: '19:00', end_time: '22:00' })]
  assert.equal(until(gap, AEDT('2026-11-30T17:00')), AEDT('2026-11-30T21:00').toISOString())
})

test('public holidays excepted: Christmas + Boxing Day substitute skipped', () => {
  const rules = [rule({ public_holidays_excepted: true })]
  // Thu 24 Dec 17:00 -> Fri 25 (holiday), Mon 28 (substitute) skipped -> Tue 29 10:00
  assert.equal(until(rules, AEDT('2026-12-24T17:00')), AEDT('2026-12-29T10:00').toISOString())
  assert.equal(until([TWO_P], AEDT('2026-12-24T17:00')), AEDT('2026-12-25T10:00').toISOString())
})

test('day 8 = also on public holidays', () => {
  const AEST = (s: string) => new Date(`${s}+10:00`)
  const r = [rule({ days: [6, 7, 8], start_time: '09:00', end_time: '17:00', max_stay_min: 180 })]
  assert.equal(evaluate(r, AEST('2027-01-01T11:00'), 'QLD').until?.toISOString(), AEST('2027-01-01T14:00').toISOString()) // Fri, New Year's Day
  assert.equal(evaluate(r, AEST('2027-01-08T11:00'), 'QLD').until?.toISOString(), AEST('2027-01-09T12:00').toISOString()) // an ordinary Friday
  assert.match(formatRule(r[0]), /Sat Sun & public hols$/)
})

test('Queensland spot: sign read in Brisbane time (no DST) with QLD holidays', () => {
  const AEST = (s: string) => new Date(`${s}+10:00`)
  // Mon 30 Nov 07:00 Brisbane: 2P 08-18 starts at 08:00 Brisbane -> until 10:00 Brisbane, an hour later in UTC than Melbourne's
  assert.equal(evaluate([TWO_P], AEST('2026-11-30T07:00'), 'QLD').until?.toISOString(), AEST('2026-11-30T10:00').toISOString())
  // Fri 1 May 17:00: Mon 4 May is QLD Labour Day (not VIC) -> skipped, limit Tue 10:00
  const hol = [rule({ public_holidays_excepted: true })]
  assert.equal(evaluate(hol, AEST('2026-05-01T17:00'), 'QLD').until?.toISOString(), AEST('2026-05-05T10:00').toISOString())
  assert.equal(regionAt({ lat: -28.1724, lng: 153.5359 }), 'QLD') // Coolangatta, southernmost Gold Coast bay
  assert.equal(regionAt({ lat: -28.0167, lng: 153.4000 }), 'QLD') // Surfers Paradise
  assert.equal(regionAt({ lat: -37.8136, lng: 144.9631 }), 'VIC') // Melbourne
})

test('DST start (Sun 4 Oct 2026): 8am AEDT is 21:00Z', () => {
  const rules = [rule({ days: [1, 2, 3, 4, 5, 6, 7] })]
  const satEvening = new Date('2026-10-03T17:00+10:00') // still AEST
  assert.equal(until(rules, satEvening), '2026-10-03T23:00:00.000Z') // Sun 10:00 AEDT
})

test('meter with no max stay: no limit, metered flag', () => {
  const v = evaluate([rule({ type: 'metered', max_stay_min: null })], AEDT('2026-11-30T10:00'))
  assert.deepEqual(v, { canPark: true, until: null, limitedBy: null, metered: true, meterFrom: null, meterTo: AEDT('2026-11-30T18:00') })
  assert.equal(pinLabel(v), 'Meter')
})

test('free overnight: says when the meter starts', () => {
  // Meter 07-19 Mon-Fri, no max stay. Parked Mon 23:00 -> free now, meter from Tue 07:00.
  const noLimit = [rule({ type: 'metered', start_time: '07:00', end_time: '19:00', max_stay_min: null })]
  const at = AEDT('2026-11-30T23:00')
  const v = evaluate(noLimit, at)
  assert.equal(v.canPark && v.meterFrom?.toISOString(), AEDT('2026-12-01T07:00').toISOString())
  assert.deepEqual(verdictText(v, at), { head: 'No time limit', sub: 'Meter from Tue 07:00' })
  // 2P meter 07-19: until Tue 09:00, and the meter starts at 07:00.
  const twoP = [rule({ type: 'metered', start_time: '07:00', end_time: '19:00' })]
  assert.deepEqual(verdictText(evaluate(twoP, at), at), { head: 'Until Tue 09:00', sub: '10h • Meter from Tue 07:00 • 2-hour limit' })
  // Already metered: no "Meter from".
  assert.equal((evaluate(twoP, AEDT('2026-12-01T10:00')) as { meterFrom: Date | null }).meterFrom, null)
})

test('schema rejects nonsense', () => {
  assert.equal(RuleSchema.safeParse(rule({ max_stay_min: null })).success, false)
  assert.equal(RuleSchema.safeParse(rule({ type: 'no_stopping' })).success, false)
  assert.equal(RuleSchema.safeParse(rule({ start_time: '24:00' })).success, false)
  assert.equal(RuleSchema.safeParse(rule({ days: [] })).success, false)
  assert.equal(RuleSchema.safeParse({ ...TWO_P, start_time: '08:00:00' }).success, true) // Postgres format
})

test('labels', () => {
  assert.equal(formatRule(TWO_P), '2P 08:00–18:00 Mon–Fri')
  assert.equal(formatRule(rule({ type: 'no_stopping', days: [6, 7], start_time: '00:00', end_time: '00:00', max_stay_min: null })), 'No stopping Anytime Sat Sun')
  const now = AEDT('2026-11-30T10:00')
  assert.equal(pinLabel(evaluate([TWO_P], now), now), '2P') // full limit from now: show the sign
  assert.equal(pinLabel(evaluate([rule({ max_stay_min: 90 })], now), now), '90min')
  const early = AEDT('2026-11-30T07:00') // clock starts at 08:00, so not a plain 2P
  assert.equal(pinLabel(evaluate([TWO_P], early), early), '10:00')
  const late = AEDT('2026-11-30T15:00') // clearway at 16:30 cuts it short
  const cut = [TWO_P, rule({ type: 'clearway', start_time: '16:30', end_time: '18:30', max_stay_min: null })]
  assert.equal(pinLabel(evaluate(cut, late), late), '16:30')
})

const CLEARWAY_STREET = [
  rule({ end_time: '18:30' }),
  rule({ type: 'clearway', start_time: '16:30', end_time: '18:30', max_stay_min: null }),
]

test('verdictText: limit, next block, blocked, no limit', () => {
  const at = (s: string) => { const now = AEDT(s); return verdictText(evaluate(CLEARWAY_STREET, now), now) }
  assert.deepEqual(at('2026-11-30T13:48'), { head: 'Until 15:48', sub: '2h • 2-hour limit' })
  assert.deepEqual(at('2026-11-30T15:00'), { head: 'Until 16:30', sub: '1h30 • Clearway from 16:30: towed' })
  assert.deepEqual(at('2026-11-30T17:00'), { head: 'Clearway', sub: 'Clearway until 18:30. You can be towed.' })
  assert.equal(verdictText(evaluate([], AEDT('2026-11-30T17:00'))).head, 'No time limit')
})

test('verdictText: only clearways say towed', () => {
  const ns = [rule({ type: 'no_stopping', start_time: '07:00', end_time: '09:00', max_stay_min: null })]
  const now = AEDT('2026-11-30T08:00')
  assert.equal(verdictText(evaluate(ns, now), now).sub, 'No stopping until 09:00')
})

test('stayNotes: why the time is what it is, what follows', () => {
  const at = AEDT('2026-11-30T15:00')
  const clear = AEDT('2026-11-30T16:30')
  assert.deepEqual(stayNotes(CLEARWAY_STREET, at, clear, at), ['Clearway starts at 16:30. You can be towed.', 'After 18:30: you can park again.'])
  const t2 = AEDT('2026-11-30T13:48')
  assert.deepEqual(stayNotes(CLEARWAY_STREET, t2, AEDT('2026-11-30T15:48'), t2), ["That's the 2-hour limit."])
  const over = AEDT('2026-11-30T17:00')
  assert.deepEqual(stayNotes(CLEARWAY_STREET, at, clear, over), ['Clearway is on. You can be towed.'])
})

test('stepsFor: timeline follows the verdict, including its allow list', () => {
  const at = AEDT('2026-11-30T15:00')
  const v = evaluate(CLEARWAY_STREET, at)
  const steps = stepsFor(CLEARWAY_STREET, v)
  assert.deepEqual(steps.map((s) => [s.label, s.tone]), [['Free to park', 'go'], ['Clearway starts, towed', 'stop'], ['You can park again', 'go']])
  // permit bays: allowed for a permit holder, so no step may say the permit rule blocks
  const permit = [rule({ type: 'permit', days: [1, 2, 3, 4, 5, 6, 7], start_time: '00:00', end_time: '00:00', max_stay_min: null })]
  assert.equal(stepsFor(permit, evaluate(permit, at, 'VIC', ['permit']), 'VIC', ['permit']).length, 1)
  assert.equal(stepsFor(permit, evaluate(permit, at)).length >= 1 && stepsFor(permit, evaluate(permit, at))[0].tone, 'stop')
})

test('Collins St evening: meter ends 10pm, loading zone at 7am (not "pay until 7am")', () => {
  const collins = [
    rule({ type: 'metered', start_time: '07:00', end_time: '19:00' }),
    rule({ type: 'metered', start_time: '19:00', end_time: '22:00' }),
    rule({ type: 'loading', start_time: '07:00', end_time: '16:00', max_stay_min: null }),
  ]
  const v = evaluate(collins, AEDT('2026-12-15T21:00'))
  assert.ok(v.canPark && v.metered)
  assert.equal(v.canPark && v.meterTo?.toISOString(), AEDT('2026-12-15T22:00').toISOString())
  assert.equal(v.canPark && v.until?.toISOString(), AEDT('2026-12-16T07:00').toISOString())
  assert.deepEqual(stepsFor(collins, v).map((s) => s.label).slice(1, 2), ['Meter ends, free after'])
  // a meter running all week has no end inside the look-ahead
  const always = [rule({ type: 'metered', days: [1, 2, 3, 4, 5, 6, 7], start_time: '00:00', end_time: '00:00', max_stay_min: null })]
  const a = evaluate(always, AEDT('2026-12-15T21:00'))
  assert.equal(a.canPark && a.meterTo, null)
})

test('moveBy: sign limit at check-in, capped by auto check-out', () => {
  const v = evaluate(CLEARWAY_STREET, AEDT('2026-11-30T13:48'))
  assert.equal(moveBy(v, AEDT('2026-11-30T17:48')).toISOString(), AEDT('2026-11-30T15:48').toISOString())
  assert.equal(moveBy(v, AEDT('2026-11-30T14:48')).toISOString(), AEDT('2026-11-30T14:48').toISOString())
  const blocked = evaluate(CLEARWAY_STREET, AEDT('2026-11-30T17:00'))
  assert.equal(moveBy(blocked, AEDT('2026-11-30T21:00')).toISOString(), AEDT('2026-11-30T21:00').toISOString())
})

test('confirmedLabel: today, weekday, date', () => {
  const now = AEDT('2026-11-30T13:48')
  assert.equal(confirmedLabel(AEDT('2026-11-30T09:12'), now), 'Confirmed today 09:12')
  assert.equal(confirmedLabel(AEDT('2026-11-28T09:12'), now), 'Confirmed Sat 09:12')
  assert.equal(confirmedLabel(AEDT('2026-11-03T09:12'), now), 'Confirmed 3 Nov')
})

test('parsePrice / formatPrice: dollars in, cents stored, capped at $20/h', () => {
  assert.deepEqual(['3', '3.2', '$3.20', ' 0.5 ', '20', '20.01', '3.205', 'abc', '-1', ''].map(parsePrice),
    [300, 320, 320, 50, 2000, null, null, null, null, null])
  assert.equal(formatPrice(320), '$3.20/h')
  assert.equal(confirmedLabel(AEDT('2026-11-30T09:12'), AEDT('2026-11-30T13:48'), 'Reported'), 'Reported today 09:12')
})

test('comRate / meterPrice: CoM peak until 7pm (4pm Southbank), driver report wins only in the same band', () => {
  const bourke = { lat: -37.8143, lng: 144.9590 }, carlton = { lat: -37.8025, lng: 144.9565 }, southbank = { lat: -37.8288, lng: 144.9687 }
  assert.deepEqual([bourke, carlton].map((p) => comRate(p, AEDT('2026-12-14T18:59')).cents), [730, 420]) // Monday
  assert.deepEqual([bourke, carlton].map((p) => comRate(p, AEDT('2026-12-14T19:00')).cents), [420, 210])
  assert.equal(comRate(bourke, AEDT('2026-12-12T12:00')).cents, 420) // Saturday
  assert.equal(comRate(southbank, AEDT('2026-12-14T16:30')).peak, false)
  const spot = { ...bourke, pay_zone: '7770', price_cents_per_hour: 800, price_reported_at: AEDT('2026-12-14T10:00').toISOString() }
  assert.equal(meterPrice(spot, AEDT('2026-12-15T11:00'))?.cents, 800) // peak report, peak now
  assert.equal(meterPrice(spot, AEDT('2026-12-15T20:00'))?.cents, 420) // off-peak: council rate
  assert.equal(meterPrice({ ...spot, pay_zone: null }, AEDT('2026-12-15T20:00'))?.cents, 800) // not CoM: report only
})

test('verdict glyph + ends label: free until a loading zone shows no red sign, and no 2P before 2P starts', () => {
  const lz = rule({ type: 'loading', start_time: '07:00', end_time: '10:00', max_stay_min: null })
  const at = AEDT('2026-11-30T01:45')
  assert.equal(verdictRule(evaluate([lz], at), [lz], at), undefined)
  assert.equal(verdictRule(evaluate([lz, TWO_P], at), [lz, TWO_P], at), undefined) // 2P (08–18) isn't in force at 01:45
  assert.equal(endsLabel(evaluate([lz, TWO_P], at), at), 'Ends 07:00 • Loading zone')
  const day = AEDT('2026-11-30T12:00')
  assert.equal(verdictRule(evaluate([TWO_P], day), [TWO_P], day), TWO_P)
  assert.equal(endsLabel(evaluate([TWO_P], day), day), 'Ends 14:00 • 2P limit')
  const open = rule({ type: 'metered', max_stay_min: null, start_time: '00:00', end_time: '00:00', days: [1, 2, 3, 4, 5, 6, 7] })
  assert.equal(verdictRule(evaluate([lz, open], at), [lz, open], at), open) // in force now, not the limit
  const t8 = AEDT('2026-11-30T08:00')
  assert.equal(verdictRule(evaluate([lz], t8), [lz], t8)?.type, 'loading')
  assert.equal(evaluate([lz], t8, 'VIC', ['loading']).canPark, true) // the Loading zones filter
})

test('isPayApp: apps open, meter-only values and empty do not', () => {
  assert.equal(isPayApp('EasyPark'), true)
  assert.equal(isPayApp('Coins'), false)
  assert.equal(isPayApp('Card'), false)
  assert.equal(isPayApp(null), false)
  assert.equal(isPayApp(''), false)
})

test('towAlertAt: a stay that runs up to the clearway gets the alert; one that ends before it does not', () => {
  const now = AEDT('2026-11-30T14:00:20'), tow = AEDT('2026-11-30T16:30')
  const stay = (min: number) => new Date(now.getTime() + min * 60_000)
  assert.deepEqual(towAlertAt(tow, stay(149), now, 15), AEDT('2026-11-30T16:15')) // the longest stay offered: ends 16:29:20
  assert.deepEqual(towAlertAt(tow, stay(180), now, 15), AEDT('2026-11-30T16:15'))
  assert.equal(towAlertAt(tow, stay(120), now, 15), null)
  assert.equal(towAlertAt(null, stay(180), now, 15), null)
})

test('nextTow: next clearway start after check-in, or now if one is on; none without a clearway', () => {
  const cw = rule({ type: 'clearway', max_stay_min: null, start_time: '16:30', end_time: '18:30' })
  assert.deepEqual(nextTow([rule({}), cw], AEDT('2026-11-30T14:00')), AEDT('2026-11-30T16:30'))
  const on = AEDT('2026-11-30T17:00')
  assert.deepEqual(nextTow([cw], on), on)
  assert.equal(nextTow([rule({})], on), null)
})

test('timelineAdds: hides the plain "limit ends" pair, keeps clearway/meter/park-again cases', () => {
  const plain: Step[] = [{ at: null, label: 'Free to park', tone: 'go' }, { at: new Date(), label: 'Time limit ends', tone: null }]
  assert.equal(timelineAdds(plain), false)
  assert.equal(timelineAdds([plain[0], { at: new Date(), label: 'Clearway starts, towed', tone: 'stop' }]), true)
  assert.equal(timelineAdds([plain[0], { at: new Date(), label: 'Meter starts', tone: null }]), true)
  assert.equal(timelineAdds([...plain, { at: new Date(), label: 'You can park again', tone: 'go' }]), true)
})

test('holiday lists run at least 60 days ahead (add next year from business.vic.gov.au / qld.gov.au)', async () => {
  const { VIC_PUBLIC_HOLIDAYS, QLD_PUBLIC_HOLIDAYS } = await import('./holidays.ts')
  const soon = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10)
  for (const [name, s] of [['VIC', VIC_PUBLIC_HOLIDAYS], ['QLD', QLD_PUBLIC_HOLIDAYS]] as const) assert.ok([...s].sort().at(-1)! >= soon, name)
})

test('mapLabel: no sign on file is never "No limit"', () => {
  const at = AEDT('2026-11-30T10:00')
  assert.equal(mapLabel([], evaluate([], at), at), 'P')
  const r = [rule({})]
  assert.equal(mapLabel(r, evaluate(r, at), at), '2P')
  const night = AEDT('2026-11-30T23:00') // rule on file but off now: the sign does say no limit until it starts
  assert.equal(mapLabel(r, evaluate(r, night), night), pinLabel(evaluate(r, night), night))
})

test('council data date: says imported, only on official kerbs, from the spot\'s own council', () => {
  const day = new Date(2026, 11, 3)
  assert.match(dataDateText({ official: true, kind: 'kerb' }, day)!, /^Council data imported 3 Dec/)
  assert.equal(dataDateText({ official: true, kind: 'kerb' }, null), null)
  assert.equal(dataDateText({ official: false, kind: 'kerb' }, day), null)
  assert.equal(dataDateText({ official: true, kind: 'car_park' }, day), null)
  assert.equal(importSource({ lat: -37.81, lng: 144.96 }), 'com')
  assert.equal(importSource({ lat: -27.47, lng: 153.02 }), 'bne')
  assert.equal(importSource({ lat: -28.0, lng: 153.43 }), 'gc')
})

test('clearway note: only an OK verdict on a City of Melbourne council kerb', () => {
  const com = { official: true, kind: 'kerb', lat: -37.81, lng: 144.96 }
  assert.match(clearwayNote(com, true)!, /Check the sign/)
  assert.equal(clearwayNote(com, false), null)
  assert.equal(clearwayNote({ ...com, official: false }, true), null) // driver-posted
  assert.equal(clearwayNote({ ...com, kind: 'car_park' }, true), null) // station car parks come from OpenStreetMap
  assert.equal(clearwayNote({ ...com, lat: -27.47, lng: 153.02 }, true), null) // Brisbane
  assert.equal(clearwayNote({ ...com, lat: -28.0, lng: 153.43 }, true), null) // Gold Coast
})
