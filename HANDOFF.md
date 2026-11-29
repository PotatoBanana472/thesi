# Handoff (2026-11-30, pm)

## Goal
Melbourne street-parking app **Ticked** (Expo SDK 58 + TS + Supabase Sydney, ref `jbhdlfpgipswmqpeppxt`). Spot = street segment (pin + label + approx_bays + rules). Now: make it intuitive for a first-time driver, per the usability critique (22/40).

## Done
- v1 screens, data layer, share page, CoM import (663 spots), map declutter, email-link sign-in, table grants, Map crash fix, clearer times (9ec684d). Migration 0006 committed (2d9cd03), NOT pushed to remote.
- 2a419e1 Need-time chips 30m+/1h+/2h+/4h+ under search (`NEEDS`, `meetsNeed` in index.tsx) grey out + deprioritise pins below threshold; metered no-limit counts as unlimited. Pale tinted pills: `pinColor` returns `{fill,text}`; solid only for <1 h (amber) and selected. Pill labels are bare times "07:00" (user disliked "till ...").
- 6fbe49f Colour legend (`Legend` in index.tsx): first-run card above bottom buttons, "Got it" sets localStorage `legendSeen`; always shown as list-view header.
- 7b54e9d Post spot = secondary surface pill. 3539912 Android dark map via explicit night `mapStyleOptions` (`DARK_STYLE` in Map.tsx; `colorScheme` was ignored). 2f83d6c Drive button on SpotSheet + "Drive here" on spot screen via `openDirections` (actions.ts) / `directionsUrl` (geo.ts); parked.tsx walk-back uses it too. All verified on emulator.
- Critique: `.impeccable/critique/2026-11-29T13-13-55Z__src-app.md`.

## State
- `npm test` 30/30; tsc + lint clean. Nothing half-finished; nothing uncommitted.
- Unverified: chip dimming in daytime (at night every spot had 4 h+).

## Next
1. Post form: explain/auto-commit when Post disabled during rule edit; time picker; sort rules by days then start; rule editor shows 4 common types + "More".
2. `/impeccable polish`, re-run critique.
3. Waiting on user: "push 0006" (`npx supabase db push --remote --yes`); product decisions: inexact reminder (SCHEDULE_EXACT_ALARM + new dev build), 4 h auto check-out shorter than sign limit, 3 throwaway accounts can hide spots, no rate limits, orphan photos, silent vote errors.
4. Later: custom SMTP, Vercel deploy of `web/` (ask first), weekly import cron, restrict Maps key, dots at low zoom.

## Gotchas
- Open app: Metro usually already on 8082 (`curl localhost:8082/status`); else `npx expo start --dev-client --port 8082`. Then `adb reverse tcp:8082 tcp:8082`, `adb shell am start -a android.intent.action.VIEW -d "ticked://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8082"`. Package: `com.pascal.ticked`.
- Theme colours are read once at launch: to test light mode, `adb shell cmd uimode night no` + force-stop + relaunch. Emulator is normally dark (`night yes`). Pins take ~30 s after a cold start.
- Screenshot: `adb exec-out screencap -p > file.png`. UI dump: `sh scripts/dev-ui.sh [n]`. Test account signed in. Emulator GPS: `adb emu geo fix 144.9670 -37.7985`.
- Device-only persistence: `import 'expo-sqlite/localStorage/install'` then `localStorage`.
- SECURITY: never print `.env.local`, `expo config --json`, or the Management API token.
- app.json/native change = new dev build: `npx eas-cli@latest build --profile development -p android --non-interactive --no-wait`. Never touch `ios/`/`android/`.
- GateGuard hook: state facts (importers, affected API, user's verbatim instruction) before first Bash/PowerShell/Edit per file.
- Design rules: no emoji/gradients; 8 pt grid; 4 font sizes, 2 weights; red only for can't-park; 44 pt+ targets; 24 h clock.

## Key files
`src/app/index.tsx`, `src/theme.ts`, `src/features/Map.tsx`, `src/features/SpotSheet.tsx`, `src/app/spot/[id].tsx`, `src/rules.ts`, `src/ui/index.tsx`, `src/app/post.tsx`, `src/features/RuleEditor.tsx`
