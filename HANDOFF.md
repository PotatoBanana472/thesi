# Handoff (2026-11-29)

## Goal
Melbourne short-stay street parking app **Ticked** (Expo SDK 58 + TS + Supabase Sydney, ref `jbhdlfpgipswmqpeppxt`). Spot = street segment (pin + label + approx_bays + rules). Browse signed out; sign in to post / check in / vote / save / report. Scheme `ticked://`, package `com.pascal.ticked`.

## Done
- v1 screens, data layer, share page `web/api/s.js`, CoM open-data import (663 spots). Design audits 56c3979, ea4cbc7 (15/20). Security fix a9f0602 (0003 vote policy).
- 151e881 First on-device run (Android emulator). Fixed: no pins at all (Glide rejects `;utf8` SVG data URI → base64), pins 1/3 size (Glide sizes from viewBox → scale in viewBox + `<g transform>`), Google info bubble on tap (dropped `title`), no pins on cold start (seed initial bbox), CBD pins off-screen (0004: `spots_in_bbox` orders by distance to bbox centre before `limit 300`).
- 0001–0004 all live. Supabase CLI linked + migration history repaired. 7263105 ignores `supabase/.temp/`.

## State
- `npm test` 27/27; tsc + eslint clean; `node supabase/check.mjs <migrations sorted>` passes.
- Verified on device: map + pins (cold start too), spot sheet, Rules screen, Back from bare map exits.
- Emulator `ticked` (pixel_6, API 35, 1080x2400) and Metro (`npx expo start --dev-client --port 8082`) left RUNNING on purpose.
- Maps Android key still unrestricted (restrict to package + SHA-1 or rotate).

## Next
1. Device checks left: Back from spot sheet / Rules, list view, dark mode, check in → reminder (fake GPS `adb emu geo fix 144.9670 -37.7985`), post w/ photo + location off, report/block, keyboard on post/sign-in. Email OTP sign-in needs the user.
2. Ask user: check-in button says "until Mon 00:17" (4 h auto check-out) next to "Until Mon 07:00" — reads as "move by midnight". Reword or explain.
3. Pins overlap badly in CBD at zoom 16 → clustering (or hide at low zoom).
4. Product decisions (audit, unfixed): 3 throwaway accounts can hide any spot incl. official; no rate limits on create_spot/photo uploads; orphan photo when post fails after upload; vote errors silent in spot screen.
5. Re-run `/impeccable audit` (target 20/20). Deploy `web/` to Vercel (ask first). Weekly import cron.

## Gotchas
- Supabase CLI 3.4.0: remote commands need `--remote` (`--linked` deprecated; without it targets local Docker on 54322). New migration: `npx supabase db push --remote`.
- Driving the emulator: helper `d.sh` was in session scratchpad (may be gone): `adb exec-out screencap -p`, `uiautomator dump` + parse bounds, `input tap`. In Git Bash set `MSYS_NO_PATHCONV=1` for adb paths, `PYTHONIOENCODING=utf-8` (icon glyphs). Open app: `adb reverse tcp:8082 tcp:8082` then `adb shell am start -a android.intent.action.VIEW -d "ticked://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8082"`.
- Dev APK: https://expo.dev/artifacts/eas/xMOkWDXs9pyg8WRFXjRUAHBdoizYW8-_dHvT5iFH2BU.apk. Expo dev "Tools" gear floats over the top-right settings button (dev only).
- Fast Refresh keeps stale pin icons in state; force-stop + relaunch to judge pins.
- LZ red badge = replica of the real red loading-zone sign (intentional), not a status colour.
- GateGuard hook blocks first Bash/PowerShell and first Edit/Write per file until you state facts; then retry.
- check.mjs needs PGlite: `npm i --no-save @electric-sql/pglite @electric-sql/pglite-postgis`.
- UPDATE RLS: test the unfiltered form (WHERE adds SELECT-policy checks that hide holes).
- Never print secrets: `.env.local` holds Supabase secret + Maps key. `expo config --json` prints the Maps key.
- New native module = new EAS dev build. EAS uses `npm ci`; `.npmrc` legacy-peer-deps. Never touch `ios/`/`android/`.
- Design rules: no emoji/gradients; 8 pt grid; 4 font sizes, 2 weights; red only for can't-park; 44 pt+ targets.

## Key files
`src/features/Map.tsx`, `src/app/index.tsx`, `src/queries.ts`, `src/features/actions.ts`, `src/rules.ts`, `src/app/post.tsx`, `supabase/migrations/*.sql`, `supabase/check.mjs`, `app.json`, `eas.json`
