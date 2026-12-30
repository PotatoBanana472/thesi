import test from 'node:test'
import assert from 'node:assert/strict'
import { activeGuestStay, extendGuestStay, newGuestStay, nextKept, orKept } from './guestStay.ts'

const T0 = new Date('2026-12-13T10:00:00Z')

test('guest stay: new, extend, and expiry', () => {
  const s = newGuestStay(7, 60, T0)
  assert.equal(s.expires_at, '2026-12-13T11:00:00.000Z')
  assert.equal(extendGuestStay(s, 30).expires_at, '2026-12-13T11:30:00.000Z')
  assert.deepEqual(activeGuestStay(JSON.stringify(s), new Date('2026-12-13T10:30:00Z')), s)
  assert.equal(activeGuestStay(JSON.stringify(s), new Date('2026-12-13T11:00:01Z')), null)
  const hour = 60 * 60_000 // the Parked page keeps an ended stay for an hour, to show time's up
  assert.deepEqual(activeGuestStay(JSON.stringify(s), new Date('2026-12-13T11:59:00Z'), hour), s)
  assert.equal(activeGuestStay(JSON.stringify(s), new Date('2026-12-13T12:00:01Z'), hour), null)
  assert.equal(activeGuestStay('not json', T0), null)
  assert.equal(activeGuestStay(null, T0), null)
})

test('kept server stay: used when the server cannot be asked, never over its answer', async () => {
  const s = newGuestStay(7, 60, T0)
  const offline = () => Promise.reject(new Error('offline'))
  assert.deepEqual(await orKept(offline, () => s), s)
  await assert.rejects(orKept(offline, () => null), /offline/)
  await assert.rejects(orKept(offline, () => undefined), /offline/)
  const raw = JSON.stringify(s), hour = 60 * 60_000 // ended at 11:00: kept for the grace hour only
  assert.deepEqual(await orKept(offline, () => activeGuestStay(raw, new Date('2026-12-13T11:30:00Z'), hour)), s)
  await assert.rejects(orKept(offline, () => activeGuestStay(raw, new Date('2026-12-13T12:30:00Z'), hour)), /offline/)
  assert.equal(await orKept(async () => null, () => s), null)
})

test('kept server stay: a server null drops a running one, an expired one stays for the grace view', () => {
  const s = newGuestStay(7, 60, T0), raw = JSON.stringify(s)
  const running = new Date('2026-12-13T10:30:00Z'), expired = new Date('2026-12-13T11:30:00Z')
  assert.equal(nextKept(s, null, running), raw)
  assert.equal(nextKept(null, raw, running), null)
  assert.equal(nextKept(null, raw, expired), raw)
})
