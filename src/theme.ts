import { useSyncExternalStore } from 'react';

// Asphalt & Line Paint (2026-12-11, .impeccable/surfaces/src-app-index-tsx.md): the map is the street, painted like a road.
// Paint (muted 2026-12-11, softer than raw road paint): white #F4F3EE, yellow #E3BC4E (freeing soon only), green #5FA97E (free), red #D06A5F (can't park only).
// Slate #7189B5 (2026-12-29): you may park, room not known. Not paint that claims anything.
// All fills take ink text (>= 4.8:1); white on the muted red would be 3.8:1.
// Dark = asphalt (bluestone-cool); light = concrete daylight, same paint. rounded plates and chrome (radius below), 2 dp painted rules, no shadows.
export const PAINT = { white: '#F4F3EE', yellow: '#E3BC4E', green: '#5FA97E', red: '#D06A5F', slate: '#7189B5', ink: '#1B1C1E' };
export const RED_ON_ASPHALT = '#F2766B'; // red as text or a ring on the dark hero/map plates: at least 4:1 (rings), 6:1 on dark bg

const dark = {
  bg: '#101A2E', // night navy
  map: '#101A2E',
  surface: '#1A2844', // sheet and card: one step up
  sunken: '#0A1222', // block fill: one step down
  line: '#2E4166', // kerb rule between blocks
  border: '#7189B5', // 4.2:1 on surface, 3.2:1 on pressed: control edges
  text: PAINT.white,
  textMuted: '#AFBBD4', // 7.6:1 on surface
  onAccent: PAINT.ink,
  shadow: '#000000', // photo viewer backdrop only: this world has no shadows

  accent: PAINT.green, // fills: count bar, switches, spinners
  accentTint: '#173F38',
  pressed: '#2A3B5F', // neutral pressed row tint (green means free parking)
  accentInk: '#5FC98B', // green text on surface: 7.1:1
  accentInkMuted: '#8FD3AB',
  // Parked! hero: lifted navy field, yellow paint ring.
  hero: '#21335A',
  onHero: PAINT.white,
  onHeroMuted: '#B5C2DC', // 7:1 on hero
  heroTrack: '#3D5380',

  action: PAINT.white, // primary buttons, selected chips: ink in light, white in dark (not paint, so yellow/green/red keep their status meaning)
  onAction: PAINT.ink, // 15:1 on action; action vs sheet surface 13:1
  highlight: PAINT.yellow, // "freeing soon" status, the parked card
  onHighlight: PAINT.ink,
  highlightInk: PAINT.yellow, // yellow as text on bg 9.6:1, surface 8.1:1
  highlightTint: '#3B361F',

  pinLong: PAINT.green, // >= 2 h, free
  pinShort: PAINT.yellow, // < 1 h / freeing soon
  pinFull: PAINT.white, // full: a white kerb
  pinNo: PAINT.red,
  pinLongTint: '#173F38',
  pinLongInk: '#5FC98B',
  pinNoTint: '#442335',
  pinNoInk: '#F29A90',

  signPermit: '#5FC98B',
  signNo: '#F78F85',
  signDisabled: '#85B2EC',

  userDot: PAINT.white,

  float: '#0A1222', // search slab and map chrome: deepest navy, white painted edge
  floatEdge: PAINT.white,
  casing: '#0A1222', // under map paint
  parked: PAINT.yellow,
  onParked: PAINT.ink,
};

const light: typeof dark = {
  bg: '#F3F1EB', // daylight concrete: pale and warm, not mid-grey
  map: '#E7E5DD',
  surface: '#FBFAF6',
  sunken: '#E8E5DD',
  line: '#D6D3CA',
  border: '#7A7F84', // 3.9:1 on surface, 3.6:1 on bg: control edges
  text: PAINT.ink,
  textMuted: '#4D5156', // 7.0:1 on surface
  onAccent: PAINT.ink,
  shadow: '#000000',

  accent: PAINT.green,
  accentTint: '#CFE5D6',
  pressed: '#ECE9E1',
  accentInk: '#17663A', // 6.4:1 on surface
  accentInkMuted: '#2F6E49',
  hero: '#26282A', // Parked! stays asphalt in daylight: the yellow ring needs the dark field
  onHero: PAINT.white,
  onHeroMuted: '#BDBEB8',
  heroTrack: '#4A5058',

  action: PAINT.ink, // 16:1 vs the sheet surface
  onAction: '#FBFAF6', // 16:1 on action
  highlight: PAINT.yellow,
  onHighlight: PAINT.ink,
  highlightInk: '#7A5F00', // yellow can't be text on concrete; dark ochre 5.6:1
  highlightTint: '#F3E6B0',

  pinLong: PAINT.green,
  pinShort: PAINT.yellow,
  pinFull: PAINT.white,
  pinNo: PAINT.red,
  pinLongTint: '#CFE5D6',
  pinLongInk: '#17663A',
  pinNoTint: '#F1D6D2',
  pinNoInk: '#8C1D17',

  signPermit: '#17663A',
  signNo: '#B3261E',
  signDisabled: '#1E5AA8',

  userDot: PAINT.ink,

  float: '#FBFAF6',
  floatEdge: '#A8A59B', // soft kerb grey: no black outline on a light map
  casing: '#78766E', // under map paint: 3.6:1 on the light map (WCAG 1.4.11), 4.3:1 on roads; warm grey, not a black outline
  parked: PAINT.yellow,
  onParked: PAINT.ink,
};

