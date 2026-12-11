import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hhmm, parseBay, transform } from './import-gc.ts'

const one = (type: string, desc: string | null) => parseBay(type, desc)?.map((r) => [r.days.join(''), r.start_time, r.end_time, r.max_stay_min])

test('times', () => {
  assert.equal(hhmm('9AM'), '09:00')
  assert.equal(hhmm('5:30 PM'), '17:30')
  assert.equal(hhmm('12NOON'), '12:00')
  assert.equal(hhmm('12AM'), '00:00')
  assert.equal(hhmm('5P'), null)
})

test('Gold Coast sign text -> rules', () => {
  assert.deepEqual(parseBay('UNRESTRICTED', 'No Sign'), [])
  assert.deepEqual(parseBay('UNRESTRICTED', null), [])
  assert.equal(parseBay('UNRESTRICTED', '2P 9AM-5PM'), null)
  assert.deepEqual(one('2 HOUR TIMED', '9am - 5pm Mon - Fri'), [['12345', '09:00', '17:00', 120]])
  assert.deepEqual(one('3 HOUR TIMED', '3P 7AM-6PM (DAILY)'), [['1234567', '07:00', '18:00', 180]])
  assert.deepEqual(one('2 HOUR TIMED', '2P 9AM - 5PM MON-FRI, 9AM - 12NOON SAT'),
    [['12345', '09:00', '17:00', 120], ['6', '09:00', '12:00', 120]])
  assert.deepEqual(one('3 HOUR TIMED', '3P 9AM-5PM MON-SAT & 6AM-5PM SUN'),
    [['123456', '09:00', '17:00', 180], ['7', '06:00', '17:00', 180]])
  assert.deepEqual(one('3 HOUR TIMED', '3P 9AM-5PM SAT, SUN & PUBLIC HOLS'), [['67', '09:00', '17:00', 180]])
  assert.deepEqual(one('8 HOUR TIMED', '8P SAT, SUN & PUBLIC HOLS'), [['67', '00:00', '00:00', 480]])
  assert.deepEqual(one('3 HOUR TIMED', '3P ALL DAY'), [['1234567', '00:00', '00:00', 180]])
  assert.equal(parseBay('4 HOUR TIMED', '4P PARKING AREA 9AM-5P MON-FRI'), null) // typo: skip, don't guess
  assert.equal(parseBay('2 HOUR TIMED', '3P 9AM-5PM'), null) // type and sign disagree
  assert.equal(parseBay('2 HOUR TIMED', null), null)
  assert.equal(parseBay('ALL DAY PAID', '9am - 5pm'), null)
})

test('bays on one street stretch become one spot; far ones split', () => {
  const bay = (lat: number) => ({ type: '2 HOUR TIMED', desc: '2P 9AM-5PM', street: 'MARINE PARADE', suburb: 'LABRADOR', lat, lng: 153.4 })
  const { spots, skipped } = transform([bay(-27.9401), bay(-27.94015), bay(-27.9402), bay(-27.95), { ...bay(-27.94), desc: null }])
  assert.equal(spots.length, 2)
  assert.equal(spots.find((s) => s.approx_bays === 3)?.label, 'Marine Parade, Labrador')
  assert.ok(spots.every((s) => s.ref.startsWith('gc:')))
  assert.equal([...skipped.values()][0], 1)
})
