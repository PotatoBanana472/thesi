import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PAINT, colors, paint, recolour, scheme, themed } from './theme.ts'

test('paint: one paint per tone; red gets white text and a lighter ink on asphalt', () => {
  assert.equal(paint('free').fill, PAINT.green)
  assert.equal(paint('soon').text, PAINT.ink)
  assert.equal(paint('unknown').fill, PAINT.slate) // never green
  assert.deepEqual(paint('no'), { fill: PAINT.red, text: PAINT.ink, ink: '#F2766B' })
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
