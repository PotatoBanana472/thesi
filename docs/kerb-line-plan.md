# Plan: highlight a whole kerb as a line, on its side of the street

Status: plan only, no code (HANDOFF APP Next #4). 2026-12-20.

## What already exists (the handoff's "spots are points today" is only half true)

- `spots.kerb jsonb` (migration 0010): `[[[lat, lng], [lat, lng]], ...]`, one straight line per kerb.
- The importers fill it: `kerbLines()` in `scripts/import-com.ts` (also used by BNE and GC) fits a line through the bay points
  and offsets it to **the side the bays are on**. Two kerbs in one zone become two lines. So side is already in the geometry.
- `spot_card` returns `kerb`; `src/app/index.tsx:151` passes it to the map as `lines`; `Map.tsx` paints dashed polylines with
  a casing, a wider copy when selected, and a line tap opens the spot.

Still pins: **user-posted spots** (create_spot takes only a point), car parks (correct, they're not kerbs), and official
spots whose bays don't form a clear line (`kerbLines` returns null on purpose).

So the work is: let a driver draw the stretch when posting a kerb spot.

## Decision: no `side` column

The line sits on the kerb the driver tapped, the same way official lines sit on the bays. A side column would only matter
if we drew lines on the road centreline, which nothing does. If we later want "north side" text in the sheet, derive it
from the line against the street; don't store it.

## Steps

1. **Migration 0021 `create_spot` takes a line.** Add `p_kerb jsonb default null` (drop + create, regrant; old clients still
   match because the new arg has a default). When set, the server checks: `p_kind = 'kerb'`; exactly one line of two points;
   length 5 to 300 m; and sets `location` to the line's midpoint itself (ignore the client's point). Reject otherwise
   (`22023`). → verify: call it in the SQL editor with a good line, a 400 m line and a car-park line.
2. **Pure helper in `src/geo.ts`**: `stretch(a, b)` returns `{ kerb, mid, metres, bays }`, bays = round(metres / 6) clamped
   1 to 50 (same 6 m a car as `import-bne.ts`). One test in `geo.test.ts`. → verify: `npm test`.
3. **Post flow (`src/app/post.tsx`), kerb only.** The full-screen "Move pin" map becomes two taps: header "Tap where parking
   starts", then "Tap where it ends"; a third tap starts over. The yellow `HERE` pin gets `lines: [kerb]`, so the existing
   Map code paints it. Open at zoom 19 so a tap lands on one kerb, not mid-road. Keep a "Just a pin" way out. When a line is
   set: pin = midpoint (reverse-geocoded name keeps working), bays stepper defaults to `stretch().bays`, still editable.
   Car parks keep the single pin. **UI goes through the impeccable design agent first** (memory rule), with these
   constraints: fits one screen, works one-handed, no new colours.
4. **`useCreateSpot` (`src/queries.ts`)** passes `p_kerb`. Map and sheet need no change: posted spots with `kerb` render like
   official ones.
5. **Check**: `npx tsc --noEmit`, `npx expo lint`, `npm test`; then on the emulator post a spot with a line and see it painted,
   tappable and selected. Prod migration and any OTA only with the user's OK (0019 is also still unapplied, apply in order).

Rough size: migration ~40 lines, post.tsx ~40, helper + test ~20.

## Corners cut on purpose (ceilings)

- Straight two-point lines only, same as the official data. A long curved street needs two posts. Upgrade: let the driver
  add a middle point.
- No snapping to the road: the line is exactly where the driver tapped. Upgrade: snap to the nearest kerb from road
  geometry if taps prove sloppy.
- Existing posted spots stay pins; no "edit the line" flow. "Wrong location" reports already exist for fixes.

## Decided (user, 2026-12-20)

Two taps; the line is optional ("Just a pin" stays).

## Progress

Done (1f4dfef): step 1 (`supabase/migrations/0021_posted_kerb_line.sql`, NOT applied to prod), step 2 (`stretch()` in
`src/geo.ts` + test), step 4 (`useCreateSpot` takes `kerb`, sends `p_kerb` only when set). Step 3 (post.tsx two-tap UI)
done and emulator-checked up to Post. Left: posting a line, which needs 0019 + 0021 on prod.
