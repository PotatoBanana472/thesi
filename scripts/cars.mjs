// The "Spot posted" cars (features/Kerbside): the SVG art, rasterised to assets/cars with the installed Chrome
// (and Python's Pillow for WebP).
// `node scripts/cars.mjs` (CHROME=path if it lives elsewhere). Side views facing left, in car units, y up from the road.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PX = 3.3; // pixels per car unit: sharp at the largest scale on a 3x phone
const OUT = fileURLToPath(new URL('../assets/cars/', import.meta.url));
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const mix = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const line = (d, stroke, width) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const circle = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;

// Flat illustration: big shapes, one paint colour plus one shade of it, no outlines, gradients or reflections.
const DARK = '#262A33', TYRE = '#17191E', GLASS = '#3F5874', SILVER = '#C3C9D1', WHITE = '#F4F3EE', RED = '#C2343B', LENS = '#EEF1F4';

// The body's underside, rear to front, stepping up over each wheel.
const underside = ({ axles, d, sill, gap = 3 }) => [...axles].reverse().map((cx) => {
  const r = d / 2 + gap, dx = Math.sqrt(r * r - (d / 2 - sill) ** 2);
  return `L ${cx + dx} ${sill} A ${r} ${r} 0 1 1 ${cx - dx} ${sill}`;
}).join(' ');
// The wheel arch over the axle at cx, front to rear, ending on the sill.
const arch = (cx, { d, sill }, r) => {
  const dx = Math.sqrt(r * r - (d / 2 - sill) ** 2);
  return `M ${cx - dx} ${sill} A ${r} ${r} 0 1 0 ${cx + dx} ${sill}`;
};
// A chunky black flare around each arch: the off-road cars only.
const flares = (c) => c.axles.map((x) => line(arch(x, c, c.d / 2 + 5), DARK, 5.5)).join('');

function body(c) {
  const { axles, d, sill, paint, shade, gap = 3 } = c;
  const outline = `${c.top} ${underside(c)} Z`;
  // Arch interiors sit behind the body, so the tyres tuck inside it.
  const wells = axles.map((cx) => path(`${arch(cx, c, d / 2 + gap + 0.6)} Z`, TYRE)).join('');
  return { w: c.len, h: c.h, defs: `<clipPath id="body"><path d="${outline}"/></clipPath>`, art: wells + (c.behind ?? '')
    + path(outline, paint)
    // The one shade tone: everything under the shoulder, on a hard edge. Then the second paint colour, if any.
    + `<g clip-path="url(#body)">` + path(`M 0 0 L 0 ${shade[0]} L ${c.len} ${shade[1]} L ${c.len} 0 Z`, mix(paint, '#000000', 0.2))
    + (c.roofPaint ? path(...c.roofPaint) : '') + `</g>`
    + c.glass.map((g) => path(g, c.pane ?? GLASS)).join('')
    + path(c.head, LENS) + path(c.tail, RED)
    + c.over };
}

// A wheel, centred, y either way (it spins): tyre, one flat disc, and a few big shapes so the spin shows.
// rim is the disc's share of the diameter. holes are cut in the disc; spokes are [count, width] on a dark dish.
function wheel({ d, rim, face, holes, spokes, ring = 1.8 }) {
  const r = d / 2, a = r * rim;
  const around = (n, f) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${(i * 360) / n})">${f}</g>`).join('');
  return { w: d, h: d, spin: true, defs: '', art: `<g transform="translate(${r} ${r})">`
    + circle(0, 0, r, TYRE)
    + circle(0, 0, a, face)
    + (holes ? around(holes, circle(0, -a * 0.56, a * 0.21, TYRE)) : '')
    + (spokes ? circle(0, 0, a - ring, TYRE) + around(spokes[0], path(`M ${-spokes[1] / 2} 0 L ${-spokes[1] / 2} ${1 - a} L ${spokes[1] / 2} ${1 - a} L ${spokes[1] / 2} 0 Z`, face)) : '')
    + circle(0, 0, a * 0.24, face)
    + `</g>` };
}

