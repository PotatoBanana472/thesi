// ParkTill mark: a parked car inside a countdown ring. Yellow is the time left, the faint part is time used.
// Usage: npm i --no-save @resvg/resvg-js && node scripts/logo.mjs   (writes assets/ and web/public/)
import { Resvg } from '@resvg/resvg-js'
import { writeFileSync } from 'node:fs'

const GREEN = '#1B6E45', YELLOW = '#FFCB47', CREAM = '#F2F1EC', TRACK = '#468866'

const RING = 'M803 680A336 336 0 1 1 512 176'
const CAR = `<path fill-rule="evenodd" d="M320 533Q320 501 345 489L395 331Q406 299 438 299H586Q618 299 629 331L679 489Q704 501 704 533V619Q704 640 683 640H341Q320 640 320 619ZM448 341L408 451Q401 469 420 469H604Q623 469 616 451L576 341ZM395 512a32 32 0 0 0 0 64h21a32 32 0 0 0 0-64ZM608 512a32 32 0 0 0 0 64h21a32 32 0 0 0 0-64Z"/>
  <path d="M341 606H448V662Q448 683 427 683H362Q341 683 341 662ZM576 606H683V662Q683 683 662 683H597Q576 683 576 662Z"/>`

/** scale: mark size relative to the 1024 artboard. mono: draw everything in one colour, without the faint track. */
function svg({ size, bg, mono, scale = 1 }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">
${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ''}
<g transform="translate(512 512) scale(${scale}) translate(-512 -512)" fill="${mono ?? CREAM}">
  ${mono ? '' : `<circle cx="512" cy="512" r="336" fill="none" stroke="${TRACK}" stroke-width="88"/>`}
  <path d="${RING}" fill="none" stroke="${mono ?? YELLOW}" stroke-width="88" stroke-linecap="round"/>
  ${CAR}
</g></svg>`
}

const png = (s) => new Resvg(s).render().asPng()

/** .ico holding PNG images, one per size. */
function ico(sizes) {
  const images = sizes.map((size) => png(svg({ size, bg: GREEN, scale: 1.2 })))
  const head = Buffer.alloc(6 + 16 * sizes.length)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(sizes.length, 4)
  let offset = head.length
  images.forEach((img, i) => {
    const at = 6 + 16 * i
    head[at] = head[at + 1] = sizes[i]
    head.writeUInt16LE(1, at + 4)
    head.writeUInt16LE(32, at + 6)
    head.writeUInt32LE(img.length, at + 8)
    head.writeUInt32LE(offset, at + 12)
    offset += img.length
  })
  return Buffer.concat([head, ...images])
}

const files = {
  'assets/logo.svg': svg({ size: 1024, bg: GREEN }),
  'assets/icon.png': png(svg({ size: 1024, bg: GREEN })),
  // Adaptive icon: Android crops to the middle ~61%, so the mark shrinks to stay inside.
  'assets/android-icon-foreground.png': png(svg({ size: 512, scale: 0.72 })),
  'assets/android-icon-background.png': png(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="${GREEN}"/></svg>`),
  'assets/android-icon-monochrome.png': png(svg({ size: 432, mono: '#000', scale: 0.72 })),
  // Status bar icon: white on transparent and nearly full-bleed, or the car fills in at 24dp.
  'assets/notification-icon.png': png(svg({ size: 96, mono: '#fff', scale: 1.23 })),
  'assets/favicon.png': png(svg({ size: 48, bg: GREEN, scale: 1.2 })),
  'web/public/img/logo.svg': svg({ size: 1024, bg: GREEN }),
  'web/public/favicon.png': png(svg({ size: 32, bg: GREEN, scale: 1.2 })),
  'web/public/favicon.ico': ico([16, 32, 48]),
  'web/public/apple-touch-icon.png': png(svg({ size: 180, bg: GREEN })),
}
for (const [name, data] of Object.entries(files)) writeFileSync(name, data)
console.log('wrote', Object.keys(files).join(', '))
