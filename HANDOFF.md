# Handoff (2026-12-11)

## Goal
Thesi Line Paint redesign (branch `design/premium`), then PR to main. Apply changes drawn from Reddit app/UX research.

## Done
- 5f573fc (local, NOT pushed): Undo on I've left (5 s, also from the notification; leaving the screen commits), sign text + "Confirmed <date>" line under the verdict in SpotSheet, "free, no ads, no account to look" line in Menu. OTA on `preview` group 195e9402.
- Earlier local commits, not pushed: 64f8ca2, 0b3ffda, bbbe8d3, 3116732, 9c4a12c, 3758f2a, 3b8c3c7.
- Reddit research (r/androidapps, r/UXDesign, r/iosapps top/year): biggest complaints are subscriptions/ads/forced accounts (Thesi already clean), adjacent risky buttons (fixed by Undo), "decided for me without showing its work" (fixed by sign line), offline use (open, see Next).
- Reel draft `marketing/reels/note/thesi-note-v1.mp4` (untracked), not yet reviewed by user.
- Design rules: 1 trust/freshness, 2 fix path one tap from sheet, 3 early alerts, 4 big in-car targets, 5 toggle labels say what happens, 6 colour=status/actions get text, 7 risky buttons apart, 8 quiet map, 9 stay a parking app, 10 own look OK if states read.

## State
- tsc, lint, `npm test` (42) pass. Nothing checked on phone yet.
- Unverified: Undo flow on device, stacked-pin tap, iOS line tap firing onMapClick.

## Next
1. User checks preview on phone: Undo (screen + notification), sheet sign line, Menu line, dashed kerbs, sign-in wording.
2. Offline (uncommitted, untested on device): last map pins saved to expo-sqlite localStorage (`saveSpots`/`readSavedSpots` in queries.ts); first fetch fails -> saved pins + "Offline. Spots saved <time>. Check the sign." No new dep. Test: airplane mode, reopen app.
3. Add "Free. No ads. No account to look." to the Play listing (not in repo; user does it).
4. Reel v1 review; confirm "anyone can park out front unless signed" holds outside Vic.
5. Done (uncommitted): SpotSheet rule 2 = "Wrong?" on the sign line opens /report; rule 5 n/a (no toggles). Later: filter icon colour, stacked plates as clusters, system theme; PR design/premium -> main (ask first).

## Gotchas
- Never `git add -A`: exclude brag-output*/, marketing/, .claude/agents/, .claude/skills/, .agents/, agent/, skills-lock.json, module build dirs.
- Reddit via OpenCLI: `opencli reddit subreddit NAME --sort top --time year --limit 100 --window background -f json`; `opencli reddit read ID --limit 15 --depth 1 -f json --window background`. Run from scratchpad (Bash `$SCRATCHPAD` is empty; files land in cwd). r/AppDesign returns nothing. `reddit search` 403.
- OTA: `export GOOGLE_MAPS_ANDROID_KEY="$(grep -E '^GOOGLE_MAPS_ANDROID_KEY=' .env.local | cut -d= -f2- | tr -d '\r"')" && npx eas-cli@latest update --channel preview --environment preview --platform android --message "..." --non-interactive`. Never print the key.
- Reels: HyperFrames 0.10.25 (`npx --yes hyperframes@0.10.25 check|snapshot|render`). Safe text band y 300-1400 at 1080x1920.
- Supabase CLI: always `--remote`. Importer: `npm run import:com` (prod; `--dry-run` first).
- expo-maps polylines: colour + width only. Emulator AVD `ticked`, `--port 8082` + `adb reverse`; Git Bash adb needs `MSYS_NO_PATHCONV=1`.
- Push / eas update / commits / prod DB only with the user's OK. No founder name. No attribution lines. Map shows ~N per street, never bays.

## Key files
- src/app/parked.tsx (leave/Undo), src/features/SpotSheet.tsx, src/app/settings.tsx, src/features/actions.ts, src/rules.ts (verdictText, formatRule, confirmedLabel), src/app/index.tsx (toast), DESIGN.md
