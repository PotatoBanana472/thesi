# Handoff (2026-11-30)

## Goal
Melbourne street-parking app **Ticked** (Expo SDK 58 + TS + Supabase Sydney, ref `jbhdlfpgipswmqpeppxt`). Spot = street segment (pin + label + approx_bays + rules). Now: make it intuitive for a first-time driver, per the usability critique (22/40).

## Done
- v1 screens, data layer, share page, CoM import (663 spots), map declutter, email-link sign-in, table grants (APPLIED), Map crash fix. Device checks passed 2026-11-30.
- 2d9cd03 migration 0006 (get_spot respects blocks) committed, NOT pushed to remote.
- 9ec684d Clarify times: pins say "till 07:00" (`pinLabel` uses `formatUntil`), "+N" dropped, SpotSheet shows `verdictText().sub` reason + `OFFICIAL_DISCLAIMER` for CoM spots, `CHECK_IN_HINT` line (ui/index.tsx) on sheet + spot screen, spot button "Check in · reminder HH:MM" (`reminderAt(moveBy(...))`). Verified on emulator except the final reminder wording.
- Critique: `.impeccable/critique/2026-11-29T13-13-55Z__src-app.md`.

## State
- `npm test` 29/29; tsc + lint clean. Nothing half-finished.
- A Metro from an earlier session may still hold port 8082 (reuse it; `expo start` fails if the port is taken).

## Next
1. DONE, uncommitted (2026-11-30): need chips 30m+/1h+/2h+/4h+ dim pins (`meetsNeed`), pale tinted pills (`pinColor` returns {fill,text}), pill labels now a bare time "07:00" (user disliked "till"). Unverified: dimming in daytime. BUG: in dark mode the Google map still renders light, so dark-tint pills look heavy; fix map dark style or use light pin colours on Android. Optional later: dots at low zoom.
2. Colour legend (first run or list view).
3. Shrink "Post spot" to a secondary button.
4. Directions (driving) button on SpotSheet + spot screen; reuse parked.tsx `walkUrl` pattern.
5. Post form: explain/auto-commit when Post disabled during rule edit; time picker; sort rules by days then start; rule editor shows 4 common types + "More".
6. `/impeccable polish`, re-run critique.
7. Waiting on user: "push 0006" (`npx supabase db push --remote --yes`); product decisions: inexact reminder (SCHEDULE_EXACT_ALARM + new dev build), 4 h auto check-out shorter than sign limit, 3 throwaway accounts can hide spots, no rate limits, orphan photos, silent vote errors.
8. Later: custom SMTP, Vercel deploy of `web/` (ask first), weekly import cron, restrict Maps key.

## Gotchas
- Open app: `npx expo start --dev-client --port 8082`, `adb reverse tcp:8082 tcp:8082`, `adb shell am start -a android.intent.action.VIEW -d "ticked://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8082"`.
- Screenshot: `adb exec-out screencap -p > file.png`. UI dump: `sh scripts/dev-ui.sh [n]`. Test account signed in.
- Emulator GPS: repeat `adb emu geo fix 144.9670 -37.7985` while locating. Writes take ~10 s.
- SECURITY: never print `.env.local`, `expo config --json`, or the Management API token.
- app.json/native change = new dev build: `npx eas-cli@latest build --profile development -p android --non-interactive --no-wait`. Never touch `ios/`/`android/`.
- GateGuard hook: state facts (importers, affected API, user's verbatim instruction) before first Bash/PowerShell/Edit per file.
- Design rules: no emoji/gradients; 8 pt grid; 4 font sizes, 2 weights; red only for can't-park; 44 pt+ targets; 24 h clock.

## Key files
`src/app/index.tsx`, `src/features/Map.tsx`, `src/features/SpotSheet.tsx`, `src/app/spot/[id].tsx`, `src/rules.ts`, `src/ui/index.tsx`, `src/app/post.tsx`, `src/features/RuleEditor.tsx`
