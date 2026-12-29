import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PAINT, colors, paint, recolour, scheme, themed } from './theme.ts'

test('paint: only a free spot is green; text is ink; red is lighter as text on asphalt', () => {
  assert.equal(paint('free').fill, PAINT.green)
  for (const t of ['soon', 'full', 'unknown', 'no'] as const) assert.notEqual(paint(t).fill, PAINT.green, t)
  assert.equal(paint('soon').text, PAINT.ink)
  assert.equal(paint('no').text, PAINT.ink)
  assert.notEqual(paint('no').ink, paint('no').fill)
})

test('recolour: colors and themed sheets change in place', () => {
  const sheet = themed(() => ({ box: { backgroundColor: colors.bg } }))
  const light = colors.bg
  recolour('dark')
  assert.equal(scheme, 'dark')
  assert.notEqual(colors.bg, light)
  assert.equal(sheet.box.backgroundColor, colors.bg)
  recolour('light')
  assert.equal(sheet.box.backgroundColor, light)
})
