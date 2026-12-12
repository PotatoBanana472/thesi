# Handoff (2026-12-12)

## Goal
Thesi on branch `design/premium` (PR to main only when user asks). Now: declutter the map, then rewards, speed/one-tap, centred "Post a spot".

## Done
- 1debd73 Kerb fullness in app: sheet one-tap "Here now? [Spaces free] [Full]" (car parks 4 levels), report beats stay count, "2 DRIVERS · 5 MIN AGO" line. Migration 0013 APPLIED to prod. OTA group 3f63a107 (runtime bcc1ded9). User hasn't checked on phone.
- 72a779e Rounder everywhere (user: "too sharp"): theme radius now chip/button/pill 999, control 16, card 20, sheet 28, plate 6, thumb 8. Floating chrome uses `[shared.edge, s.x]` order so s.x's radius wins. Verified on emulator. NOT pushed, NOT OTA'd.

## State
- `npm test` 52 pass; tsc + lint clean. Nothing pushed this session.

## Next
1. Map clutter (user agreed it's cluttered, ~25 "~N FREE" labels on screen). Proposed, not yet confirmed by user: zoomed out = painted kerb lines only, no text; zoomed in (few blocks) or after picking a duration = "~N" labels, ideally only ~5 nearest/best. Don't hide everything until a duration is picked (kills at-a-glance value, adds a tap). Confirm, then build in src/app/index.tsx + src/features/Map.tsx.
2. Map "~N FREE" labels are still sharp boxes (map markers): round them too.
3. Search bar "overflowing": couldn't reproduce on emulator (411 dp wide, font 1.0 and 1.3 fit). Ask user for a phone screenshot.
4. OTA the rounding (+ map work) after user OK, recipe below.
5. Rewards: propose profile "Your reports: 12 · 8 confirmed by other drivers" (confirmed = someone agreed); confirm shape first.
6. Speed + one-tap (react-native-patterns / improve-animations skills). 7. Centre "Post a spot" (mock first).
8. Marketing: Mon 14 Dec Metricool analytics; daily Reddit comments (marketing/reddit-drafts-2026-12-12.md); Play dev account -> fix web/public/llms.txt Play link.

## Gotchas
- OTA: `git show 2078ae8:package.json > package.json`, `npx eas-cli@latest update --channel preview --environment development --platform android --message "..." --non-interactive`, `git checkout package.json`. Output must say runtime bcc1ded9.
- Prod DB: `npx supabase migration list --remote`, `npx supabase db push --remote --yes` (default target is local Docker, not running).
- Emulator: AVD "ticked" (`$LOCALAPPDATA/Android/Sdk/emulator/emulator.exe -avd ticked`). Ports 8081-8083 taken by other Metros: `npx expo start --port 8084 --dev-client`, `adb reverse tcp:8084 tcp:8084`, deep link `exp+ticked://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8084`. First load ~40 s.
- Never `git add -A`: exclude brag-output*/, marketing/, .claude/agents/, .claude/skills/, .agents/, agent/, skills-lock.json, module build dirs.
- Push / eas update / prod DB / posting only with user's OK. No attribution lines. No founder name. Map shows ~N per street, never bays.

## Key files
src/theme.ts, src/app/index.tsx, src/features/Map.tsx, src/features/SpotSheet.tsx, src/free.ts
