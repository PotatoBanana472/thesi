---
name: ParkTill
description: Street parking answered at a glance, painted like a road: night navy or daylight concrete, muted line paint, soft chrome, civic road-sign type.
colors:
  bg: "#101A2E"
  map: "#101A2E"
  surface: "#1A2844"
  sunken: "#0A1222"
  line: "#2E4166"
  border: "#7189B5"
  text: "#F4F3EE"
  text-muted: "#AFBBD4"
  ink: "#1B1C1E"
  paint-white: "#F4F3EE"
  paint-yellow: "#E3BC4E"
  paint-green: "#5FA97E"
  paint-red: "#D06A5F"
  paint-slate: "#7189B5"
  action: "#F4F3EE"
  on-action: "#1B1C1E"
  accent-tint: "#173F38"
  accent-ink: "#5FC98B"
  no-tint: "#442335"
  no-ink: "#F29A90"
  red-on-asphalt: "#F2766B"
  sign-no: "#F78F85"
  sign-disabled: "#85B2EC"
  float: "#0A1222"
  float-edge: "#F4F3EE"
  casing: "#0A1222"
  light-bg: "#F3F1EB"
  light-map: "#E7E5DD"
  light-surface: "#FBFAF6"
  light-sunken: "#E8E5DD"
  light-line: "#D6D3CA"
  light-border: "#7A7F84"
  light-text: "#1B1C1E"
  light-text-muted: "#4D5156"
  light-action: "#1B1C1E"
  light-on-action: "#FBFAF6"
  light-accent-ink: "#17663A"
  light-highlight-ink: "#7A5F00"
  light-float: "#FBFAF6"
  light-float-edge: "#A8A59B"
  light-casing: "#78766E"
typography:
  count:
    fontFamily: "PublicSans_800ExtraBold"
    fontSize: "84px"
    lineHeight: 1.0
    letterSpacing: "-2.5px"
  display:
    fontFamily: "PublicSans_800ExtraBold"
    fontSize: "44px"
    lineHeight: 1.1
    letterSpacing: "-0.8px"
  headline:
    fontFamily: "PublicSans_700Bold"
    fontSize: "28px"
    lineHeight: 1.15
    letterSpacing: "-0.4px"
  title:
    fontFamily: "PublicSans_700Bold"
    fontSize: "20px"
    lineHeight: 1.2
    letterSpacing: "-0.2px"
  body:
    fontFamily: "PublicSans_500Medium"
    fontSize: "16px"
    lineHeight: 1.3
    letterSpacing: "0px"
  label:
    fontFamily: "PublicSans_600SemiBold"
    fontSize: "14px"
    lineHeight: 1.35
    letterSpacing: "0.1px"
  caption:
    fontFamily: "PublicSans_500Medium"
    fontSize: "14px"
    lineHeight: 1.35
    letterSpacing: "0.1px"
  mono:
    fontFamily: "OverpassMono_600SemiBold"
    fontSize: "14px"
    lineHeight: 1.35
    letterSpacing: "0.1px"
rounded:
  plate: "6px"
  thumb: "8px"
  chip: "10px"
  control: "12px"
  card: "20px"
  sheet: "28px"
  pill: "999px"
spacing:
  unit: "8px"
  sm: "8px"
  md: "16px"
  lg: "24px"
components:
  button-primary:
    backgroundColor: "{colors.action}"
    textColor: "{colors.on-action}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: "52px"
    padding: "0 16px"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    height: "52px"
    padding: "0 16px"
  chip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.label}"
    rounded: "{rounded.chip}"
    height: "40px"
    padding: "0 12px"
  chip-selected:
    backgroundColor: "{colors.action}"
    textColor: "{colors.on-action}"
    rounded: "{rounded.chip}"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
    padding: "12px"
  search-slab:
    backgroundColor: "{colors.float}"
    textColor: "{colors.text}"
    rounded: "{rounded.pill}"
    height: "56px"
---

# Design System: ParkTill

## Overview

**Creative North Star: "The Map Is the Street"**

> `src/theme.ts` (and `src/ui`) is the source of truth; if this file disagrees with the code, the code wins.

ParkTill answers one question, can I park here and until when, by looking like the road itself: plain ground, kerb-grey edges, four colours of road-marking paint, and a slate for "you may park, room not known". Dark is the street at night, in navy; light is concrete in daylight with the same paint. Soft everywhere, but shape = kind: sign plates 6, chips and small buttons 10, anything 44 dp or taller (buttons, inputs, rows, the segmented bar) 12, cards 20, the spot sheet 28; only the search bar, FABs, avatar and map pins/status pills are pills. Rules are 2 dp painted lines, and there are no shadows or gradients. The type is Public Sans (civic, neutral), set no lighter than Medium 500, because thin text washes out in sunlight.

Built for the street: one-handed, in sunlight, mid-glance. 52 dp primary buttons, 40 dp chips (44 dp hit target) and 48 dp inputs, an 84 px count, and layouts that must survive 1.3x font scale. The colour scheme is read once at launch.

