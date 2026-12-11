# Handoff (2026-12-11)

## Goal
Thesi redesign + UX on branch `design/premium` (local, NOT pushed; PR to main only when user asks). Now also: go Australia-wide by importing more councils' parking data. Beta marketing in parallel.

## NEXT (user asked, 11 Dec)
- A. Map lags when zooming in/out: profile src/app/index.tsx (states recomputed per region change? pins/kerb lines re-render, onRegion setState on every frame).
- B. Go through freepark.au (whole site: map, free-parking suburb pages, guides) and list what Thesi can borrow (SEO suburb pages, 'arriving + how long' search, amber 'too short', outlined vs filled plates by verification).

## Done
- 2078ae8 React Compiler OFF: it changed the runtime fingerprint (bcc1ded9 -> 5b4dbc61). OTA group 4af176ff (runtime bcc1ded9) = everything up to 2078ae8, incl. end-of-stay message. Turn compiler back on with the next real preview build.
- dcf9556 Gold Coast importer `scripts/import-gc.ts` (+ test, `npm run import:gc -- --dry-run`: 14.8k bays -> 854 spots, 434 kerb lines, 89% of bays read) and migration 0011: `import_official(p_spots, p_source)` only removes that source's spots (before, any import removed every other council's spots). import-com passes 'com'.
- Council data research: usable = Gold Coast ParkingBays (ArcGIS, CC BY 3.0, bay polygons + PARKING_TYPE/DESCRIPTION), Brisbane `parking-sign-locations` (Opendatasoft like CoM, CC BY 4.0, 52k sign POINTS, no bay counts), Perth PS_AST_PARKINGBAYSEXPLODED_PV (8.7k, mostly paid CBD). Not usable: Sydney (permits/rates only), NSW kerbside API (Campbelltown occupancy), Adelaide (CSV link returns DB permission error), Canberra (2019), Hobart, Yarra/Port Phillip/Manningham(2006).
- Reddit marketing research given in chat (store-first ASO, keyword title w/o city, TikTok commenting, comparison posts, review prompt after success).

## State
- tsc, lint, `npm test` (45) pass. Nothing verified on a phone.
- Migration 0011 NOT applied to prod. Until it is, `npm run import:com` (non-dry) fails with an RPC error (safe, no data change).

## Next
1. Gold Coast import: 0011 APPLIED to prod. QLD region (3945f70) + GC credit (c0c6357, licence is CC BY 3.0 per layer metadata) shipped as OTA group 989b6916 (runtime bcc1ded9, 11 Dec). Left: the real import `npm run import:gc` (user OK), then verify on phone.
2. Then Brisbane importer (signs -> spread along kerb to next sign; rougher counts).
3. DONE b453d84: empty-map copy "No spots here yet. Zoom out, or be the first to add one."
4. Marketing: Play title national ("Thesi: Free Street Parking"), posts Melbourne-focused until more cities. User decides; offered to draft listing text + TikTok search terms.
5. User phone checks: Wrong? link, offline, end-of-stay message, Undo, sign line, dashed kerbs.
6. Metricool: 16 Dec Founding Tester reel still DRAFT (user un-drafts); stray untitled draft 11 Dec 09:26 can go. Beta link works for strangers only if tester list is a Google Group (user to confirm). Reel marketing/reels/note/thesi-note-v1.mp4 awaits review.
7. Later: filter icon colour, stacked plates as clusters, system theme; PR design/premium -> main (ask).

## Competitors (agent-reach, 11 Dec)
- freepark.au: near-identical (Melbourne indie, plates, photo-verified spots, council data VIC+Brisbane+GC+Sydney+Perth+OSM car parks, web). Says it ignores public holidays: Thesi handles them.
- Pinloco (tips for leaving spots), Premo (council kerb SaaS + driver map), rangrdangr.com (sign guides, SEO).

## Gotchas
- Never `git add -A`: exclude brag-output*/, marketing/, .claude/agents/, .claude/skills/, .agents/, agent/, skills-lock.json, module build dirs.
- Fingerprint INCLUDES package.json scripts: test (env-file) + import:gc scripts changed it to 1bfa3c09. For an OTA: `git show 2078ae8:package.json > package.json`, check hash = bcc1ded9, publish, `git checkout package.json`. At next native build, consider fingerprint.config.js sourceSkips PackageJsonScriptsAll.
- Fingerprint check: `npx expo-updates fingerprint:generate --platform android` (compare hash with the build's runtime) before any OTA that touches app.json/native config.
- OTA: `export GOOGLE_MAPS_ANDROID_KEY="$(grep -E '^GOOGLE_MAPS_ANDROID_KEY=' .env.local | cut -d= -f2- | tr -d '\r"')" && npx eas-cli@latest update --channel preview --environment preview --platform android --message "..." --non-interactive`. Never print the key.
- Reddit: `opencli reddit search` is 403-blocked; `opencli reddit subreddit NAME --sort top --time year --limit 100 --window background -f json` and `opencli reddit read ID --limit 8 --depth 1 -f json --window background` work (run from scratchpad). Python reading them: `sys.stdout.reconfigure(encoding='utf-8')` (-I ignores PYTHONIOENCODING).
- ArcGIS layers: maxRecordCount 2000, page with resultOffset; `outSR=4326&f=geojson`.
- Check-out invalidates the checkin query, so `active` goes null right after (see `done` in parked.tsx).
- Push / eas update / commits / prod DB only with the user's OK. No founder name. No attribution lines. Map shows ~N per street, never bays.

## Key files
scripts/import-gc.ts, scripts/import-com.ts, supabase/migrations/0011_import_per_source.sql, src/rules.ts, src/holidays.ts, src/app/settings.tsx, app.json, HANDOFF.md
