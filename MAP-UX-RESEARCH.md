# Map UX research for ParkTill

Scope note: web search surfaced few real teardowns of Waze, Citymapper, Strava, AllTrails, EasyPark or CellOPark. The claims below are marked **sourced** (a URL backs them) or **common practice** (widely seen in these apps, not verified this pass). Check the common-practice items by opening the apps before building on them.

## 1. What the best apps do

**Pins, clusters, stacking**
- ParkMobile replaced a wall of zone pins with grouped pins showing a count in a circle. Self-reported. https://parkmobile.io/?p=10931
- Zillow, Redfin and Rightmove cluster with counts at low zoom and split on zoom. https://raw.studio/blog/using-maps-as-the-core-ux-in-real-estate-platforms/ and https://support.perchwell.com/en/articles/10535900-using-the-map-on-the-search-page
- Airbnb ranks pins in two tiers. The top listings get full price ovals and the rest get smaller marks. The ranking is by booking likelihood. https://arxiv.org/html/2407.00091v1
- ParkTill lesson: when pins have to be cut, cut by usefulness, not by position.
- SpotAngels users complain that overlapping permit areas don't all show. https://apps.apple.com/us/app/id897809583 Stacked pins that hide a spot's rules are the same risk.

**Tap-to-select and camera**
- Common practice (Google Maps, Airbnb): the tapped pin gets bigger and darker and rises above neighbours. The camera pans so the pin sits in the visible area above the sheet. It doesn't zoom unless the pin is a cluster.
- Sourced example: one map bottom-sheet implementation pads the camera by the sheet height so the selected place stays visible. https://www.shadcn.io/blocks/map-bottom-sheet

**Bottom sheets**
- NN/g: a map sheet should be nonmodal, so you can keep panning while it's open. Always give a visible Close (X) as well as swipe, and support the system Back gesture. https://www.nngroup.com/articles/bottom-sheet/
- Google Maps uses a persistent peek, half and full sheet. Content grows with height: a compact header at peek, actions at half, full detail at full. https://proandroiddev.com/building-a-google-maps-style-bottom-sheet-with-jetpack-compose-eccc1f3cf578 and https://mobbin.com/glossary/bottom-sheet
- NN/g also says the middle of the screen is the easiest to reach, not the bottom.

**Search, filters, chips**
- Common practice: search sits at the top as a floating pill. Filters appear as a horizontal row of chips under it (Google Maps, Airbnb, Zillow). Active filters show as filled chips that can be cleared with one tap.
- Baymard has Airbnb mobile search field examples. https://baymard.com/ecommerce-design-examples/32-search-field/19311-airbnb

**Map/list toggle**
- Common practice (Airbnb, Zillow): a floating "List" / "Map" pill at the bottom centre, or in the sheet. The sheet becomes the list when pulled up. It's a different thumb zone from a top-bar toggle.

**Locate, compass, recentre**
- Sourced: TomTom defaults to the locate button bottom-left and the compass top-left. The compass appears only when the map isn't north-up. https://docs.tomtom.com/navigation/android/guides/map-display/map-display-for-views/ui-controls
- Gaia GPS cycles locate modes with repeated taps (compass mode, then course mode). https://help.gaiagps.com/hc/en-us/articles/360047951533
- Mapy.com users were confused when the button only changed orientation and did not recentre. https://community.mapy.com/post/6676 Keep one button doing one thing.
- Common practice: locate button sits bottom right, above the sheet, and moves up as the sheet rises.

**"Search this area" vs auto-refresh**
- Sourced (secondhand): Zillow and Redfin refresh results automatically as you pan or zoom. https://raw.studio/blog/using-maps-as-the-core-ux-in-real-estate-platforms/
- Airbnb uses the map bounds as an implicit query. https://arxiv.org/html/2407.00091v1
- A Wikimedia bug warns that results returned for a zoom level other than the visible one create pins you can't see. https://phabricator.wikimedia.org/T167711
- Common practice for heavy queries: a "Search this area" button appears after a pan. For light data like parking spots, auto-refresh works.

**Empty, loading, error**
- Common practice: a toast or pill on the map ("No spots here, zoom out") instead of an empty map. Skeleton or dimmed pins while loading. A retry chip on error that keeps the old pins visible.

