import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PAINT, paint } from './theme.ts'

test('paint: one paint per tone; red gets white text and a lighter ink on asphalt', () => {
  assert.equal(paint('free').fill, PAINT.green)
  assert.equal(paint('soon').text, PAINT.ink)
  assert.deepEqual(paint('no'), { fill: PAINT.red, text: PAINT.white, ink: '#F2766B' })
})
