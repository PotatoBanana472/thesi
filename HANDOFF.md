# Handoff (2026-11-29)

## Goal
Melbourne short-stay street parking app **Ticked** (Expo SDK 58 + TS + Supabase Sydney, ref `jbhdlfpgipswmqpeppxt`). Spot = street segment (pin + label + approx_bays + rules). Browse signed out; sign in to post / check in / vote / save / report. Scheme `ticked://`, package `com.pascal.ticked`.

## Done
- Earlier: v1 screens, data layer, share page `web/api/s.js`, CoM import (663 spots), Android Back fix + check-in label c6d91b1.
- 6881f36 lint 0 warnings (zod schemas renamed `*Schema`). eea1221 code field accepts 6-10 digits (project sends 8).
- d54430f Map declutter: overlapping pills fold into one with "+N"; selected, then parkable, win. Zoom in reveals. Device-verified.
- a16b330 + 306130f Sign-in by email LINK: `useAuthLink` (root layout) parses `ticked://#access_token…` → `setSession`; expired link → alert. Device-verified both paths.
- Supabase auth `site_url` = `ticked://` (was localhost:3000), set via Management API.

## State
- `npm test` 29/29; tsc + lint clean. Tree clean after the handoff commit.
- Emulator `ticked` (pixel_6, API 35, DARK mode) + Metro on 8082 left RUNNING. Test account `<test account>` is SIGNED IN on the emulator.
- Maps Android key still unrestricted.

## Next
1. Device checks (user approved, start here): check in → move-car reminder (fake GPS `adb emu geo fix 144.9670 -37.7985`), post with photo + location off, report/block, keyboard on post screen.
2. Product decisions (ask user): 3 throwaway accounts can hide any spot incl. official; no rate limits on create_spot/photo uploads; orphan photo when post fails after upload; vote errors silent on spot screen.
3. Custom SMTP (Resend/Gmail app password) when user is ready: unlocks templates (add `{{ .Token }}`) and lifts the 2 emails/hour cap. Link only works on the phone with the app until then.
4. Re-run `/impeccable audit`. Deploy `web/` to Vercel (ask first). Weekly import cron. Restrict Maps key.

## Gotchas
- Sign in without email: `node scripts/dev-signin-link.mjs .env.local <email>` prints a magic link (SECRET, pipe it, don't echo) → `adb shell am start -a android.intent.action.VIEW -d "\"$L\""`. Chrome may show first-run: tap "Use without an account" (540,2092).
- Free tier: email templates can't be edited (API returns `entitlement_required`) until custom SMTP. Built-in email: 2/hour for the whole project.
- Management API token: Supabase CLI's Windows credential entry (CredRead); `npx supabase projects list` confirms login. Never print it.
- UI dump: `sh scripts/dev-ui.sh [n]` → text | content-desc | bounds. Settings button: tap (980,168) (dev "Tools" bubble sits at 980,212).
- Open app: `adb reverse tcp:8082 tcp:8082` then `adb shell am start -a android.intent.action.VIEW -d "ticked://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8082"`. After a Fast Refresh, Back on a restored modal can exit: `am force-stop com.pascal.ticked` + relaunch.
- Any app.json/native change = new dev build: `npx eas-cli@latest build --profile development -p android --non-interactive --no-wait`.
- GateGuard hook: state facts before first Bash/Edit/Write per file; heredoc writes blocked; eslint.config.js edits blocked.
- Supabase CLI 3.4.0: `--remote` for remote; migrations `npx supabase db push --remote`. Never print `.env.local` or `expo config --json`.
- Design rules: no emoji/gradients; 8 pt grid; 4 font sizes, 2 weights; red only for can't-park; 44 pt+ targets. Never touch `ios/`/`android/`.

## Key files
`src/app/index.tsx`, `src/features/Map.tsx`, `src/geo.ts`, `src/features/actions.ts`, `src/authLink.ts`, `src/app/sign-in.tsx`, `src/app/post.tsx`, `src/app/parked.tsx`, `src/rules.ts`, `src/queries.ts`, `supabase/migrations/*.sql`
