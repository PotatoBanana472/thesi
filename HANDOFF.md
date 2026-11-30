# Handoff (2026-11-30)

## Goal
Melbourne street-parking app **Ticked** (Expo SDK 58 + TS + Supabase Sydney, ref `jbhdlfpgipswmqpeppxt`). Spot = street segment (pin + label + approx_bays + rules). Now: brand direction B ("warm") picked by user, built; polish it.

## Done
- Earlier: v1 screens, data layer, share page, CoM import (663 spots), email sign-in, need-time chips, legend, dark quiet map, rule editor, premium pass (a8bb466), account icon (6e90444).
- Mocked 3 directions (calm / warm / bold): https://claude.ai/artifact/FkXPEELrySJuYPvHX1iXQh. User picked **B**.
- ca416fe Direction B:
  - Nunito font (`@expo-google-fonts/nunito`, loaded in `_layout.tsx`). `theme.family` regular/bold/heavy replaces `weight`; `T` has a `heavy` prop.
  - New tokens `highlight` (sunflower #FFCB47), `onHighlight`, `highlightEdge`. Brighter teal accent. `radius.button` 24 (pill).
  - Primary `Button`, Post spot pill and selected floating `Chip` are yellow with a 3 px darker bottom edge; press = translateY 2.
  - SpotSheet: tinted verdict card "You're good until 15:48" (heavy lg), "Park here" button, friendlier `CHECK_IN_HINT`. Spot page button "Park here · nudge HH:MM".
  - Check-in pushes `/parked?new=1`; parked.tsx `Celebrate` = yellow "Parked! Enjoy your 2h." card, spring pop, fades after 2.6 s, respects Reduce Motion.

- 06d9215 `useLocation`: foreground `watchPositionAsync` (20 m) so sheet distance / walk minutes stay live (verified 350 m -> 1.9 km with sheet open); `locate()` returns a last-known fix if <15 s old and <=50 m instead of blocking on a fresh High fix (root of the check-in spinner: emulator hung until the next `geo fix`).
- 17b97cb Parked! card fold-away now `LayoutAnimation.easeInEaseOut()` (skipped under Reduce Motion); before, page snapped up ~260 px.

## State
- `npm test` 32/32; tsc + lint clean. Not pushed.
- Seen OK on emulator: light + dark map, light + dark spot sheet, loading pill (spinner on full yellow), Parked! card + slide-up (17b97cb), dark Parked page, 150 m refusal.
- NOT yet seen: yellow disabled button (opacity .4); no screen found that shows it idle-disabled.
- Check-in speed after 06d9215 not timed: `uiautomator dump` waits for idle so it can't time animations. Time it on a phone.

## Next
1. Time check-in on a real phone (should be ~network only now).
2. Ask user: confetti burst on Parked! card (skipped)? Countdown 28 pt as in the mock (kept 20 pt next to sign glyph)?
3. Design rules in Gotchas are now loosened (second colour, 3 weights); confirm with user and keep them written down.
4. Haptics (`expo-haptics`, native = new dev build) on chip select, pin tap, check-in.
5. Eyeball on a real phone: dot threshold under a real pinch.
6. Waiting on user: inexact reminder (SCHEDULE_EXACT_ALARM + dev build), 4 h auto check-out shorter than sign limit, 3 throwaway accounts can hide spots, no rate limits, orphan photos, silent vote errors.
7. Later: custom SMTP, Vercel deploy of `web/` (ask first), weekly import cron, restrict Maps key.

## Gotchas
- Open app: Metro on 8082 (`curl localhost:8082/status`); else `npx expo start --dev-client --port 8082`. Then `adb reverse tcp:8082 tcp:8082`, `adb shell am start -a android.intent.action.VIEW -d "ticked://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8082"`. Package `com.pascal.ticked`.
- Light/dark: `adb shell cmd uimode night no|yes` + `am force-stop com.pascal.ticked` + relaunch (theme read once). Pins need ~50 s. Emulator left in night mode, checked in at Lonsdale (check out first to re-test). Emulator clock jumps after pauses: after-hours rules then give 4h. Check-in needs GPS within 150 m: Lonsdale St test spot = `adb emu geo fix 144.9630 -37.8118` (emulator GPS currently there). Parked! card shows ~1-4 s after tap; screencap every 1.5 s to catch it.
- `adb shell input keyevent BACK` on the map exits the app. Screenshot: `adb exec-out screencap -p > file.png`. UI dump: `sh scripts/dev-ui.sh [n]`. GPS: `adb emu geo fix 144.9670 -37.7985`.
- Fonts: one family per weight (Android ignores fontWeight on custom fonts). Keys in `useFonts` must match `theme.family`. Import per-weight subpaths (`@expo-google-fonts/nunito/700Bold`) so only 3 ttfs bundle. Map pin SVG labels stay system font.
- React Compiler lint rejects `useRef(...).current` read in render; hold `Animated.Value` in `useState(() => ...)`.
- Yellow `highlight` is never a pin colour; pins keep meaning (green long, amber short, red can't park).
- `verdictText` (rules.ts, tested) still returns "Until HH:MM"; the "You're good" wording is added in SpotSheet only.
- Pin SVGs render through Android Glide: no blur filters; scale lives in viewBox.
- `Chip` used in 9 places; map-chip styles go through `floating`.
- SECURITY: never print `.env.local`, `expo config --json`, or the Management API token.
- app.json/native change = new dev build: `npx eas-cli@latest build --profile development -p android --non-interactive --no-wait`. Never touch `ios/`/`android/`.
- GateGuard hook: state facts (importers, affected API, user's verbatim instruction) before first Bash/Edit per file; first edit often rejected anyway, just retry.
- Design rules (B loosened): no emoji/gradients; 8 pt grid; 4 sizes; weights regular/bold + heavy for countdowns/celebration; red only for can't-park; 44 pt+ targets; 24 h clock.

## Key files
`src/theme.ts`, `src/ui/index.tsx`, `src/app/_layout.tsx`, `src/features/SpotSheet.tsx`, `src/app/parked.tsx`, `src/app/index.tsx`, `src/app/spot/[id].tsx`, `src/rules.ts`
