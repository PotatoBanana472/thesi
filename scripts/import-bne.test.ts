import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseSign, parseTimes, transform } from './import-bne.ts'

const w = (s: string | null, overlay = false) => parseTimes(s, overlay)?.map((x) => [x.days.join(''), x.start, x.end])

test('Brisbane days and times', () => {
  assert.deepEqual(w(null), [['1234567', '00:00', '00:00']])
  assert.deepEqual(w('MON-FRI:8am-5:30pm ,SAT:8am-12noon'), [['12345', '08:00', '17:30'], ['6', '08:00', '12:00']])
  assert.deepEqual(w('MON-FRI:8 AM-5:30 PM ,SAT:8 AM-12 NOON'), [['12345', '08:00', '17:30'], ['6', '08:00', '12:00']])
  assert.deepEqual(w('DAILY:7:00AM-10:00PM'), [['1234567', '07:00', '22:00']])
  assert.deepEqual(w(':7am-7pm'), [['1234567', '07:00', '19:00']])
  assert.deepEqual(w('FRI-SUN:6pm-midnight'), [['567', '18:00', '00:00']])
  assert.equal(w(':7am-9am ,SCHOOLDAYS:2pm-4pm'), undefined) // parking sign on school days: skip
  assert.deepEqual(w(':7am-9am ,SCHOOLDAYS:2pm-4pm', true), [['1234567', '07:00', '09:00'], ['12345', '14:00', '16:00']])
  assert.equal(w('EVENTDAYSONLY:12noon-10pm'), undefined)
  assert.deepEqual(w('MON-FRI:7am-7pm ,EVENT DAYS EXCEPTED:-', true), [['12345', '07:00', '19:00']])
  assert.deepEqual(w('null:7 AM-9 AM', true), [['1234567', '07:00', '09:00']])
  assert.deepEqual(w('MON-FRI:6-9am ,MON-FRI:3-7pm', true), [['12345', '06:00', '09:00'], ['12345', '15:00', '19:00']])
  assert.deepEqual(w('DAILY:11-1pm'), [['1234567', '11:00', '13:00']])
  assert.equal(w('PUBLIC HOLIDAYS:7am-9am'), undefined)
  assert.equal(w('ALL OTHER TIMES:-'), undefined)
})

test('Brisbane sign types', () => {
  const rule = (t: string, times: string | null) => {
    const r = parseSign(t, times)
    return r && r !== 'ignore' ? Object.entries(r).map(([k, rs]) => [k, rs?.map((x) => `${x.type}/${x.max_stay_min}`)]) : r
  }
  assert.deepEqual(rule('2P Parallel', 'MON-FRI:7am-6pm'), [['park', ['timed/120']]])
  assert.deepEqual(rule('1/4P Parallel', null), [['park', ['timed/15']]])
  assert.deepEqual(rule('P 10 Minute Parallel', null), [['park', ['timed/10']]])
  assert.deepEqual(rule('12P Pay By App', null), [['park', ['metered/720']]])
  assert.deepEqual(rule('P (No Limit)', null), [['park', []]])
  assert.equal(rule('P (No Limit)', 'ALL OTHER TIMES:-'), null)
  assert.deepEqual(rule('Clearway C Linear Repeater-Specified Times', 'MON-FRI:4pm-7pm'), [['overlay', ['clearway/null']]])
  assert.deepEqual(rule('Clearway C', 'MON-FRI:4pm-7pm'), [['overlay', ['clearway/null']]])
  assert.deepEqual(rule('C Tow Away', ':7am-9am ,MON-FRI:4pm-6pm'), [['overlay', ['clearway/null', 'clearway/null']]])
  assert.equal(rule('C Tow Away', 'AT ALL TIMES:-'), 'ignore') // like No Stopping Any Time
  assert.equal(rule('Clearway C', null), 'ignore')
  assert.equal(rule('No Stopping Specified Times', null), null) // "specified" but no times given
  assert.equal(rule('No Stopping Any Time', null), 'ignore')
})

test('a clearway on the stretch joins its parking; an unreadable one skips it', () => {
  const at = (type: string, times: string | null, street = 'ANN STREET', lng = 153.0301) =>
    ({ type, times, street, suburb: 'BRISBANE CITY', lat: -27.4651, lng })
  const { spots } = transform([
    at('2P Parallel', 'MON-FRI:7am-6pm'), at('2P Parallel', 'MON-FRI:7am-6pm', 'ANN STREET', 153.0303),
    at('Clearway C Linear Repeater-Specified Times', 'MON-FRI:4pm-7pm'),
    at('1P Parallel', null, 'EDWARD STREET'), at('No Parking Specified Times', null, 'EDWARD STREET'),
  ])
  assert.equal(spots.length, 1)
  assert.equal(spots[0].label, 'Ann Street, Brisbane City')
  assert.deepEqual(spots[0].rules.map((r) => r.type), ['timed', 'clearway'])
  assert.ok(spots[0].ref.startsWith('bne:'))
})

test('a part-time zone on the same post and arrow blocks that parking', () => {
  const at = (type: string, times: string | null, dir: string | null, lat = -27.4651) =>
    ({ type, times, dir, street: 'ELIZABETH STREET', suburb: 'BRISBANE CITY', lat, lng: 153.0301 })
  const park = at('P 10 Minute Parallel', 'MON-FRI:9:00AM-4:00PM', 'Right')
  const types = (...zones: ReturnType<typeof at>[]) => transform([park, ...zones]).spots.map((s) => s.rules.map((r) => r.type))
  assert.deepEqual(types(at('Taxi Zone', ':7pm-midnight ,:midnight-7am', 'Right', -27.465102)), [['timed', 'no_stopping', 'no_stopping']])
  assert.deepEqual(types(at('Loading Zone', 'MON-FRI:7am-9am', 'Bi-Directional')), [['timed', 'loading']])
  assert.deepEqual(types(at('Taxi Zone', ':7pm-midnight', 'Left')), [['timed']]) // the bays on the other side of the post
  assert.deepEqual(types(at('Taxi Zone', ':7pm-midnight', 'Right', -27.4652)), [['timed']]) // another post, 11 m away
  assert.deepEqual(types(at('Taxi Zone', 'ALL OTHER TIMES:-', 'Right')), []) // can't read it: don't show the parking
})

test('a restriction just over the grid line still joins the parking beside it', () => {
  const at = (type: string, times: string | null, lat: number, street = 'KNAPP STREET', suburb = 'FORTITUDE VALLEY') =>
    ({ type, times, street, suburb, lat, lng: 153.0301 })
  const park = at('2P Parallel', 'MON-FRI:7am-7pm', -27.47999) // the grid line is at -27.48
  const clearway = 'Clearway C', peak = 'MON-FRI:4pm-7pm'
  const types = (...near: ReturnType<typeof at>[]) => transform([park, ...near]).spots.map((s) => s.rules.map((r) => r.type))
  assert.deepEqual(types(at(clearway, peak, -27.48001)), [['timed', 'clearway']]) // 2 m
  assert.deepEqual(types(at(clearway, peak, -27.48001, 'KNAPP STREET', 'NEWSTEAD')), [['timed', 'clearway']]) // the street crosses into another suburb
  assert.deepEqual(types(at(clearway, peak, -27.4806)), [['timed']]) // 68 m
  assert.deepEqual(types(at(clearway, peak, -27.48001, 'ANN STREET')), [['timed']])
  assert.deepEqual(types(at('No Parking Specified Times', null, -27.48001)), []) // can't read it: don't show the parking
})