const HATCH = {
  // Lagoon hot hatch: white roof running into a big white spoiler, white wheels.
  len: 190, h: 80, sill: 11, paint: '#0E9FB0', shade: [27, 29], d: 35, axles: [37, 154], rim: 0.7, holes: 4, face: WHITE,
  top: 'M 6 11 C 2 13 1.5 18 1.5 26 C 2 34 6 39 14 41 C 28 45 44 46.5 60 48 L 85 68 C 89 71.5 93 73 100 73 L 150 72 C 160 71.5 167 69 171 65 L 184 46 C 188 40 189 34 189 26 L 188.5 18 C 188 13 185 11 181 11',
  roofPaint: ['M 70 62 L 190 64 L 190 80 L 70 80 Z', WHITE],
  glass: ['M 69 49 L 88 64.5 Q 91 66.5 96 66.5 L 112 66.5 L 112 49 Z', 'M 119 49 L 119 66.5 L 150 66 Q 157 65.5 161 61 L 169 49 Z'],
  head: 'M 2.5 33 L 5.5 38.5 L 21 42 L 17 34.5 Z', lamp: [5, 35],
  tail: 'M 180 53 L 188 40 L 178 41 Z',
};
HATCH.over = path('M 158 73 L 189 72 L 186 65 L 169 66 Z', WHITE) + path('M 58 11 L 133 11 L 133 17 L 58 17 Z', DARK);

const UTE = {
  // Burnt-ochre dual cab: snorkel, bull bar, black sports bar and a swag in the tray.
  len: 232, h: 98, sill: 20, paint: '#C9641F', shade: [40, 40], d: 42, axles: [44, 182], rim: 0.56, holes: 6, face: SILVER,
  top: 'M 10 20 C 7 22 6 28 6 36 L 6 53 C 6 58 10 60 17 61 L 64 64 L 82 84 C 84 86.5 88 88 94 88 L 142 88 C 149 88 152 85 152.5 80 L 154 62 L 231 62 L 231 24 C 231 21 229 20 226 20',
  glass: ['M 72 64 L 87 80.5 Q 89 83 94 83 L 112 83 L 112 64 Z', 'M 119 64 L 119 83 L 141 83 Q 146 83 146.5 78 L 147.5 64 Z'],
  head: 'M 6 55.5 L 27 57 L 24 49.5 L 6 49 Z', lamp: [8, 51],
  tail: 'M 224 56 L 231 56 L 231 38 L 224 38 Z',
};
UTE.behind = line('M 160 61 L 168 79 L 182 79 L 198 61', DARK, 6)
  + path('M 191 61 L 225 61 C 230 61 230 74 225 74 L 191 74 C 186 74 186 61 191 61 Z', '#7C7A4E');
UTE.over = flares(UTE)
  + path('M 72 15 L 154 15 L 152 21 L 74 21 Z', DARK)
  + line('M 63 56 L 72 66 L 85 85 L 85 92', DARK, 5) + path('M 79 90 L 91 90 L 91 97 L 79 97 Z', DARK)
  + path('M 5 20 L 22 20 L 23 31 L 5 31 Z', DARK) + line('M 14 25 L 3 25 L 3 55 Q 3 59 10 59', DARK, 4.5)
  + path('M 217 20 L 232 20 L 232 27 L 218 27 Z', DARK);

const WAGON = {
  // Mulberry tourer with a surfboard on the racks.
  len: 222, h: 90, sill: 11, paint: '#9C3F7E', shade: [26, 29], d: 36, axles: [42, 175], rim: 0.7, holes: 3, face: SILVER,
  top: 'M 7 11 C 2 13 1.5 19 1.5 26 C 2 34 7 38 16 40 C 32 43 50 45 70 46 L 96 65 C 101 69 106 70 114 70 L 196 69 C 206 69 210 66 212 61 L 218 45 C 221 39 222 33 221.5 25 L 221 17 C 220 13 217 11 212 11',
  glass: ['M 80 47 L 100 62.5 Q 103 65 109 65 L 125 65 L 125 47 Z', 'M 132 47 L 132 65 L 169 65 L 169 47 Z', 'M 176 47 L 176 65 L 195 64.5 Q 201 64 203 60 L 208 47 Z'],
  head: 'M 2.5 32 L 6 37.5 L 27 41.5 L 22 34 Z', lamp: [5, 34.5],
  tail: 'M 211 61 L 218 44 L 208 45 Z',
};
WAGON.over = path('M 63 11 L 154 11 L 154 16 L 63 16 Z', DARK)
  // Rack feet, then the board lying on them: nose forward, fin up at the tail.
  + line('M 123 70 L 123 77 M 180 69.5 L 180 77', DARK, 4)
  + path('M 184 83 L 199 90 L 203 82 Z', '#E8722A')
  + path('M 66 79 C 90 73.5 172 73.5 206 76.5 C 215 78 215 83 206 84.5 C 170 88.5 98 87 66 79 Z', '#F6EDD3')
  + line('M 80 79.8 L 208 80.4', '#E8722A', 3);

