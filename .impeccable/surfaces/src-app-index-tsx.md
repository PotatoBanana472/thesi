---
version: 1
slug: "src-app-index-tsx"
primary_target: "src/app/index.tsx"
related_targets: ["src/app/spot/[id].tsx","src/app/parked.tsx","src/app/post.tsx"]
---

## Scope
Map + spot sheet (src/app/index.tsx), spot detail (src/app/spot/[id].tsx), Parked! (src/app/parked.tsx), Post a spot (src/app/post.tsx). Mode: Operate. Android-first phone.

## Job
Find a street or car-park spot that's free now or soon; log your stay (with how long) so others can find theirs. Approximate counts per kerb stretch, never bays. Filter by "I need N hours". Car parks take a "how full is it?" report. Others see totals only.

## Direction contract
THESIS: The map is the street itself, painted like a road. Refuses the category default of round count pins on a light basemap with a white Material sheet.
OWN-WORLD: Asphalt charcoal #26282A ground, darker block fills, bluestone kerb #4A5058. Road-marking paint: white #F4F3EE, line yellow #F2C200 (primary action, freeing soon, dashed), bike-lane green #2FA35F (free), red #C8372D only for can't park. Overpass 600-900 with Overpass Mono for times. Square corners, 2 px painted rules, no shadows, no gradients. Daylight variant is concrete, same paint.
STORY: The driver sees which streets near them have room now, how many roughly, and when more free up; trusts it because it says it's from logged stays; parks, logs how long in one step, and taps "I've left" when going.
FIRST VIEWPORT: Dark map fills the top ~55%; kerbs painted by state with stencilled "~3 FREE" on the road; search bar as a white-outlined slab at top; bottom sheet in concrete grey with the street kicker, the count at ~84 px in green, a "more free by 14:00" line, a time bar showing the count rising, and a yellow "Log my park" primary bottom-right beside an outlined "Directions".
FORM: Asphalt & Line Paint, roll position 1 (assigned). seed:aad2032197fa6bbc
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Memorable moment
Stencilled counts painted on the road; the count bar that fills as stays end.

## Unresolved
Backend: planned stay end, spot capacity estimate + corrections, car-park "how full" reports, "Add 30 min" / "Still parked?" notifications. Light (concrete) theme detail.