**Legends and onboarding**
- Common practice: one-time coach marks. The better pattern is a legend that is re-openable from a small "?" control.

**Accessibility**
- Sourced: swipe-only sheets exclude screen-reader and keyboard users. Provide a Close button. Grab-handle controls need actions beyond swipe. https://www.nngroup.com/articles/bottom-sheet/ and https://www.shadcn.io/blocks/map-bottom-sheet (keyboard resize)
- Common practice: don't use colour alone. Pair it with a glyph or text.

**Dark mode**
- Common practice: Google, Apple and Waze switch map style by system theme or time of day. Pins keep their saturation but lower their glow.

## 2. Recommendations for ParkTill (priority order)

| # | Change | Why | Who does it | Effort |
|---|--------|-----|-------------|--------|
| 1 | Make the selected pin obvious: larger, a ring or outline, raised above all others, others slightly dimmed. | Stacked and dense pins make "which one is open" unclear. | Airbnb, Google Maps (common practice) | S |
| 2 | Pad the camera by the sheet's height so a selected pin is never hidden behind the sheet. Move the locate button and "Post a spot" up with the sheet. | The pin you tapped must stay visible. | shadcn block (sourced), Google Maps | M |
| 3 | Add a visible close (X) to the spot sheet, and make Back close it. Add peek, half and full: peek is the verdict plus Park here, half is rules, full is detail. | Swipe-only dismissal fails some users. One verdict line plus one button is the glanceable state. | NN/g, Google Maps | M |
| 4 | Make the sheet nonmodal: panning the map while the sheet is open keeps it open and updates nothing. Tapping empty map dismisses it. | Standard map expectation. | NN/g | S |
| 5 | Show a count badge on stacked pins ("3"), so the stack reads as multiple spots. | ParkMobile does this for grouped pins. A drawn plate alone is easy to miss. | ParkMobile | S |
| 6 | Add a "no spots in view" pill and a loading/error chip that keeps old pins. | Empty maps read as broken. | Common practice | S |
| 7 | Keep auto-refresh on pan. Don't add a "Search this area" button unless the data call gets heavy. | Parking data is light and location-based. Matches Zillow and Redfin. | Zillow, Redfin | S (no work) |
| 8 | Add a small "?" that reopens the legend. | One-time cards are lost. | Common practice | S |
| 9 | Make the compass only show when rotated, and tapping it resets north. Keep it away from the search bar. | Already roughly done. Check the tap-to-north behaviour. | TomTom, Google | S |
| 10 | Add a dark map style that follows the system theme. Check pin contrast on it, and that red still means only can't park. | Night parking is common. | Google, Waze | M |
| 11 | Add screen-reader labels to pins ("Clearway until 09:30, 2P") and the sheet. Don't depend on colour: the verdict glyph already helps. | Pins are the whole app. | NN/g | M |
| 12 | Consider moving the map/list toggle to a bottom-centre pill. | Top bar is the hardest place to reach one-handed. | Airbnb, Zillow (common practice) | M |

## 3. What ParkTill already does well

- Quiet near-monochrome base map so the pins own the colour. This is the single biggest map UX win and matches how Airbnb and Google Maps keep the base calm.
- Pills that show the answer (time you can park) rather than a price or a number the user has to decode. Better than SpotAngels and ParkMobile, which make you open a zone.
- Red reserved for can't park and overdue. Keep this rule strictly.
- Dots below zoom 15.5 follow the two-tier idea from Airbnb's ranking, and avoid ParkMobile's pin wall.
- Tapping a stacked pin opens that spot and zooms in one level. This is more direct than a cluster that only zooms.
- Floating search, chips under it for active filters, and a "Parked, 1h20 left" chip. The same layout as Google Maps and Airbnb.
- Map rotation is allowed, with the compass moved clear of the search bar.
- A visible verdict line (colour plus text) in the sheet, so it's not colour alone.

## Gaps in this research

No usable teardowns were found for Citymapper, Waze, Strava, AllTrails, EasyPark or CellOPark/PayStay, and nothing confirmed Zillow's "redo search" button or viewed-pin greying. Everything labelled common practice should be checked by hand on a phone.