const SUV = {
  // Desert-sand off-roader: white roof, roof rack with a light, spare on the tailgate.
  len: 212, h: 99, sill: 20, paint: '#D2A85F', shade: [39, 39], d: 43, axles: [42, 164], rim: 0.6, holes: 5, face: WHITE,
  top: 'M 7 20 C 3 22 2 30 2.5 42 L 3 54 C 4 58 8 60 14 60.5 L 58 62 L 71 83 C 73 86 76 87 80 87 L 188 87 C 194 87 197 84 197.5 79 L 201 58 L 201 27 C 201 22 198 20 193 20',
  roofPaint: ['M 56 82 L 212 82 L 212 99 L 56 99 Z', WHITE],
  glass: ['M 67 63 L 77 79.5 Q 78 81 81 81 L 114 81 L 114 63 Z', 'M 121 63 L 121 81 L 154 81 L 154 63 Z', 'M 161 63 L 161 81 L 186 81 Q 190 81 191 77 L 193 63 Z'],
  head: 'M 3 48 L 3.5 56 L 23 56.5 L 23 49 Z', lamp: [5.5, 51],
  tail: 'M 193 75 L 198 75 L 200 59 L 195 59 Z',
};
SUV.over = flares(SUV)
  + path('M 68 15 L 139 15 L 137 22 L 70 22 Z', DARK)
  + path('M 3 20 L 20 20 L 19 31 L 3 31 Z', DARK)
  + line('M 98 87 L 98 93 M 142 87 L 142 93 M 182 87 L 182 93', DARK, 3.5) + line('M 88 93.5 L 189 93.5', DARK, 4.5)
  + path('M 80 90 L 91 90 L 91 98 L 80 98 Z', DARK) + path('M 80 91.5 L 84 91.5 L 84 96.5 L 80 96.5 Z', '#FFF3C4')
  // The spare, edge on.
  + path('M 199 34 L 206 34 Q 212 34 212 40 L 212 68 Q 212 74 206 74 L 199 74 Z', TYRE) + path('M 204 41 L 209 41 L 209 67 L 204 67 Z', '#A8864C');

const SEDAN = {
  // Electric violet sports sedan: low and wide, a tall black wing, splitter and skirt, bronze spokes.
  len: 224, h: 70, sill: 9, gap: 2.5, paint: '#6A3FE0', shade: [26, 30], d: 39, axles: [43, 176], rim: 0.78, spokes: [5, 5], ring: 2.6, face: '#C98F45',
  // The bonnet only ever rises from nose to windscreen: no bulge over the front wheel.
  top: 'M 8 9 C 3 11 1.5 16 2 22 C 2.5 28 5 32 11 34.5 C 22 41 32 44.5 46 45.5 L 84 47 C 98 56 109 64 125 65 C 141 66 152 63 162 58 L 181 48.5 L 218 47 C 221 46.5 222 45 222 42 C 223 32 222.5 24 221 17 C 220 12 217 9 212 9',
  glass: ['M 93 47.5 C 102 55 112 61 125 61.5 L 128 61.5 L 128 47.5 Z', 'M 135 47.5 L 135 61.5 C 144 61 152 58.5 159 55 L 173 47.5 Z'],
  head: 'M 3 27.5 L 6.5 32.5 L 31 41.5 L 25 33 Z', lamp: [6, 31],
  tail: 'M 222 44 L 202 43 L 207 37.5 L 222.5 37.5 Z',
};
SEDAN.over = path('M 204 46 L 211 46 L 214 57 L 207 57 Z', DARK) + path('M 193 58 L 224 62 L 223.5 55.5 L 197 53.5 Z', DARK)
  + path('M 67 9 L 152 9 L 150 14.5 L 69 14.5 Z', DARK)
  + path('M 0 7 L 24 7 L 22 13 L 2 13 Z', DARK)
  + path('M 222 22 C 213 22 205 18 200 9 L 214 9 C 219 10 222 15 222 22 Z', DARK);

