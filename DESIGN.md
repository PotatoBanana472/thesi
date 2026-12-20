---
name: Thesi
description: Street parking answered at a glance, painted like a road: asphalt, line paint, square plates on soft chrome, road-sign type.
colors:
  bg: "#24272B"
  surface: "#3A3D40"
  sunken: "#1E2022"
  line: "#4A5058"
  border: "#8A9097"
  text: "#F4F3EE"
  text-muted: "#BDBEB8"
  ink: "#1B1C1E"
  paint-white: "#F4F3EE"
  action: "#F4F3EE"
  on-action: "#1B1C1E"
  light-action: "#1B1C1E"
  light-on-action: "#FBFAF6"
  paint-yellow: "#F2C200"
  paint-green: "#2FA35F"
  paint-red: "#C8372D"
  accent-tint: "#2C4536"
  accent-ink: "#5FC98B"
  no-tint: "#4A2A27"
  no-ink: "#F29A90"
  sign-no: "#F2766B"
  sign-disabled: "#6E9FE0"
  float: "#1B1C1E"
  float-edge: "#F4F3EE"
  light-bg: "#D9D7D0"
  light-surface: "#ECEBE5"
  light-sunken: "#C9C7BF"
  light-line: "#A9A79F"
  light-border: "#6E7378"
  light-text-muted: "#4D5156"
  light-accent-ink: "#17663A"
  light-highlight-ink: "#7A5F00"
typography:
  count:
    fontFamily: "Overpass_900Black"
    fontSize: "84px"
    lineHeight: 1.0
    letterSpacing: "-2.5px"
  display:
    fontFamily: "Overpass_900Black"
    fontSize: "44px"
    lineHeight: 1.1
    letterSpacing: "-0.8px"
  headline:
    fontFamily: "Overpass_800ExtraBold"
    fontSize: "28px"
    lineHeight: 1.15
    letterSpacing: "-0.4px"
  title:
    fontFamily: "Overpass_800ExtraBold"
    fontSize: "20px"
    lineHeight: 1.2
    letterSpacing: "-0.2px"
  body:
    fontFamily: "Overpass_600SemiBold"
    fontSize: "16px"
    lineHeight: 1.3
    letterSpacing: "0px"
  label:
    fontFamily: "Overpass_600SemiBold"
    fontSize: "13px"
    lineHeight: 1.35
    letterSpacing: "0.1px"
  mono:
    fontFamily: "OverpassMono_600SemiBold"
    fontSize: "13px"
    lineHeight: 1.35
    letterSpacing: "0.1px"
rounded:
  plate: "0px"
  chip: "4px"
  control: "8px"
  card: "12px"
  sheet: "16px"
  pin: "7px"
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
    height: "56px"
    padding: "0 16px"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    height: "56px"
    padding: "0 16px"
  chip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.label}"
    rounded: "{rounded.chip}"
    height: "48px"
    padding: "0 16px"
  chip-selected:
    backgroundColor: "{colors.action}"
    textColor: "{colors.on-action}"
    rounded: "{rounded.chip}"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
    padding: "16px"
  search-slab:
    backgroundColor: "{colors.float}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    height: "40px"
---

# Design System: Thesi

## Overview

**Creative North Star: "The Map Is the Street"**

Thesi answers one question, can I park here and until when, by looking like the road itself: asphalt ground, kerb-grey edges, and four colours of road-marking paint. Dark is asphalt; light is concrete in daylight with the same paint. Plates (verdict, sign) stay square like road paint; chrome is softened (chips 4, buttons and map controls 8, cards 12, the spot sheet 16, map pins 7). Rules are 2 dp painted lines, and there are no shadows or gradients. The type is Overpass (Highway Gothic lineage), set no lighter than 600, because this is signage, not body copy.

Built for the street: one-handed, in sunlight, mid-glance. 56 dp primary buttons, 48 dp chips and inputs, an 84 px count, and layouts that must survive 1.3x font scale. The colour scheme is read once at launch.

