# Design log (overnight loop, branch design/overnight)

One line per iteration: what changed, why. Nothing here is pushed or shipped.

- 2026-12-10 #1 Map pins: hidden spots now show as 1–2 sign plates stacked behind the pill instead of "07:00 +2" (Android). The label said two unrelated numbers; the stack says "more here, tap to split" without a second number. iOS keeps "+N" (annotations can't draw). Pill text weight 600→700. Build 5ed4a5b2: IN_QUEUE.
- 2026-12-10 #2 List: the full pin-colour card at the top (about 1/3 of the screen) is now a compact two-line key with 12dp dots; the map keeps the full card for the one-time intro. The rows already say the time in colour. Found: loading-zone rows show a red glyph next to green "Until 07:00" (overnight free), mixed signal: next. Padding fix not yet seen on device. Build 5ed4a5b2: IN_QUEUE.
- **#3** List rows and spot sheet: when you can park, the glyph is the sign that lets you (2P/meter, else a plain green P), never the red loading-zone/no-stopping sign that ends it. Red glyph next to green "Until 07:00" read as yes and no at once. Key padding verified. Build 5ed4a5b2: IN_QUEUE.
- **#4** Filters panel: "Free only" and a compact Done share one footer row (no orphan chip row, no full-width button); search field now in Overpass. Found: in the CBD nearly every pin shows the full two-plate stack, so the stack reads as texture, not signal; next pass. Build 5ed4a5b2: IN_QUEUE.
- **#5** Map pins: stack capped at one back plate (was two). In the CBD almost every pin folds neighbours, so two plates read as texture; one keeps the "more here, tap to zoom" cue quieter. Build 5ed4a5b2: IN_PROGRESS.
- **#6** Separators: Overpass's middle dot sits flush on the following word ("6h43 ·Meter"), so every " · " in UI copy is now " • ", which spaces evenly. Spot sheet checked: actions row (Rules/Drive/Park here) is fine; "Drive here" alone is on spot detail, still open. Build 5ed4a5b2: IN_PROGRESS.