**Key Characteristics:**
- Paint is meaning: green = free, yellow = "freeing soon" and nothing else; the primary action is ink (white on navy, ink on concrete), white = full, slate = may park but no recent count, red = can't park and nothing else.
- Every number the map shows is approximate, per street stretch, never individual bays. "Free" needs a fresh council sensor or driver report; logged stays only show a street filling up. Without one the spot shows its size ("~12 spaces"), never a free count.
- Flat. Hierarchy comes from size, weight, and painted 2 dp rules, never shadow.
- Android first; same look on iOS.

## Colors

Single source: `PAINT` and the `dark`/`light` objects in `src/theme.ts`. Values above are dark (navy); light counterparts are listed with a `light-` prefix where they differ.

### Paint (both schemes)
- **Muted paint** (softer than raw road paint, so the map stays calm).
- **Line White** `#F4F3EE`: text on navy, full-street pins, the search slab's edge.
- **Line Yellow** `#E3BC4E`: freeing-soon pins and counts, and the parked marker. Status only, never a button; as text it is only used on navy (8.1:1 on surface). On concrete the text variant is dark ochre `#7A5F00`.
- **Bike-Lane Green** `#5FA97E`: free pins, the count bar fill, switches. Green as text uses `accent-ink` (`#5FC98B` dark, `#17663A` light).
- **Stop Red** `#D06A5F`: can't-park only (pins, no_parking / no_stopping / clearway signs, overdue). Text variants `red-on-asphalt` `#F2766B` (6.3:1 on bg), `no-ink`, `sign-no`.
- **Slate** `#7189B5` (`paint-slate`): you may park, no recent count. Pins ("P"), dots, kerb lines, the sheet stripe, the legend. Ink on it 4.8:1; 3.2:1 from Line White (full), 3.2:1 on ordinary dark roads (2.4 on major roads, casing separates) and 4.5:1 on the dark base. It is close to green in lightness, so hue and the label tell them apart.
- **Ink** `#1B1C1E`: text on any paint fill; the search slab fill in dark; text in light.

