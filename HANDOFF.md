# Handoff (2026-11-29)

## Goal
Melbourne short-stay street parking app **Ticked** (Expo SDK 58 + TS + Supabase Sydney, ref `jbhdlfpgipswmqpeppxt`). Spot = street segment (pin + label + approx_bays + rules). Browse signed out; sign in to post / check in / vote / save / report. Scheme `ticked://`, package `com.pascal.ticked`.

## Done
- v1 screens, data layer, share page `web/api/s.js`, CoM open-data import (663 spots). Design audits 56c3979, ea4cbc7. Vote RLS fix a9f0602. Android pins fixed 151e881. 0001–0004 live.
- c6d91b1 Android Back exited the app from EVERY screen (JS BackHandler + Stack never ran) → `predictiveBackGestureEnabled: false` in app.json. Verified on new dev build: spot→list→map, swipe-back, Settings→map, bare map exits.
- c6d91b1 Check-in button: "Check in · auto ends 00:43" = real 4 h `expires_at`. Old label used `moveBy` (sign limit capped at 4 h), which mislabelled the auto end.
- Device-verified: map + pins, list view, spot screen verdict, dark mode (map/list/spot).

## State
- `npm test` 27/27; tsc clean; lint 3 warnings, all pre-existing (`no-redeclare` in src/parked.ts, src/queries.ts).
- Emulator `ticked` (pixel_6, API 35) + Metro (`npx expo start --dev-client --port 8082`) left RUNNING. Emulator is in DARK mode (`adb shell cmd uimode night no` to revert).
- Maps Android key still unrestricted (restrict to package + SHA-1 or rotate).

## Next
1. Device checks left: check in → reminder (fake GPS `adb emu geo fix 144.9670 -37.7985`), post w/ photo + location off, report/block, keyboard on post/sign-in. Email OTP sign-in needs the user.
2. Pins overlap badly in CBD at zoom 16 → clustering (or hide at low zoom).
3. Product decisions (ask user): 3 throwaway accounts can hide any spot incl. official; no rate limits on create_spot/photo uploads; orphan photo when post fails after upload; vote errors silent in spot screen.
4. Fix the 3 lint warnings (type + const same name).
5. Re-run `/impeccable audit` (target 20/20). Deploy `web/` to Vercel (ask first). Weekly import cron.

## Gotchas
- Dev APK (current, has the Back fix): https://expo.dev/artifacts/eas/RVOZFscCZFIf2cq3GJCjN0dV6xanM36uqdp7vjOmDM8.apk. Any app.json/native change = new build: `npx eas-cli@latest build --profile development -p android --non-interactive --no-wait`, poll `eas build:view <id> --json`.
- Driving the emulator: uiautomator dump → parse text/content-desc/bounds → `adb shell input tap x y`. Git Bash: `MSYS_NO_PATHCONV=1`, `PYTHONIOENCODING=utf-8`. Open app: `adb reverse tcp:8082 tcp:8082` then `adb shell am start -a android.intent.action.VIEW -d "ticked://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8082"`. List button ~(865,212), first list rows y≈401/632; list needs ~8 s to load after launch.
- Changing an import triggers full reload back to the map; Fast Refresh keeps stale pin icons (force-stop to judge pins).
- `formatUntil(d, d)` = time only (same-day branch).
- Supabase CLI 3.4.0: remote commands need `--remote`. New migration: `npx supabase db push --remote`.
- GateGuard hook blocks first Bash/PowerShell and first Edit/Write per file until you state facts; heredoc file writes are blocked (use Write).
- check.mjs needs PGlite: `npm i --no-save @electric-sql/pglite @electric-sql/pglite-postgis`.
- UPDATE RLS: test the unfiltered form. Never print secrets (`.env.local`; `expo config --json` prints the Maps key).
- EAS uses `npm ci`; `.npmrc` legacy-peer-deps. Never touch `ios/`/`android/`.
- LZ red badge = replica of the real sign (intentional). Design rules: no emoji/gradients; 8 pt grid; 4 font sizes, 2 weights; red only for can't-park; 44 pt+ targets.

## Key files
`src/app/spot/[id].tsx`, `src/app/index.tsx`, `src/features/Map.tsx`, `src/rules.ts`, `src/queries.ts`, `src/features/actions.ts`, `src/app/post.tsx`, `supabase/migrations/*.sql`, `app.json`, `eas.json`
