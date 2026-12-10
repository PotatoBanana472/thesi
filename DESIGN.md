---
name: Thesi
description: Street parking answered at a glance, in Thesi green and sunflower, set in road-sign type.
colors:
  bg: "#F2F1EC"
  map: "#ECEBE6"
  surface: "#FFFFFF"
  sunken: "#E4E3DD"
  line: "#E6E5E0"
  border: "#C9C8C2"
  text: "#16181A"
  text-muted: "#5C6166"
  accent: "#1B6E45"
  accent-tint: "#DCEEE2"
  accent-ink: "#14532F"
  hero: "#1B6E45"
  hero-track: "#12512F"
  on-hero: "#FFFFFF"
  on-hero-muted: "#CFE8D9"
  highlight: "#FFCB47"
  on-highlight: "#3A2A00"
  pin-short: "#9A5B00"
  no: "#B3261E"
  no-tint: "#F6DFDC"
  no-ink: "#8C1D17"
  disabled-blue: "#1E5AA8"
  user-dot: "#1F5FBF"
typography:
  display:
    fontFamily: "Overpass_900Black"
    fontSize: "44px"
    lineHeight: 1.1
    letterSpacing: "-0.8px"
  headline:
    fontFamily: "Overpass_700Bold"
    fontSize: "28px"
    lineHeight: 1.15
    letterSpacing: "-0.4px"
  title:
    fontFamily: "Overpass_700Bold"
    fontSize: "20px"
    lineHeight: 1.2
    letterSpacing: "-0.2px"
  body:
    fontFamily: "Overpass_400Regular"
    fontSize: "16px"
    lineHeight: 1.3
    letterSpacing: "0px"
  label:
    fontFamily: "Overpass_700Bold"
    fontSize: "13px"
    lineHeight: 1.35
    letterSpacing: "0.1px"
rounded:
  plate: "4px"
  thumb: "6px"
  control: "8px"
  card: "10px"
  sheet: "16px"
  pill: "999px"
spacing:
  unit: "8px"
  sm: "8px"
  md: "16px"
  lg: "24px"
components:
  button-primary:
    backgroundColor: "{colors.highlight}"
    textColor: "{colors.on-highlight}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: "48px"
    padding: "0 16px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: "48px"
    padding: "0 16px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
    padding: "16px"
  parked-hero:
    backgroundColor: "{colors.hero}"
    textColor: "{colors.on-hero}"
    rounded: "{rounded.sheet}"
    padding: "20px 16px"
  parked-hero-overdue:
    backgroundColor: "{colors.no}"
    textColor: "{colors.on-hero}"
    rounded: "{rounded.sheet}"
  rule-row-active:
    backgroundColor: "{colors.accent-tint}"
    rounded: "{rounded.control}"
    height: "56px"
---

# Design System: Thesi

## Overview

**Creative North Star: "The Road Sign in Your Pocket"**

Thesi answers one question, can I park here and until when, in the manner of a road sign: a flat colour field, heavy numerals, nothing decorative. Surfaces are warm off-white paper, the brand is Thesi green carried by one sunflower accent, and the type is Overpass, which descends from Highway Gothic. The answer always outranks the chrome.

It is built for the street: one-handed, in sunlight, mid-glance. That sets 48 dp buttons, 44 dp tap targets, large display digits, and layouts that must survive 1.3x system font scale. Light and dark schemes share one structure; the scheme is read once at launch.

**Key Characteristics:**
- Green is the brand and the "yes". Sunflower is the action and the highlight. Red means no, and nothing else.
- One text component, five sizes, three weights, tabular digits.
- Flat paper surfaces; depth is one soft ambient shadow, used sparingly.
- Platform: Android (Material) conventions, same look on iOS.

## Colors

Warm paper neutrals, one deep green, one sunflower, and a reserved red. Values below are light scheme; dark has a counterpart for every token in `src/theme.ts`.