// theme.ts also runs under `node --test`, where react-native and expo-sqlite aren't loadable.
// The Menu's appearance choice lives in localStorage 'theme' ('light' | 'dark'; absent = follow the system).
export function readPref(): 'light' | 'dark' | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('expo-sqlite/localStorage/install');
    const v = globalThis.localStorage?.getItem('theme');
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

function isDark(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Appearance } = require('react-native');
    const pref = readPref();
    // Native UI (alerts, system bars) follows the choice too.
    // 'unspecified' clears an earlier Light/Dark: the native override survives a JS reload.
    Appearance.setColorScheme(pref ?? 'unspecified');
    // Fires for the Menu's choice and for the phone switching while on System.
    Appearance.addChangeListener(({ colorScheme }: { colorScheme: string }) => recolour(colorScheme === 'dark' ? 'dark' : 'light'));
    return pref ? pref === 'dark' : Appearance.getColorScheme() === 'dark';
  } catch {
    return false;
  }
}

// Mutated in place by recolour(), so anything that reads it while rendering is current.
export let scheme: 'dark' | 'light' = isDark() ? 'dark' : 'light';
export const colors = { ...(scheme === 'dark' ? dark : light) };

const sheets: (() => void)[] = [];
/** A module-level StyleSheet that uses `colors`: rebuilt in place when the theme changes. */
export function themed<S extends object>(make: () => S): S {
  const s = make();
  sheets.push(() => Object.assign(s, make()));
  return s;
}

const subs = new Set<() => void>();
const subscribe = (cb: () => void) => { subs.add(cb); return () => { subs.delete(cb); }; };
export function recolour(next: 'dark' | 'light') {
  if (next === scheme) return;
  scheme = next;
  Object.assign(colors, next === 'dark' ? dark : light);
  sheets.forEach((f) => f());
  subs.forEach((f) => f());
}
/** Every screen calls this, so it re-renders in the new colours. */
export const useScheme = () => useSyncExternalStore(subscribe, () => scheme);

export const font = { sm: 14, md: 16, lg: 20, xl: 28, xxl: 44, count: 84 } as const;
// Leading tightens and tracking goes negative as type grows; small text gets a little air. Checked on Android for clipped ascenders.
export const leading = { sm: 1.35, md: 1.3, lg: 1.2, xl: 1.15, xxl: 1.1, count: 1.0 } as const;
export const tracking = { sm: 0.1, md: 0, lg: -0.2, xl: -0.4, xxl: -0.8, count: -2.5 } as const;
// Public Sans (civic, neutral, very legible) for UI; Overpass Mono for clock times and counts only. Loaded in _layout.tsx.
// One family per weight: Android ignores fontWeight on custom fonts. Medium is the lightest: thin text washes out in sunlight.
export const family = { regular: 'PublicSans_500Medium', semibold: 'PublicSans_600SemiBold', bold: 'PublicSans_700Bold', heavy: 'PublicSans_800ExtraBold', mono: 'OverpassMono_600SemiBold' } as const;
// Type scale (T's `type` prop): display = the hero time/count (ExtraBold); title = sheet and screen titles (Bold); body = reading text (Medium);
// label = controls, chips, field names (SemiBold, the lightest "emphasis"); caption = metadata (Medium, muted). Bold/heavy stay for the hero and primary actions.
export const type = {
  display: { size: 'xxl', weight: 'heavy' }, title: { size: 'lg', weight: 'bold' }, body: { size: 'md', weight: 'regular' },
  label: { size: 'sm', weight: 'semibold' }, caption: { size: 'sm', weight: 'regular' },
} as const;
export const space = (n: number) => n * 8;
// Soft everywhere (2026-12-12, user: "too sharp"), but shape = kind (2026-12-20, user: "everything is a pill"):
// one corner per control height: 12 for anything 44 dp or taller (buttons, inputs, steppers, segments), 10 for 40 dp
// chips and small buttons. Cards 20, sheets 28: controls sit 16 dp inside a sheet, so 12 = 28 - 16 (concentric).
// Only the search bar and round FABs/avatar stay pills. Plates (sign glyphs) keep a small radius like a real pressed-metal sign.
export const radius = { plate: 6, thumb: 8, chip: 10, control: 12, card: 20, sheet: 28, pill: 999 } as const;
export const rule = 2; // painted line width

/** Paint for a free tone (src/free.ts). Map plates are asphalt in both themes, so `ink` is the tone as text on asphalt;
 *  `fill` + `text` are the tone as a solid block (selected pin, sheet count bar). */
export function paint(tone: 'free' | 'soon' | 'full' | 'unknown' | 'no'): { fill: string; text: string; ink: string } {
  const fill = { free: PAINT.green, soon: PAINT.yellow, full: PAINT.white, unknown: PAINT.slate, no: PAINT.red }[tone];
  return { fill, text: PAINT.ink, ink: tone === 'no' ? RED_ON_ASPHALT : fill }; // red text on asphalt: 5.3:1
}