**Key Characteristics:**
- Paint is meaning: green = free, yellow = "freeing soon" and nothing else; the primary action is ink (white on asphalt, ink on concrete), white = full, red = can't park and nothing else.
- Every number the map shows is approximate: "~3 free" per street stretch, never individual bays, always credited to logged stays.
- Flat. Hierarchy comes from size, weight, and painted 2 dp rules, never shadow.
- Android first; same look on iOS.

## Colors

Single source: `PAINT` and the `dark`/`light` objects in `src/theme.ts`. Values above are dark (asphalt); light counterparts are listed with a `light-` prefix where they differ.

### Paint (both schemes)
- **Line White** `#F4F3EE`: text on asphalt, full-street pins, the search slab's edge.
- **Line Yellow** `#F2C200`: freeing-soon pins and counts, and the parked marker. Status only, never a button; as text it is only used on asphalt (7.4:1). On concrete the text variant is dark ochre `#7A5F00`.
- **Bike-Lane Green** `#2FA35F`: free pins, the count bar fill, switches. Green as text uses `accent-ink` (`#5FC98B` dark, `#17663A` light).
- **Stop Red** `#C8372D`: can't-park only (pins, no_parking / no_stopping / clearway signs, overdue). Text variants `no-ink`, `sign-no`.
- **Ink** `#1B1C1E`: text on any paint fill; the search slab fill in dark; text in light.

### Ground
- Asphalt `#24272B`, cooled toward bluestone (bg, map; the Parked! hero stays `#26282A` in both schemes), concrete sheet `surface #3A3D40`, block fill `sunken #1E2022`, bluestone kerb `line #4A5058`, control edge `border #8A9097` (3.3:1 on surface).
- Light: concrete `#D9D7D0`, surface `#ECEBE5`, sunken `#C9C7BF`, line `#A9A79F`, border `#6E7378`.

### Named Rules
**Ink Is the Action.** The one thing to press next is `action` (`#F4F3EE` on asphalt, `#1B1C1E` on concrete, text `on-action`), not paint, so no status colour doubles as a tap target. Yellow means "freeing soon" only. Not decoration.
**The Red Means No.** Red appears only where parking is prohibited.
**The Paint Pair Rule.** Each paint is paired with its own text colour (`paint()` in `theme.ts`): ink on green, yellow, white; white on red. Never put white text on yellow or green.

## Typography

**Family (code is authoritative):** Public Sans, one family file per weight (Android ignores `fontWeight` on custom fonts): Medium 500 (regular), SemiBold 600, Bold 700, ExtraBold 800 (heavy). Medium is the lightest: thin text washes out in sunlight. **Overpass Mono 600** is for times and counts only. Public Sans stays: civic and neutral like road signage, very legible, and it gives four usable weights. (The Overpass tokens in the front matter predate the 2026-12-12 change and are stale.)

Type scale (`type` in `src/theme.ts`, applied by `T type=...`): **display** 44 ExtraBold (hero time; the 84 count is the same role) / **title** 20 Bold / **body** 16 Medium / **label** 13 SemiBold (controls, chips, field names; `bold` on `T` resolves to this at 13 and 16, Bold from 20 up) / **caption** 13 Medium, muted. Bold and heavy are reserved for the hero and primary actions. Leading tightens and tracking goes negative as size grows. Digits are tabular.

### Named Rules
**The Count Is the Page.** On the spot sheet the free count is 84 px Black in tone ink, with "free" in 20 px beside it. Nothing else on the sheet competes.
**No Lighter Than Medium.** Thin text washes out in sunlight; body is Medium, emphasis is SemiBold, not Bold.
**Mono for Clock and Count Only.** Do not use mono for prose or labels.

## Elevation

None. No shadows, no blur, no gradients. Layers separate by fill step (asphalt, concrete sheet, sunken block) and by a 2 dp painted rule (`rule = 2`). The only black fill is the photo viewer backdrop (`shadow` token).

## Components