const COUPE = {
  // The prize: long-bonnet gold fastback, black roof flowing to the tail, black wheels ringed in silver.
  len: 220, h: 68, sill: 10, gap: 2.5, paint: '#E3A916', shade: [28, 30], d: 39, axles: [44, 170], rim: 0.76, spokes: [5, 3.6], ring: 2, face: SILVER, pane: '#7E9DBA',
  top: 'M 9 10 C 4 12 1.5 17 2 23 C 3.5 30 9 34 18 37 C 30 43 40 45 55 45.5 L 98 46.5 C 110 54 122 63 139 63.5 C 154 64 170 58 190 50.5 L 213 49 C 217 48 219 45 219 42 C 219.5 36 219.5 31 219 26 C 218.5 17 216 11 207 10',
  roofPaint: ['M 94 46 C 109 55 122 64 139 64.5 C 154 65 171 58.5 194 49.5 L 199 46 Z', DARK],
  glass: ['M 110 48.5 C 119 55 127 59 139 59 L 148 59 L 146 48.5 Z', 'M 154 48.5 L 155 58.5 C 163 56.5 171 53 180 49 Z'],
  head: 'M 6 29 C 12 34.5 22 38 34 39.5 L 27 32 Z', lamp: [9, 31],
  tail: 'M 219 43 L 202 42.5 L 206 37 L 219.5 37 Z',
};
COUPE.over = path('M 66 10 L 148 10 L 146 15 L 68 15 Z', SILVER)
  + path('M 1.8 21 C 8 21 16 19 20 11 L 9 10.5 C 4 12 2 16 1.8 21 Z', DARK)
  + path('M 219 22 C 210 22 202 18 198 10.5 L 208 10.5 C 215 11 218 16 219 22 Z', DARK);

const CARS = { hatchback: HATCH, ute: UTE, wagon: WAGON, suv: SUV, 'sports-sedan': SEDAN, coupe: COUPE };

const sprites = Object.entries(CARS).flatMap(([name, c]) => {
  // The lit headlamp is its own sprite on the body's canvas, so it lines up and can fade in.
  const lit = { w: c.len, h: c.h, defs: '', art: path(c.head, '#FFF3C4') };
  return [[name, body(c)], [`${name}-lamp`, lit], [`${name}-wheel`, wheel(c)]];
}).map(([file, s]) => {
  const W = Math.round(s.w * PX), H = Math.round(s.h * PX);
  const flip = s.spin ? '' : `translate(0 ${s.h}) scale(1 -1)`;
  return { file, W, H, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${s.w} ${s.h}" preserveAspectRatio="none"><defs>${s.defs}</defs><g transform="${flip}">${s.art}</g></svg>` };
});

// One headless run: the page draws every SVG on a canvas and leaves the PNGs in the DOM.
const tmp = mkdtempSync(join(tmpdir(), 'cars-'));
const html = join(tmp, 'cars.html');
writeFileSync(html, `<pre></pre><script>Promise.all(${JSON.stringify(sprites)}.map((s) => new Promise((done) => {
  const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = s.W; c.height = s.H; c.getContext('2d').drawImage(i, 0, 0); done(s.file + ' ' + c.toDataURL()); };
  i.src = 'data:image/svg+xml,' + encodeURIComponent(s.svg);
}))).then((all) => document.querySelector('pre').textContent = all.join('\\n'));</script>`);
const dom = execFileSync(CHROME, ['--headless=new', `--user-data-dir=${join(tmp, 'profile')}`, '--virtual-time-budget=5000', '--dump-dom', pathToFileURL(html).href], { maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).toString();

mkdirSync(OUT, { recursive: true });
const found = [...dom.matchAll(/([\w-]+) data:image\/png;base64,([A-Za-z0-9+/=]+)/g)];
if (found.length !== sprites.length) throw new Error(`rendered ${found.length} of ${sprites.length} sprites`);
for (const [, file, b64] of found) {
  const png = Buffer.from(b64, 'base64');
  writeFileSync(join(OUT, `${file}.png`), png);
}
rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
// Python's Pillow turns them into WebP: lossless suits flat colour, and Android reads it natively.
execFileSync('python', ['-c', `import glob, os
from PIL import Image
files = glob.glob('*.png')
for f in files:
    Image.open(f).save(f[:-3] + 'webp', lossless=True, method=6)
    os.remove(f)
print(len(files), 'sprites,', sum(map(os.path.getsize, glob.glob('*.webp'))) // 1024, 'KB')`], { cwd: OUT, stdio: 'inherit' });
