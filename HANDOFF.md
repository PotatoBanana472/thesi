# Handoff (2026-11-28)

## Goal
Melbourne short-stay street parking app (Expo SDK 58 + TS + Supabase). Spot = street segment (pin + label + approx_bays). Browse signed out; sign in to post / check in / vote / save / report. v1: map, post spot (sign photo + structured rules), check in/out (auto-release 4 h), move-car reminder, saved, where-I-parked (device only), share link (Vercel page), confirm/flag, disclaimer + report + block.

## Done
- 710dc78..e5efe3e: `rules.ts` (evaluate, formatRule, stayLabel, duration, reminderAt), `holidays.ts`, `supabase.ts`, `theme.ts`, `queries.ts` (all hooks/mutations), `parked.ts`, `hooks/useLocation.ts`, `hooks/useNotifications.ts`, `ui/index.tsx` (T, Button, SignGlyph, RuleRow), migration 0001.
- 10db03c:
  - `rules.ts` + `verdictText(v)` → {head "Until 15:40"/"Clearway", sub "1h52 · 2P limit"}, `moveBy(v, expiresAt)`, `confirmedLabel(at)`. `geo.ts`: `distanceM`, `distanceLabel`, `walkMin`, `bboxOf(center, latΔ, lngΔ)`. Tests for all.
  - `hooks/useNow.ts` (ticking Date). `features/Map.tsx`: `<Map ref pins center zoom showUser onPinPress onRegion(bbox,center) onPress />`, `MapHandle.moveTo(c, zoom)`, `MELBOURNE`. iOS = Apple annotations (text+colour); Android = plain markers with title; web = text fallback.
  - `features/actions.ts`: `errorText`, `useRequireAuth()` (pushes /sign-in), `signInWithApple`, `sendEmailCode`/`verifyEmailCode` (Supabase OTP, 6-digit), `signOut`, `deleteAccount(uid)`, `checkInUntil(ci, rules)`, `useCheckInFlow()` {run(spot), busy, error} (locate → check_in RPC → setParked → reminder), `useCheckOutFlow()` (checkout + cancel reminder + clearParked), `takePhoto()`, `uploadSignPhoto(uri, uid)` → path.
  - `ui/index.tsx` + `DISCLAIMER`, `Disclaimer`, `IconButton` (text glyphs ‹ ✕ ≡ ◎; no icon lib installed), `Header({onBack, close, title, right})` (safe-area top), `Card`, `Chip`, `StateView({loading,error,onRetry,empty})`.
- Design canvas v7 APPROVED: https://claude.ai/artifact/XrQZXs3u3FAK4uP9asxEP3 (screens: project/Main, Spot, Post, Parked .dc.html). Summary below is enough to build from.

## State
- `npm test` 22/22, `npx tsc --noEmit` clean. `npx expo lint` never run. `src/app/` EMPTY; app never run on a device.

## Next
1. `src/app/_layout.tsx`: QueryClientProvider (staleTime 30 s, retry 1), call `setupNotifications()` once, `useNotificationTaps()`, `<Stack headerShown:false contentStyle bg>`, modal for post/sign-in/report, StatusBar dark.
2. `index.tsx` map: top search field (Location.geocodeAsync `${q}, Melbourne VIC` → moveTo) + ≡ to settings; pins from `useSpots(bbox)`: label `pinLabel` (+" · full" if occupied>=approx_bays), colour `pinColor(mins|null, full)` (metered no-limit → 60 = white), selected = accent; "Post spot" pill + ◎ locate FAB above sheet; sheet (`features/SpotSheet.tsx`): glyph, "Until 15:40" 20pt accentInk, label, "~6 bays · 2 checked in · 180 m", Rules (secondary, flex 1) + Check in (primary, flex 2, disabled if can't park), Disclaimer. "Parked · 1h52 left" chip when `useMyCheckIn` → /parked. Routes: `router.push({pathname:'/spot/[id]', params:{id}})`.
3. `spot/[id]`: Header + Share (EXPO_PUBLIC_SHARE_BASE_URL+id, hide if unset); title 20 + "~N bays · N checked in now"; tint hero "If you park now" / verdictText head 28 / sub; card "Rules on the sign" + confirmedLabel + 48x56 sign thumb (tap → full image Modal); RuleRow list (active = limitedBy); chips "Still right · N" / "Outdated · N" (useVote) + Report link; bottom bar Save (useToggleSave) + "Check in · until X"; if already checked in here → go to /parked.
4. `parked`: hero "Checked in · label", "1h 52m left", "Move by 15:40", progress bar; reminder toggle "HH:MM, 10 min before" (needs new `hasMoveCarReminder()` in useNotifications; schedule/cancel); car photo card (takePhoto → setParkedPhoto) "Saved on this phone only · 13:48"; "Walk back · N min" (Linking maps walking URL); Check out; "Auto check-out after 4 h."; empty state if not checked in (still show parked card if `useParked`).
5. `post`: sign photo tile + map tile "Move pin" (expand map, onPress sets pin; default = current location); label input (3–120), bays stepper 1–50; rules list with Edit + "+ Add a rule" (`features/RuleEditor.tsx`: type chips, day toggles, HH:MM start/end, Anytime, max stay presets, public hols switch; validate with RuleSchema, 1–10 rules); Post → uploadSignPhoto → useCreateSpot → router.replace spot. Footer "Others will see this. Copy the sign exactly."
6. `saved`, `settings` (Where I parked, Saved, sign in/out, delete account w/ confirm, disclaimer), `sign-in` (Apple button iOS + email code), `report` (params spotId/userId; reason list; details; also Block poster).
7. `web/` share page; then tsc, `npx expo lint`, test; commit.

## Gotchas
- GateGuard hook blocks each first Write/Edit/Bash per file until you state importers, API, data schema, and the user's verbatim instruction; then retry. Send independent writes together, state facts once, resend.
- Bash heredocs blocked by a hook; use Write/Edit.
- Fetch docs.expo.dev/versions/v58.0.0 before new Expo APIs (AGENTS.md). expo-maps: AppleMaps needs iOS 17, `onAnnotationClick` iOS 18; Google markers can't be coloured without an icon.
- Typed routes: `.expo/types` not generated yet; run `npx expo start` once to generate, then fix route typos.
- `npx expo install` ERESOLVEs if react-dom drifts from react 19.3.0. `queries.ts` imports supabase, so can't run under `node --test`; keep pure logic separate, import its types with `import type`. New tests go in the `test` script explicitly.
- Evaluate the verdict at check-in time (`checkInUntil`), not now, or the limit slides.
- Never touch `ios/`/`android/`; use EAS. Postgres: revoke function execution from `public, anon`. DB check: `node supabase/check.mjs supabase/migrations/0001_init.sql`.
- Design rules: no emoji/gradients/celebrations; 8 pt grid; 4 font sizes, 2 weights; tabular digits; red only for no stopping/clearway/can't-park; 44 pt+ targets; thumb-zone actions; loading/error/empty states.

## Key files
`src/features/actions.ts`, `src/features/Map.tsx`, `src/ui/index.tsx`, `src/queries.ts`, `src/rules.ts`, `src/theme.ts`, `src/parked.ts`, `src/hooks/useNotifications.ts`
