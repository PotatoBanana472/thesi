# Handoff (2026-12-12)

## Goal
Thesi on branch `design/premium` (PR to main only when user asks). Now: rewards, speed/one-tap, centred "Post a spot". User wants the screen very straightforward, not cluttered.

## Done
- 1debd73 Kerb fullness in app (migration 0013 applied to prod, OTA group 3f63a107). User hasn't checked on phone.
- 72a779e Rounder everywhere (pill buttons/chips/search bar, cards 20, sheet 28). NOT pushed, NOT OTA'd.
- 977eee3 Map declutter (user chose zoom-based): below zoom 17.5 = kerb lines + round dots, no text; from 17.5 = max 3 "~N FREE" labels, best rank then nearest the centre, skipping the outer 10% of the screen. Pin has `rank` (set in index.tsx). Knobs `LABEL_ZOOM`, `MAX_LABELS` in src/features/Map.tsx. Labels/dots now full pills (pillWidth padding 24). Verified on emulator. NOT pushed, NOT OTA'd.

## State
- `npm test` 52 pass; tsc + lint clean. Nothing pushed.

## Next
1. DONE: pushed + OTA group 7bd9bca0 (rounding, declutter, placeholder now "Search"). If user still sees "Search a street or s...", phone is on an old bundle: close/reopen app twice.
3. DONE: rewards line on Menu (5fbbda2, migration 0014 on prod, OTA 99c1d0b3). Full plan + open questions in PLAN.md.
4. Speed + one-tap (react-native-patterns / improve-animations skills). 5. Centre "Post a spot" (mock first).
6. Marketing: Mon 14 Dec Metricool analytics; daily Reddit comments (marketing/reddit-drafts-2026-12-12.md); Play dev account -> fix web/public/llms.txt Play link.

## Gotchas
- OTA: `git show 2078ae8:package.json > package.json`, `npx eas-cli@latest update --channel preview --environment development --platform android --message "..." --non-interactive`, `git checkout package.json`. Output must say runtime bcc1ded9.
- Prod DB: `npx supabase migration list --remote`, `npx supabase db push --remote --yes`.
- Emulator: AVD "ticked" (`$LOCALAPPDATA/Android/Sdk/emulator/emulator.exe -avd ticked`), app package com.pascal.thesi. Metro: `npx expo start --port 8084 --dev-client`, `adb reverse tcp:8084 tcp:8084`, deep link `exp+ticked://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8084`. If the app shows an old bundle or HTTP 500 "runtimeversion:resolve exited 3221225794", a stale Metro is on 8084: kill it and restart. Map labels can take a few seconds to appear after zooming (icons load async).
- Never `git add -A`: exclude brag-output*/, marketing/, .claude/agents/, .claude/skills/, .agents/, agent/, skills-lock.json, module build dirs.
- Push / eas update / prod DB / posting only with user's OK. No attribution lines. No founder name. Map shows ~N per street, never bays.

## Key files
src/features/Map.tsx, src/app/index.tsx, src/geo.ts, src/theme.ts, src/features/SpotSheet.tsx, src/free.ts