### Primary
- **Thesi Green** (#1B6E45): switches, spinners, the Parked! hero field, can-park pins, permit signs. Dark scheme lifts it to #237A4E (hero #1D5E3E).
- **Green Tint** (#DCEEE2) with **Green Ink** (#14532F): active rule row, selected chip, pale can-park map pills.

### Secondary
- **Sunflower** (#FFCB47) with **Sunflower Ink** (#3A2A00): the primary button, selected floating map chip, the "Parked" map pill, the check-in celebration card, the hero's time-left ring. Never a pin colour.

### Tertiary
- **Stop Red** (#B3261E; tint #F6DFDC, ink #8C1D17): no stopping, clearway, can't-park, and overdue on the Parked! hero. Nothing else.
- **Amber** (#9A5B00): pins with under an hour left.
- **Disabled Blue** (#1E5AA8): disabled-bay sign plate. **User Blue** (#1F5FBF): the location dot.

### Neutral
- **Paper** (#F2F1EC) screen, **Map** (#ECEBE6), **Surface** (#FFFFFF) cards and bars, **Sunken** (#E4E3DD) pressed rows and image wells.
- **Hairline** (#E6E5E0) bar dividers, **Border** (#C9C8C2) controls and list rows.
- **Ink** (#16181A) text, **Muted Ink** (#5C6166) secondary text.
- On the green hero: white text, **Hero Mist** (#CFE8D9, 5.0:1) for secondary lines, **Hero Track** (#12512F) for the ring track (sunflower on it 6.0:1).

### Named Rules
**The Red Is No Rule.** Red appears only for can't-park states and for overdue on the Parked! screen. Errors, destructive actions and warnings use neutral ink, never red.

**The Sunflower Is Never a Pin Rule.** Map pins use green, amber, grey-full or red; sunflower marks actions and the user's own state (Parked pill, selected chip).

**The Paired Ink Rule.** A tinted fill always takes its dark ink (green tint with green ink, red tint with red ink) so contrast holds outdoors.

## Typography

**Display, Body and Label Font:** Overpass (Highway Gothic lineage), loaded in `_layout.tsx` as three files: Regular, Bold, Black. Android ignores fontWeight on custom fonts, so weight is chosen by family, never by `fontWeight`.

**Character:** Signage voice: sturdy, open, and legible at distance. Heavy is spent on countdown digits only.

### Hierarchy
- **Display** (Black 900, 44/48.4, -0.8): the Parked! "good until" time or "Move now". Fits to one line down to 70%, scale capped at 1.3x.
- **Headline** (Bold, 28/32, -0.4): the ring clock (Black), big numerals.
- **Title** (Bold, 20/24, -0.2): hero verdict line, screen titles, spot name when large.
- **Body** (Regular 16/21, 0): rows, buttons (Bold), card titles (Bold).
- **Label** (Bold or Regular, 13/17.5, +0.1): muted captions, fine print, hero status line.

### Named Rules
**The One Text Component Rule.** All text goes through `T` with a size key from `font` (sm, md, lg, xl, xxl). No ad-hoc font sizes.

**The Heavy Is Digits Rule.** The Black weight is for countdown and verdict digits. Headlines use Bold.

## Layout

An 8 pt grid via `space(n)`; observed steps are 0.5, 1, 1.5, 2, 2.5, 3. Screens are single-column scrolls with `space(2)` side margins and `space(2)` vertical gap between cards. Minimum control height 48, icon buttons 44 square, list rows 56. Headers pad for the status bar. Bottom action bars add the bottom safe-area inset.

Pairs of buttons sit in a wrap row (`flexWrap`, each `flexGrow:1`, `flexBasis:140`): side by side normally, stacked full width at large font scale. The layout must hold at 1.3x font scale with nothing clipped.

### Named Rules
**The Wrap Not Clip Rule.** Button labels shrink-wrap and wrap to a second line; buttons grow in height rather than clip text. Row info lines move extra facts (such as walk time) into the sentence, not into a competing control.

## Elevation & Depth

Flat paper by default; layers are separated by tone (Surface on Paper) and hairlines. One soft ambient shadow (`shadowColor #000`, opacity 0.18, radius 12, offset 0/4, elevation 6) lifts the Parked! hero and floating map chrome. Floating chrome also carries a hairline edge (#DCDBD5) so white does not melt into the pale map; in dark it uses a lighter fill plus edge.

### Named Rules
**The One Shadow Rule.** There is exactly one shadow vocabulary (`shared.shadow`). Soft and blurred, never a hard offset.

## Shapes

Soft, small-radius corners that echo road-sign plates: plate 4 (sign glyphs, verdict card), thumb 6 (app icons), control/button/chip 8, card 10, sheet and hero 16, pill 999. The ring and sign prohibitions are circles; sign plates are 40x48 with a 2 px edge.

## Components

### Buttons
- **Shape:** 8 px radius, minimum height 48, 16 px side padding, Bold 16 label.
- **Primary:** sunflower fill (#FFCB47), ink #3A2A00.
- **Secondary:** white surface, 1 px border (#C9C8C2), ink text.
- **Icon (optional):** a node drawn left of the label with 12 px gap (for example a provider logo, 28 px, 6 px radius, `accessible={false}`). Label stays the accessible name.
- **States:** pressed shrinks to 0.97 and dims to 0.85; disabled 0.4 opacity; loading swaps the label for a spinner and sets `busy`.

### Cards
Surface fill, 10 px radius, 16 px padding, 8 px internal gap, 16 px side margin, no border. Title Bold, support text Label in Muted Ink.

### Chips
44 px minimum height, 8 px radius, 1 px border. Selected: green tint fill with a coloured border. Floating (on the map): 36 px visual with hitSlop to 44, white with hairline edge and shadow; selected becomes sunflower.

### Rule Row and Sign Glyph
56 px minimum row with a 40x48 sign plate beside the rule as written on the sign. Prohibitions draw as a ringed slash; the rest as text on a plate. The active rule (the one deciding the verdict) takes the green tint and Bold, plus a small Bold Green Ink line above the rule that says when it ends your parking ("Ends 07:00 • Loading zone", "Ends 10:00 • 2P limit"); screen readers hear that line first. Plate text does not scale (it mirrors a physical sign); the row label does.

### Verdict Card
White plate, 3 px edge, 4 px radius: green edge when you can park, red when you can't. This is the verdict on the spot detail and sheet.

### Parked! Hero (signature)
A 16 px radius solid-green field with the soft shadow. Top to bottom: status line ("Checked in • street", Label, Hero Mist); verdict ("You're good until" in Title, the time in Display white); a ring with the clock (Headline, Black) and "left". The ring is two clipped half-rings, drawn clockwise from 12 o'clock, in sunflower on the Hero Track.

- **Ring size:** 30% of window height, capped at 240; stroke is ring/15.
- **Overdue:** the field turns red, the ring track becomes 28% white, the ring is empty, all text white, the verdict reads "Move now" with "Was due HH:MM", the clock counts up with "overdue". Check out becomes the primary button.
- **A11y:** the verdict block is a header with an assertive live region; the ring is a progressbar whose label states time left (or overdue) and the move-by time; the celebration card is an alert with a polite live region. Display text scale is capped at 1.3x, the ring clock at 1.2x.

### Pay Card
A standard card: Bold title "Pay in a parking app", Muted explanation, and a wrap row of secondary buttons (EasyPark, PayStay), each with its app icon. Shown only for metered spots while time remains. Copy points to the sign and states Thesi is not affiliated.

### Switch Row
Card holding a title and muted caption left, system switch right (green track on, border grey off, white thumb).

## Do's and Don'ts

### Do:
- **Do** lead every screen with the verdict, then the action.
- **Do** build text with `T` and colours/spacing/radii from `src/theme.ts` only.
- **Do** verify new layouts at 1.3x font scale; use wrap rows for button pairs.
- **Do** announce changing state to screen readers (live regions, progressbar value).
- **Do** give every tinted fill its paired dark ink.
- **Do** reserve red for can't-park and overdue.

### Don't:
- **Don't** use red for errors, warnings or destructive actions.
- **Don't** use sunflower for map pins.
- **Don't** set `fontWeight` on Overpass; pick the family file.
- **Don't** add hard offset shadows or a second shadow style.
- **Don't** let button text clip; let it wrap.

## Bottom Spot Card

Map sheet and spot screen share one bottom card (`shared.sheet`: surface, 16 top radius, soft upward shadow). Top: `VerdictRow` (sign glyph + tinted verdict plate, `src/features/SpotSheet.tsx`). Then the error line, one action row (secondaries flex 1, Park here flex 2), then the fine print. The verdict and the primary action always sit together in the thumb zone; supporting detail (rules, price, votes) scrolls above.

## Known drift (not canonized)

The verdict plate (`VerdictRow`) and the Parked! hero use different radii (4 vs 16) and different fields (tinted plate vs solid); this is deliberate (sign plate vs celebratory hero) but should not be merged or copied between surfaces without a decision.
