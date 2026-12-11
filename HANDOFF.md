# Handoff (2026-12-11)

## Goal
**Now: build the Line Paint redesign** (user picked it in an Impeccable decision round, 11 Dec). Contract: `.impeccable/surfaces/src-app-index-tsx.md` (read it first). Chosen sketch: `.impeccable/mocks/decision/assigned.html`. Product decisions: PRODUCT.md "Operating Context" (approx counts per kerb stretch, never bays; ask stay length + "I've left"; capacity estimate correctable; car-park "how full?" reports; totals only, never one person's stay; "I need N hours" filter hides spots; Add 30 min + "Still parked?" notifications; goodwill, all Melbourne incl. train stations).
Earlier goal:
Premium redesign on branch `design/premium` plus a UX/UI audit (map ideas in `MAP-UX-RESEARCH.md`). Push and `eas update` only with the user's OK (`eas update` reaches every tester).

## Done
- Earlier: premium pass, DESIGN.md, spot screen bottom card, Parked! fixes, stacked-pin tap (0db9c7f), compass under the search bar with rotation kept (731a21f), research doc (74f89ea).
- 0eab815 (audit pass 1): pin tap pans the pin to the map centre, above the sheet; sheet close X; last good pins kept when a fetch fails; "No spots in view" pill; "Pin colours" in the filter panel reopens the legend; Google logo padded above the Post row (Android `contentPadding.bottom`); toast styled as floating chrome; vote chips wrap.
- 0eab815 is installed on the user's S23 as EAS preview build 798afc1a: https://expo.dev/artifacts/eas/sBPyyD9Pp6qVrLs6C2bPmmGSYLdGEnyp-NWYkRmd1eI.apk. Testers' public link is still the pre-redesign APK (qMzMKiS9…apk).

## State
- `npm test` 37/37, tsc and lint clean. The user tested 0eab815 on the phone: all good. 057474d (menu rows 56 dp, wrap rows) and 456e5f4 (founder's name removed from Credits) went out as an EAS update to the preview channel (group 532f432c, runtime 16e07084, matches build 798afc1a). `design/premium` is pushed.

## Next
0. Line Paint build, in order:
   a. Backend migration: `check_ins.planned_until`, spot `capacity` + corrections, car-park `fullness_reports`; spot JSON returns approx free count + "more free by" time (totals only).
   b. Run `impeccable context --target src/app/index.tsx`, read craft-floor.md and android.md, then rebuild map + sheet, spot detail, Parked! (stay length, I've left, Add 30 min, Still parked?), Post (capacity estimate). Dark asphalt map style JSON for Google Maps; concrete light variant.
   c. Capture phone screenshots to `.impeccable/review/phone.png` etc., spawn `impeccable-finish-reviewer` (code-led, no image gen, native: no detector ran), act on its disposition, then `impeccable-documenter` (DESIGN.md exists: ask user refresh/overwrite/merge first).
1. Audit pass 2, open items:
   - Pins have no screen-reader labels; the list view is the only accessible path.
   - Map/list toggle at the bottom (research #12): skipped, matter of taste.
2. Marketing: the 13 Dec quiz reel (Metricool uuid 852421995272880459) is scheduled for 18:00 Sydney. The 16 Dec post (uuid 768073511741505578) is dropped: it's a draft, so it won't publish (the API can't delete; the user can bin it in Metricool).
3. Testers still have the pre-redesign APK (different runtime, so they don't get the update). Share the 798afc1a APK link to them; it's in Done above.

## Decided
- Google logo stays hidden under an open sheet (user's call, 11 Dec).

## Gotchas
- **`eas update` fingerprint:** run it from `C:\th` with `.env.local` loaded (`set -a && . ./.env.local && set +a`). `GOOGLE_MAPS_ANDROID_KEY` is an EAS secret that `eas update` can't read, so without the local key the fingerprint differs and no device gets the update. Check first with `eas fingerprint:generate -p android --environment preview`. The main folder also gives a wrong fingerprint because of `modules/park-timer/android/build`. Two runtime-mismatched updates (f5349d37, 690faede) sit on the preview branch; they reach nothing.
- **Phone builds:** local release builds fail (a 296-char C++ path is over Windows' 260 limit; LongPathsEnabled is 0). A local build would also be signed with a different key from the installed preview APK. Use EAS: from `C:\th` (a git worktree, currently detached at 0eab815), run `npx eas-cli@latest build -p android --profile preview --non-interactive --no-wait`. Then download the APK and run `adb install -r`. The free-tier queue can take ~20 min, plus ~10 min to build.
- **adb "unauthorized":** run `adb kill-server`, then `adb start-server`.
- **Native-driver animations:** never swap an animated transform for a static value. Android keeps the old offset.
- **expo-maps:** `setCameraPosition` takes only coordinates and zoom (no bearing). `contentPadding` is Google only; changing it moves the map.
- **Emulator:** boot with `"$LOCALAPPDATA/Android/Sdk/emulator/emulator.exe" -avd ticked`. Run Metro with `npx expo start --dev-client --port 8081`, then `adb reverse tcp:8081 tcp:8081`.
- **Time:** Git Bash ignores TZ. Sydney time is UTC+11.
- **Marketing:** TikTok and Instagram only. Reels are faceless with no voice, never reused, and never use the founder's name.
- **Editing app.json:** use sed or Python. PowerShell adds a byte-order mark, which breaks it.
- **Colour:** red is only for "can't park" and overdue.
- **Git:** don't `git add -A`. `brag-output*/`, `marketing/`, `.claude/agents/` and the module build folders aren't part of the app.

## Key files
`MAP-UX-RESEARCH.md`, `DESIGN.md`, `src/app/index.tsx`, `src/features/Map.tsx`, `src/features/SpotSheet.tsx`, `src/ui/index.tsx`, `src/app/spot/[id].tsx`
