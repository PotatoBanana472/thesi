# Handoff (2026-12-11)

## Goal
Thesi redesign + UX on branch `design/premium` (local, NOT pushed; PR to main only when user asks). Go Australia-wide via council data. Marketing: SEO/AEO/UGC + beta reels.

## Done
- b329b96 Map zoom lag: fetch bbox snaps to a power-of-2 grid (geo.ts bboxOf, so small pans hit the cache; a CBD view was 300 spots / 274 KB per refetch), kerbs solid below zoom 17 (`DASH_ZOOM`, ~1,300 -> ~400 native polylines), Android markers memoized. Not verified on phone, not OTA'd.
- 5f4109d + 9310872 SEO/AEO: `npm run build:seo` (scripts/build-seo.ts + test) writes web/public/: 9 Melbourne suburb pages (FAQ + Breadcrumb JSON-LD, street table), /parking/ index, sitemap.xml, robots.txt, llms.txt. Suburbs = CoM CLUE small-area polygons; Gold Coast = label after comma.
- DEPLOYED: Vercel project `thesi` (team pascal24), https://thesi-umber.vercel.app (thesi.vercel.app was taken). Env SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY set (production). Share route /s/:id works.
- marketing/ugc-plan.md (untracked, like all of marketing/): sign-of-the-week, review/share prompt after ticket-free park, faceless tester-clip brief.

## State
- `npm test` 48 pass; tsc + lint clean.
- Gold Coast real import (`npm run import:gc`, user OK'd earlier) still not run -> no GC pages yet.

## Next
1. A done; B still open: review freepark.au and list what to borrow (arriving + how long search, amber "too short", outlined vs filled plates).
2. User: Google Search Console, submit https://thesi-umber.vercel.app/sitemap.xml.
3. Set EXPO_PUBLIC_SHARE_BASE_URL=https://thesi-umber.vercel.app (blank in .env.local and probably EAS env): app share links go nowhere until then. Ask before changing EAS env.
4. OTA the map lag fix (user OK) using the fingerprint trick below; user checks zoom 16 solid kerbs on phone.
5. Run GC import, then `npm run build:seo` + `cd web && npx vercel@latest deploy --prod --yes --scope pascal24`, commit web/public.
6. UGC item 2 (in-app review/share prompt): needs user go.
7. Brisbane importer; Play title national; Metricool drafts (see marketing notes); PR design/premium -> main (ask).

## Gotchas
- Never `git add -A`: exclude brag-output*/, marketing/, .claude/agents/, .claude/skills/, .agents/, agent/, skills-lock.json, module build dirs.
- Fingerprint INCLUDES package.json scripts (build:seo added). For an OTA: `git show 2078ae8:package.json > package.json`, check the TOP-LEVEL `hash` of `npx expo-updates fingerprint:generate --platform android` = bcc1ded9 (the first "hash" in the JSON is a source's, not the fingerprint), publish, `git checkout package.json`.
- OTA: `export GOOGLE_MAPS_ANDROID_KEY="$(grep -E '^GOOGLE_MAPS_ANDROID_KEY=' .env.local | cut -d= -f2- | tr -d '\r"')" && npx eas-cli@latest update --channel preview --environment preview --platform android --message "..." --non-interactive`. Never print the key.
- spots_in_bbox caps at 300 nearest the bbox centre; build-seo quarters tiles until under the cap.
- build-seo SITE_URL defaults to thesi-umber; GC pages need "Street, Suburb" labels. Suburbs with <5 spots get no page.
- expo-maps Android: any new markers array rebuilds every MarkerState; polylines are unkeyed. Keep both props memoized.
- Vercel CLI is logged in; web/ is linked (web/.vercel ignored).
- Push / eas update / commits / prod DB / deploys only with the user's OK. No founder name. No attribution lines. Map shows ~N per street, never bays.

## Key files
src/features/Map.tsx, src/geo.ts, src/app/index.tsx, scripts/build-seo.ts, web/, marketing/ugc-plan.md, scripts/import-gc.ts
