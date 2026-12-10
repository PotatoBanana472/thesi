// Palette from the design canvas colour pass (2026-11-28), plus a dark scheme.
// Red is reserved for no stopping, clearway, can't-park, and overdue on the Parked! screen.
const light = {
  bg: '#F2F1EC',
  map: '#ECEBE6',
  surface: '#FFFFFF',
  sunken: '#E4E3DD',
  line: '#E6E5E0',
  border: '#C9C8C2',
  text: '#16181A',
  textMuted: '#5C6166',
  onAccent: '#FFFFFF',
  shadow: '#000000', // shadows and the photo viewer backdrop

  // Premium pass (2026-12-11): Thesi green replaces teal as the accent, so green + sunflower carry the brand.
  accent: '#1B6E45', // switches, spinners, active rule row, Parked! ring field
  accentTint: '#DCEEE2',
  accentInk: '#14532F',
  accentInkMuted: '#3B6B4E',
  // Parked! hero: a solid green field, sunflower ring, white type.
  hero: '#1B6E45',
  onHero: '#FFFFFF',
  onHeroMuted: '#CFE8D9', // 5.0:1 on hero
  heroTrack: '#12512F', // sunflower ring on it: 6.0:1

  // Direction B "warm" (2026-11-30): sunflower for primary buttons, selected map chips, the check-in card. Never a pin colour.
  highlight: '#FFCB47',
  onHighlight: '#3A2A00',

  pinLong: '#1B6E45', // >= 2 h
  pinShort: '#9A5B00', // < 1 h
  pinFull: '#DCDBD6', // full (text: textMuted)
  pinNo: '#B3261E', // can't park
  pinLongTint: '#DCEEE2', // map pills: pale fill + dark ink
  pinLongInk: '#14532F',
  pinNoTint: '#F6DFDC',
  pinNoInk: '#8C1D17',

  signPermit: '#1B6E45', // green P
  signNo: '#B3261E', // clearway / no stopping
  signDisabled: '#1E5AA8',

  userDot: '#1F5FBF',

  // Map chrome (search bar, map chips, locate button). Dark lifts it off the dark tiles with a lighter fill + edge.
  float: '#FFFFFF',
  floatEdge: '#DCDBD5', // hairline so white chrome doesn't melt into the pale map
  // "Parked" pill on the map: sunflower, so it can't read as a pin.
  parked: '#FFCB47',
  onParked: '#3A2A00',
};

const dark: typeof light = {
  bg: '#121416',
  map: '#1A1D20',
  surface: '#1E2124',
  sunken: '#2A2E32',
  line: '#2C3034',
  border: '#474C51',
  text: '#ECEDEE',
  textMuted: '#A3A9AE',
  onAccent: '#FFFFFF',
  shadow: '#000000',

  accent: '#237A4E',
  accentTint: '#1D3527',
  accentInk: '#8FD9AE',
  accentInkMuted: '#7DBF98',
  hero: '#1D5E3E',
  onHero: '#FFFFFF',
  onHeroMuted: '#C2E0CE',
  heroTrack: '#123F28',

  highlight: '#FFCB47',
  onHighlight: '#3A2A00',

  pinLong: '#237A4E',
  pinShort: '#A86400',
  pinFull: '#3A3E42',
  pinNo: '#C2362C',
  pinLongTint: '#1D3527',
  pinLongInk: '#8FD9AE',
  pinNoTint: '#3A1F1C',
  pinNoInk: '#F49A90',

  signPermit: '#4CB582',
  signNo: '#F2766B',
  signDisabled: '#2F6FC4',

  userDot: '#5B93E8',

  float: '#2A2E32',
  floatEdge: '#474C51',
  parked: '#FFCB47',
  onParked: '#3A2A00',
};

// Read once at launch; theme.ts also runs under `node --test`, where react-native isn't loadable.
// ponytail: switching the system theme needs an app restart; move colors into a hook if that matters.
function isDark(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native').Appearance.getColorScheme() === 'dark';
  } catch {
    return false;
  }
}

export const colors = isDark() ? dark : light;
export const scheme = colors === dark ? 'dark' : 'light';

export const font = { sm: 13, md: 16, lg: 20, xl: 28, xxl: 44 } as const;
// Leading tightens and tracking goes negative as type grows; small text gets a little air. Checked on Android for clipped ascenders.
export const leading = { sm: 1.35, md: 1.3, lg: 1.2, xl: 1.15, xxl: 1.1 } as const;
export const tracking = { sm: 0.1, md: 0, lg: -0.2, xl: -0.4, xxl: -0.8 } as const;
// Overpass (Highway Gothic lineage: reads like road signage), loaded in _layout.tsx. One family per weight: Android ignores fontWeight on custom fonts.
export const family = { regular: 'Overpass_400Regular', bold: 'Overpass_700Bold', heavy: 'Overpass_900Black' } as const;
export const space = (n: number) => n * 8;
export const radius = { plate: 4, thumb: 6, chip: 8, control: 8, button: 8, card: 10, sheet: 16, pill: 999 } as const;

/** Pin fill + text for minutes you could park now; null = can't park.
 *  Solid for 2 h+ and ending soon so the map isn't a wash of one pale tint; 1–2 h stays white (selected is solid accent, set by the caller). */
export function pinColor(minutes: number | null, full: boolean): { fill: string; text: string } {
  if (minutes === null) return { fill: colors.pinNoTint, text: colors.pinNoInk };
  if (full) return { fill: colors.pinFull, text: colors.textMuted };
  if (minutes >= 120) return { fill: colors.pinLong, text: colors.onAccent };
  if (minutes < 60) return { fill: colors.pinShort, text: colors.onAccent };
  return { fill: colors.surface, text: colors.text };
}