- **Shape = kind** (`radius` in `src/theme.ts`): **Primary** `Button`: 56 dp, radius 10, solid `action` fill, heavy label. **Secondary** `Button kind="secondary"`: same shape, 1 dp `border` outline, label weight. **Quiet** `Button kind="quiet"` or a text link (Report, Delete): text only, 44 dp target. **Filter/choice tile** `Chip`: 40 dp, radius 10, 1 dp outline; on = filled plus a check icon, so state never rests on fill alone. **Segmented** `Segmented`: connected bar, radius 12 around 9 segments, selected = filled. Only the search bar, FABs, avatar and map status pills are pills. Pressed state via shared `pressedStyle`; disabled is 0.4 opacity.
- **Chip** details: **Selected = `action` fill and edge with `on-action` text, plus a check.** Chips used as form choices next to a primary button (Report reasons, the permit toggle) use `outline`: selected = `text`-coloured edge and a check, so the primary button is the only filled control. A `floating` chip sits on the map: 40 dp ink fill with a white painted edge, 44 dp hit target via `hitSlop`.
- **Card / list row**: surface fill, 2 dp `line` border or bottom rule, 12 dp corners on cards.
- **Search slab and map chrome**: `float` (ink in dark, white in light) fill with a `float-edge` painted outline.
- **Sign glyph** (`SignGlyph`): 40x48 plate, 2 dp edge, "P" or the stay length; prohibitions are a ring with a 45-degree slash. The glyph mirrors a physical sign, so its text does not scale.
- **Map pin plate** (`Map.tsx`, SVG, Android): asphalt plate with 7 dp corners, a 2 dp edge and a 5 px painted kerb stripe in the tone colour; stencil is the label upper-cased, 13 px bold. Selected pin inverts to a solid tone fill with its paired text. A bare label-less pin is a tone block (3 dp corners) with an ink edge.
- **Kerb line** (`Map.tsx`, both platforms): at street zoom (16+) an official spot is its painted kerb, a dashed 4 dp line (10 m dash, 6 m gap, like bay marks) in the tone colour over a 1 dp ink casing each side (so white reads on concrete); 6 dp when selected. Only the selected spot also shows its plate with the count. Zoomed out, every spot is a tone block.
- **FreeCount** (`SpotSheet.tsx`): the 84 px count + word, an "A stay ends around HH:MM" line, a 10 dp count bar (green = free share, `line` = taken, 2 dp gap), and a mono key ("NOW ~3 FREE OF ~8" / "FROM LOGGED STAYS").
- **StayPicker**: "How long are you staying?" with wrapping chips; one tap logs the stay.
- **Verdict plate**: square block tinted `accent-tint` or `no-tint` with a matching edge, beside the sign glyph.
- **Parked! hero**: asphalt field in both schemes, white text, yellow painted ring (the ring is one of the two permitted round things, with the user dot).

## Do's and Don'ts

**Do**
- Use the radius tokens in `src/theme.ts`: plate 6, thumb 8, button and chip 10, control 16, card 20, sheet 28; `pill` only for the search bar, FABs, user dot, stay ring and map status pills (the Parked pill).
- On the spot sheet, the tone (free green, soon yellow, no red) paints a 4 dp stripe on the sheet's top edge and tints the count block.
- Show counts as "~N" and say they come from logged stays.
- Check text contrast on the actual fill, light and dark.

**Don't**
- Show individual bays or per-bay pins.
- Use yellow for anything but the freeing-soon state, or use paint for a button.
- Add shadows, gradients, rounded verdict/sign plates, or sub-600 weights.
- Use mono outside times and counts.

## Known Gaps (not built)

- Kerb lines are straight (fitted to bay points, one per kerb): curved streets get a chord, and a kerb whose bays wander more than 4 m off its line (a corner) keeps its plate instead of a diagonal. Posted spots and car parks still use plates.
- Overpass lettering on map pins: Glide's SVG renderer cannot load app fonts, so pin stencils use the system sans bold. Real Overpass needs glyph paths in the SVG.
- Light (concrete) scheme was less reviewed than dark.