### Ground
- Night navy `#101A2E` (bg, map), `surface #1A2844`, block fill `sunken #0A1222`, kerb `line #2E4166`, control edge `border #7189B5` (4.2:1 on surface). The Parked! hero is `#21335A` in dark and `#26282A` in light.
- Light: concrete `bg #F3F1EB`, map `#E7E5DD`, surface `#FBFAF6`, sunken `#E8E5DD`, line `#D6D3CA`, border `#7A7F84`.
- **Map paint contrast (WCAG 1.4.11, 3:1 for graphics).** Raw on the light map: green 2.2, yellow 1.4, white 1.1, red 2.8; no tone passes on its own. So kerb paint carries a casing each side: warm grey `#78766E` in light (3.6:1 on the map, 4.3:1 on roads; not a black outline), ink on dark. On the dark map green, yellow, white and red are >= 4.6 on the base (>= 3.0 on the lightest road) and slate is 4.5 on the base, 3.2 on ordinary roads and 2.4 on major roads (#364C74), where its dark casing (5.3) carries it: no slate clears 3:1 against both that road and Line White. Ink text on paint fills: green 6.1, yellow 9.4, white 15.3, red 4.8.

### Named Rules
**Ink Is the Action.** The one thing to press next is `action` (`#F4F3EE` on navy, `#1B1C1E` on concrete, text `on-action`), not paint, so no status colour doubles as a tap target. Yellow means "freeing soon" only. Not decoration.
**The Red Means No.** Red appears only where parking is prohibited.
**The Paint Pair Rule.** Each paint is paired with its own text colour (`paint()` in `theme.ts`): ink on every fill (green 6.1, yellow 9.4, white 15.3, red 4.8, slate 4.8). Never put white text on a paint fill; on the muted red it is 3.8:1.

## Typography

**Family:** Public Sans, one family file per weight (Android ignores `fontWeight` on custom fonts): Medium 500 (regular), SemiBold 600, Bold 700, ExtraBold 800 (heavy). Medium is the lightest: thin text washes out in sunlight. **Overpass Mono 600** is for times and counts only. Public Sans stays: civic and neutral like road signage, very legible, and it gives four usable weights.

Type scale (`type` in `src/theme.ts`, applied by `T type=...`): **display** 44 ExtraBold (hero time; the 84 count is the same role) / **title** 20 Bold / **body** 16 Medium / **label** 14 SemiBold (controls, chips, field names; `bold` on `T` resolves to this at 14 and 16, Bold from 20 up) / **caption** 14 Medium, muted. Bold and heavy are reserved for the hero and primary actions. Leading tightens and tracking goes negative as size grows. Digits are tabular.

### Named Rules
**The Count Is the Page.** On the spot sheet the free count is 84 px ExtraBold in tone ink, with "free" in 20 px beside it. Nothing else on the sheet competes.
**No Lighter Than Medium.** Thin text washes out in sunlight; body is Medium, emphasis is SemiBold, not Bold.
**Mono for Clock and Count Only.** Do not use mono for prose or labels.

## Elevation

None. No shadows, no blur, no gradients. Layers separate by fill step (ground, sheet, sunken block) and by a 2 dp painted rule (`rule = 2`). The only black fill is the photo viewer backdrop (`shadow` token).

## Components

- **Shape = kind** (`radius` in `src/theme.ts`): **Primary** `Button`: 52 dp, radius 12, solid `action` fill, heavy label. **Secondary** `Button kind="secondary"`: same shape and 16 label size, 1 dp `border` outline, SemiBold. **Quiet** `Button kind="quiet"` or a text link (Report, Delete): text only, 16 SemiBold, 44 dp target. `small` buttons (40 dp) keep the 14 label size for secondary, quiet and destructive; Menu's Sign out is small quiet. **Filter/choice tile** `Chip`: 40 dp, radius 10, 1 dp outline; on = filled plus a check icon, so state never rests on fill alone. **Segmented** `Segmented`: connected bar, radius 12 around radius-9 segments, selected = filled. Only the search bar, FABs, avatar, map pins and status pills are pills. Pressed state via shared `pressedStyle`; disabled is 0.4 opacity.
- **Space round buttons**: 16 dp above, left, right and below (plus the safe area), 8 dp between neighbours. 12 dp corners sit concentric with the 28 dp sheet.
- **Chip** details: 40 dp tall. **Selected = `action` fill and edge with `on-action` text, plus a check.** Chips used as form choices next to a primary button (Report reasons, the permit toggle) use `outline`: selected = `text`-coloured edge and a check, so the primary button is the only filled control. A `floating` chip sits on the map: 40 dp `float` fill with a `float-edge` outline, 44 dp hit target via `hitSlop`.
- **Card / list row**: surface fill, 2 dp `line` border or bottom rule, radius 20 on cards.
- **Search slab and map chrome**: `float` (deepest navy in dark, `#FBFAF6` in light) fill with a `float-edge` painted outline (white in dark, soft kerb grey `#A8A59B` in light), 56 dp pill search bar.
- **Sign glyph** (`SignGlyph`): 40x48 plate, 2 dp edge, "P" or the stay length; prohibitions are a ring with a 45-degree slash. The glyph mirrors a physical sign, so its text does not scale.
- **Map pin plate** (`Map.tsx`, SVG, Android): pill plate (radius = half height) with a 2 dp tone edge and a 5 px painted kerb stripe in the tone colour; stencil is the label upper-cased, 13 px bold. Selected pin inverts to a solid tone fill with its paired text. A bare label-less pin is a round tone dot with a casing edge (2 dp dark, 1.5 dp light).
- **Kerb line** (`Map.tsx`, both platforms): at street zoom (16+) an official spot is its painted kerb, a dashed 4 dp line (10 m dash, 6 m gap, like bay marks) in the tone colour over a 1 dp `casing` each side (ink in dark, warm grey `#78766E` in light, so every tone clears 3:1 on concrete); 6 dp when selected. Only the selected spot also shows its plate with the count. Zoomed out, every spot is a tone block.
- **FreeCount** (`SpotSheet.tsx`): the 84 px count + word, an "A stay ends around HH:MM" line, a 10 dp count bar (green = free share, `line` = taken, 2 dp gap), and a mono key ("NOW ~3 FREE OF ~8" / "FROM LOGGED STAYS").
- **StayPicker**: "How long are you staying?" with wrapping chips; one tap logs the stay.
- **Verdict plate**: square block tinted `accent-tint` or `no-tint` with a matching edge, beside the sign glyph.
- **Parked! hero**: dark field in both schemes, white text, yellow painted ring (the ring is one of the two permitted round things, with the user dot).

## Do's and Don'ts

**Do**
- Use the radius tokens in `src/theme.ts`: plate 6, thumb 8, chip and small button 10, control 12 (44 dp and taller), card 20, sheet 28; `pill` only for the search bar, FABs, avatar, user dot, stay ring, map pins and status pills (the Parked pill).
- On the spot sheet, the tone (free green, soon yellow, no red) paints a 4 dp stripe on the sheet's top edge and tints the count block.
- Show counts as "~N" and say what they come from (council sensors or drivers). Never call a spot free from logged stays.
- Check text contrast on the actual fill, light and dark.

**Don't**
- Show individual bays or per-bay pins.
- Use yellow for anything but the freeing-soon state, or use paint for a button.
- Add shadows, gradients, rounded verdict/sign plates, or sub-Medium weights.
- Use mono outside times and counts.

## Known Gaps (not built)

- Kerb lines are straight (fitted to bay points, one per kerb): curved streets get a chord, and a kerb whose bays wander more than 4 m off its line (a corner) keeps its plate instead of a diagonal. Posted spots and car parks still use plates.
- Public Sans lettering on map pins: Glide's SVG renderer cannot load app fonts, so pin stencils use the system sans bold. Real Public Sans needs glyph paths in the SVG.
- Light (concrete) scheme was less reviewed than dark; the map casing fix above is the first pass.
