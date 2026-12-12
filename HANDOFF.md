# Handoff (2026-12-12)

## Goal
Thesi on branch `design/premium` (pushed to origin; PR to main only when user asks). Now: drivers report kerb fullness without logging a park, others agree with one tap; then rewards, speed/one-tap flows, centred "Post a spot" button.

## Done
- 7d01bd3 Restyle to match the POV reel (per-bay capacity cells, flat sheet top rule, white sign plate). OTA live on preview/android, runtime bcc1ded9, group 84abdaad. User hasn't checked it on a phone.
- Next commit (this handoff): supabase/migrations/0013_kerb_fullness.sql + supabase/check.mjs. Kerbs can be reported (200 m, lasts 30 min; car parks 500 m / 2 h). spot_card.fullness gains `n` = distinct drivers with the same level since the last different level. NOT applied to prod DB.

## State
- `npm test` 51 pass; `node supabase/check.mjs supabase/migrations/*.sql` passes; tsc clean.

## Next
1. DONE 1debd73: kerb fullness in app + 0013 on prod + OTA group 3f63a107 (runtime bcc1ded9). User to check on phone.
3. Rewards (user asked): propose the minimal version first, e.g. profile "Your reports: 12 · 8 confirmed by other drivers" (confirmed = someone agreed). Confirm the shape with user before building.
4. Speed + one-tap (user asked "run the appropriate skills"): load react-native-patterns / improve-animations, measure slow paths, cut taps in main flows.
5. Centre "Post a spot" as the main button on the map (user idea). Mock it up / screenshot before changing.
6. Marketing: Mon 14 Dec Metricool analytics (carousel vs quiz reel); daily Reddit comments (marketing/reddit-drafts-2026-12-12.md, user posts); Play dev account (user) -> tester posts + fix web/public/llms.txt Play link.

## Gotchas
- OTA must match the installed build's runtime bcc1ded9: `git show 2078ae8:package.json > package.json`, `npx eas-cli@latest update --channel preview --environment development --platform android --message "..." --non-interactive`, then `git checkout package.json`. Check output says bcc1ded9. (EAS `preview` env has a different Maps key → wrong fingerprint.)
- check.mjs: users A and spots id/id2 are blocked/hidden by mid-script; new tests use C/B and a fresh spot.
- Emulator: AVD "ticked", dev client deep link `exp+ticked://expo-development-client/?url=...`. User's own Metro may run on 8081 with a broken manifest; start yours on 8083 + `adb reverse`.
- Never `git add -A`: exclude brag-output*/, marketing/, .claude/agents/, .claude/skills/, .agents/, agent/, skills-lock.json, module build dirs.
- Push / eas update / commits / prod DB / posting only with user's OK. No attribution lines. No founder name. Map shows ~N per street, never bays.

## Key files
supabase/migrations/0013_kerb_fullness.sql, src/free.ts, src/queries.ts, src/features/SpotSheet.tsx, src/app/spot/[id].tsx
