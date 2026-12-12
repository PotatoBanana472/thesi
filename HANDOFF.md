# Handoff (2026-12-12)

## Goal
Thesi on branch `design/premium` (PR to main only when user asks). Make drivers' lives easier; screen straightforward, not cluttered. Melbourne first, Android first (iOS after), small non-intrusive ads later.

## Done
- e81e5de "Pay with <app>" button on spot detail + Parked (src/features/actions.ts PAY_STORE; CellOPark/PayByPhone Android ids unverified -> Play search).
- 1a79c1a Live CBD sensor counts: migration 0015 on prod (official_sensors, pg_cron `refresh-sensors` every 5 min via pg_net, spot_card `sensors`), `npm run import:com` mapped 4,284 sensors. App: sensors beat stays and older reports (src/free.ts), sheet says "COUNCIL SENSORS".
- Verified: cron + fetch work (status 200, all 4,284 filled). Council feed itself was stale (last 08:41 UTC) so 45-min guard hid it; check again that `fresh` > 0 when feed resumes.
- research/driver-needs.md: driver pain points (Reddit 403'd, Facebook not searched; based on ~25 web searches).
- PLAN.md: questions, answers, rewards research + proposal, blockers, features.

## State
- `npm test` 53 pass; tsc + lint clean.
- e81e5de + 1a79c1a NOT pushed, NOT OTA'd. Waiting on user's OK.

## Next
1. Ask user: push + OTA Pay-with + sensors.
2. Present rewards proposal from PLAN.md (count only confirmed posts; push "2 drivers confirmed your spot"; 7 days ad-free per confirmed post once ads ship; levels Spotter 1 / Regular 10 / Local 50). Build only after OK.
3. Research top wins (research/driver-needs.md): plain-English "right now" verdict per street from rules; clearway/tow-away warning notification via park timer; source + "updated X min ago" on every count; fee note on Pay-with; "free after X / free Sunday" filter + nearest-free button.
4. Play account type advice (personal = 12 testers x 14 days; organisation exempt but needs D-U-N-S).
5. When ads ship: update PRODUCT.md ("no ads", "no rewards") and settings Disclaimer "free, with no ads".
6. Speed/one-tap; centre "Post a spot" (mock first); marketing (Mon 14 Dec Metricool analytics, marketing/beta-recruitment.md).

## Gotchas
- Sensor status: `npx supabase db query --remote --read-only "select count(*) filter (where updated_at > now()-interval '45 minutes') from official_sensors"`. Non-read-only queries need user consent (`--yes`).
- New tables need explicit grants (service_role) in this project.
- OTA: `git show 2078ae8:package.json > package.json`, `set -a && . ./.env.local && set +a && npx eas-cli@latest update --channel preview --environment development --platform android --message "..." --non-interactive`, `git checkout package.json`. Output must say runtime bcc1ded9. Without the .env.local export the OTA crashes and silently rolls back to the old embedded bundle. Stash the PostHog files first.
- Prod DB: `npx supabase migration list --remote`, `npx supabase db push --remote --yes`.
- Emulator: AVD "ticked", package com.pascal.thesi, Metro `npx expo start --port 8084 --dev-client` + `adb reverse tcp:8084 tcp:8084`. Stale Metro on 8084 -> old bundle / HTTP 500: kill and restart.
- Never `git add -A`: exclude brag-output*/, marketing/, .claude/agents/, .claude/skills/, .agents/, agent/, skills-lock.json, module build dirs.
- Push / eas update / prod DB / posting only with user's OK. No attribution lines. No founder name. Map shows ~N per street, never bays.

## Key files
PLAN.md, research/driver-needs.md, supabase/migrations/0015_live_sensors.sql, src/free.ts, src/features/actions.ts, src/app/parked.tsx, src/app/spot/[id].tsx, scripts/import-com.ts
