// Palette from the design canvas colour pass (2026-11-28).
// Red is reserved for no stopping, clearway and can't-park.
export const colors = {
  bg: '#F2F1EC',
  map: '#ECEBE6',
  surface: '#FFFFFF',
  sunken: '#E4E3DD',
  line: '#E6E5E0',
  border: '#C9C8C2',
  text: '#16181A',
  textMuted: '#5C6166',
  onAccent: '#FFFFFF',

  accent: '#0B6E75', // primary buttons, selected pin, countdown bar
  accentTint: '#E1F0F0', // hero card, bar track
  accentInk: '#07474C', // big numbers on the tint
  accentInkMuted: '#2F5F63',

  pinLong: '#1B6E45', // >= 2 h
  pinShort: '#9A5B00', // < 1 h
  pinFull: '#DCDBD6', // full (text: textMuted)
  pinNo: '#B3261E', // can't park

  signPermit: '#1B6E45', // green P
  signNo: '#B3261E', // clearway / no stopping
  signDisabled: '#1E5AA8',

  userDot: '#1F5FBF',
} as const;

export const font = { sm: 13, md: 15, lg: 20, xl: 28 } as const;
export const weight = { regular: '400', bold: '600' } as const;
export const space = (n: number) => n * 8;
export const radius = { chip: 16, control: 12, button: 14, card: 16, sheet: 20 } as const;

/** Pin fill for minutes you could park now; null = can't park. */
export function pinColor(minutes: number | null, full: boolean): string {
  if (minutes === null) return colors.pinNo;
  if (full) return colors.pinFull;
  if (minutes >= 120) return colors.pinLong;
  if (minutes < 60) return colors.pinShort;
  return colors.surface;
}
