// Thesi mark: θ, first letter of θέση ("place"). The ring is a countdown arc with time running out
// (gap at 10 to 12 o'clock); the bar is a yellow sign plate.
// Usage: npm i --no-save @resvg/resvg-js && node scripts/logo.mjs assets
import { Resvg } from '@resvg/resvg-js'
import { writeFileSync } from 'node:fs'

const out = process.argv[2]
const GREEN = '#1B6E45', YELLOW = '#FFCB47', CREAM = '#F2F1EC'

// Ring: tall ellipse (rx230, ry310) like the letter, from 12 o'clock clockwise 300 degrees.
const RING = 'M512 202 A230 310 0 1 1 312.8 357'

/** scale: mark size relative to the 1024 artboard. */
function svg({ size, bg, pin = CREAM, wedge = YELLOW, scale = 1 }) {
  const t = `translate(512 512) scale(${scale}) translate(-512 -512)`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">
${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ''}
<g transform="${t}">
  <rect x="322" y="462" width="380" height="100" rx="20" fill="${wedge}"/>
  <path d="${RING}" fill="none" stroke="${pin}" stroke-width="100" stroke-linecap="round"/>
</g></svg>`
}

const files = {
  'logo.svg': svg({ size: 1024, bg: GREEN }),
  'icon.png': svg({ size: 1024, bg: GREEN }),
  // Adaptive icon: Android crops to the middle ~61%, so the mark shrinks to stay inside.
  'android-icon-foreground.png': svg({ size: 512, scale: 0.72 }),
  'android-icon-background.png': `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="${GREEN}"/></svg>`,
  'android-icon-monochrome.png': svg({ size: 432, pin: '#000', wedge: '#000', scale: 0.72 }),
  'splash-icon.png': svg({ size: 1024, pin: GREEN, scale: 0.9 }),
  'favicon.png': svg({ size: 48, bg: GREEN, scale: 1.15 }),
}
for (const [name, s] of Object.entries(files)) {
  writeFileSync(`${out}/${name}`, name.endsWith('.svg') ? s : new Resvg(s).render().asPng())
}
console.log('wrote', Object.keys(files).join(', '))
