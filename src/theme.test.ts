import { test } from 'node:test'
import assert from 'node:assert/strict'
import { colors, pinColor } from './theme.ts'

test('pinColor buckets', () => {
  assert.equal(pinColor(null, false), colors.pinNo)
  assert.equal(pinColor(240, true), colors.pinFull)
  assert.equal(pinColor(120, false), colors.pinLong)
  assert.equal(pinColor(90, false), colors.surface)
  assert.equal(pinColor(45, false), colors.pinShort)
})
