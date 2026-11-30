# Handoff (2026-11-30)

## Goal
Melbourne street-parking app **Ticked** (Expo SDK 58 + TS + Supabase Sydney, ref `jbhdlfpgipswmqpeppxt`). Spot = street segment (pin + label + approx_bays + rules). Brand direction B ("warm"), polishing.

## Done
- Earlier: v1 screens, data layer, share page, CoM import (663 spots), email sign-in, need-time chips, legend, dark map, rule editor, Direction B (ca416fe, 17b97cb), live `useLocation` (06d9215).
- f1fe17f haptics: `src/haptics.ts` (Android `performAndroidHapticsAsync`, iOS Taptic). Tick on every `Chip` press + pin tap; confirm/reject in `useCheckInFlow` (covers map sheet + spot page).
- 247edc5 dark map chrome: tokens `float`/`floatEdge` (search bar, map chips, locate button: `#2A2E32` + `#474C51` 1 px edge in dark; light unchanged) and `parked`/`onParked` (Parked pill solid accent `#0F8F8A` + `#041413` ink in dark so it doesn't read as a pin).
- Design rules (Gotchas, last line) confirmed by user 2026-11-30.
- f31d604 "Free" map chip (one chip, not Free/Paid: user said six pills was too many). Dims pins with an active meter or can't-park; `matches()` in `index.tsx`.
- Driver-reported meter price, stored **per spot** (user's choice: the weekly import deletes/re-inserts official rules, and rules can't be edited after posting). Migration `0007_reported_price.sql` PUSHED to prod: `spots.price_cents_per_hour` (0..2000) + `price_reported_at`, in `spot_card`; RPC `report_price(spot, cents)` (active user, metered + active spot, not blocked). UI: `PriceCard` on spot page (metered only), "$X/h reported by drivers" in SpotSheet meta. `parsePrice`/`formatPrice` in rules.ts. DB checks in `check.mjs`. Save path NOT tried on prod data on purpose (no fake price on a real spot).

## State
- `npm test` 33/33; tsc + lint clean; `node supabase/check.mjs supabase/migrations/*.sql` passes. Not pushed.
- EAS dev build with expo-haptics started (df20d751-62c6-4dab-b2bb-da9ded34d62a); not installed anywhere yet. Old emulator build still runs the JS fine.
- Haptics not felt yet (emulator has none).

## Next
1. Maybe: check whether CoM open data publishes meter rates to seed `price_cents_per_hour` (unverified).
2. First real price report: try it on a phone and check it shows on the map sheet.
3. Install the new dev build on a real phone: feel haptics, time check-in, pin-label threshold under a real pinch.
4. Waiting on user: inexact reminder (SCHEDULE_EXACT_ALARM + dev build), 4 h auto check-out shorter than sign limit, 3 throwaway accounts can hide spots, no rate limits, orphan photos, silent vote errors.
5. Later: custom SMTP, Vercel deploy of `web/` (ask first), weekly import cron, restrict Maps key.

## Gotchas
- Open app: Metro on 8082 (`curl localhost:8082/status`); else `npx expo start --dev-client --port 8082`. Then `adb reverse tcp:8082 tcp:8082`, `adb shell am start -a android.intent.action.VIEW -d "ticked://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8082"`. Package `com.pascal.ticked`.
- Theme: `adb shell cmd uimode night no|yes` + `am force-stop` + relaunch. Pins need ~50 s. Emulator: night mode, CHECKED IN at Lonsdale (check out to re-test).
- Emulator GPS only updates on `adb emu geo fix <lng> <lat>`; Lonsdale test spot `144.9630 -37.8118`. Emulator clock jumps after pauses.
- `input keyevent BACK` on map exits app. Screenshot `adb exec-out screencap -p > f.png`. UI dump `sh scripts/dev-ui.sh [n]`. Gear icon top-right on map = dev client button, not ours.
- Fonts: one family per weight; `useFonts` keys match `theme.family`. Pin SVG labels stay system font; no blur filters.
- React Compiler lint rejects `useRef().current` in render; hold `Animated.Value` in `useState(() => ...)`.
- Yellow `highlight` is never a pin colour. `verdictText` returns "Until HH:MM"; "You're good" added in SpotSheet only.
- Map chrome colours come from `float`/`floatEdge` tokens, not `surface`.
- SECURITY: never print `.env.local`, `expo config --json`, or the Management API token.
- app.json/native change = new dev build: `npx eas-cli@latest build --profile development -p android --non-interactive --no-wait`. Never touch `ios/`/`android/`.
- DB checks need PGlite, not in package.json: `npm i --no-save @electric-sql/pglite @electric-sql/pglite-postgis`. Migrations: `npx supabase db push --remote --dry-run`, then `--remote --yes` (without `--remote` it targets a local Docker stack that isn't running).
- `ticked://spot/<id>` deep link doesn't navigate; tap a pin instead.
- GateGuard hook: state facts (importers, affected API, user's verbatim instruction) before first Bash/Edit per file; just retry.
- Design rules (B, confirmed): no emoji/gradients; 8 pt grid; 4 sizes; weights regular/bold + heavy for countdowns/celebration; red only for can't-park; 44 pt+ targets; 24 h clock.

## Key files
`src/theme.ts`, `src/ui/index.tsx`, `src/app/index.tsx`, `src/rules.ts`, `src/features/RuleEditor.tsx`, `src/features/SpotSheet.tsx`, `src/features/actions.ts`, `src/haptics.ts`
