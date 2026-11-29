import { test } from 'node:test'
import assert from 'node:assert/strict'
import { colors, pinColor } from './theme.ts'

test('pinColor buckets', () => {
  assert.equal(pinColor(null, false).fill, colors.pinNoTint)
  assert.equal(pinColor(240, true).fill, colors.pinFull)
  assert.equal(pinColor(120, false).fill, colors.pinLongTint)
  assert.equal(pinColor(90, false).fill, colors.surface)
  assert.deepEqual(pinColor(45, false), { fill: colors.pinShort, text: colors.onAccent })
})
