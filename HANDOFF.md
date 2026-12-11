# Handoff (2026-12-11)

## Goal
Thesi redesign + UX on branch `design/premium` (local, NOT pushed; PR to main only when user asks). Go Australia-wide via council data. Marketing: SEO/AEO/UGC + beta reels.

## Done
- 559c7e7 Map (src/app/index.tsx): with "Need N h", parkable-but-too-short spots stay on the map as yellow "Only 1h20" pins (list hides them); "Arriving" chips (Now / In 1 h / In 3 h / Tomorrow 9:00) evaluate signs at that time (pins show sign only, no stay counts; sheet stays "now"). Borrowed from freepark.au review.
- OTAs published to preview/android (runtime bcc1ded9): map lag fix + the above, then share URL. Not yet checked on phone by user.
- GC import run (854 spots) + 6735406: 26 Gold Coast SEO pages, deployed to https://thesi-umber.vercel.app.
- EXPO_PUBLIC_SHARE_BASE_URL = https://thesi-umber.vercel.app/s/ in .env.local and EAS (dev/preview/prod). App appends spot id.
- d15ea46 Brisbane importer `npm run import:bne` (scripts/import-bne.ts + test): BCC "parking-sign-locations" (sign points), 4,691 spots IMPORTED to prod. Brisbane region in build-seo; app data credit now lists BCC (CC BY 4.0).

## State
- `npm test` 51 pass; tsc + lint clean.
- de1f134: 110 Brisbane SEO pages deployed (145 total). Credit OTA published to preview (group 12651be4).
- 610cd84: spot sheet drag-to-close (PanResponder, no Reanimated); OTA a6d3c641. Untested on phone.

## Next
00. **NOW, before marketing: UI feedback from user (2026-12-11, on phone):**
   a. Tapping list rows/menu buttons (Saved spots, Send feedback, ...) shows a weird dark sharp rectangle (Android ripple/pressed bg? check src/ui ListRow pressed + android_ripple, radius).
   b. "No spots here yet" message too cramped in its box; "Search a street" placeholder cut off.
   c. Post a spot (src/app/post.tsx): way too many buttons -> dropdown/picker or progressive choice.
   d. Post: if paid via an app, let the user say which app (e.g. PayStay, EasyPark, CellOPark). Meter needs a per-hour rate field (DB has price_cents_per_hour).
   e. User unsure about yellow accent; asks if green/yellow/red feel harsh -> review src/theme.ts palette, propose softer options (show swatches, let user pick; keep contrast AA).
0. **NOW: market Melbourne first** (user's call, 2026-12-11). Start from marketing/ugc-plan.md, marketing/beta-recruitment.md (r/melbourne draft = section B), marketing/reels/ (quiz-2026-12-13 in progress). SEO pages: web/public/parking/melbourne/ (10 suburbs). Load marketing/video skills; faceless, no voice, no founder name, no reused video; ~N per street, never bays. Posting/scheduling (Metricool) only with user OK.
3. User: Google Search Console, submit https://thesi-umber.vercel.app/sitemap.xml; check OTA on phone (yellow "Only" pins, Arriving filter, Share button, zoom-16 solid kerbs).
4. From freepark review, not yet built: filled vs outlined pins (recently confirmed vs council-only), "did it work?" prompt after directions, sign-reading guide pages + event/beach pages for SEO.
5. Brisbane polish: "No Stopping Any Time" signs ignored (would wipe stretches) -> use parking-line-locations geometry; both kerbs grouped; Ekka holiday missing / GC Show applied to Brisbane (only affects user rules marked PH-excepted).
6. UGC item 2 (in-app review/share prompt): needs user go. Play title national; Metricool drafts; PR design/premium -> main (ask).

## Gotchas
- Never `git add -A`: exclude brag-output*/, marketing/, .claude/agents/, .claude/skills/, .agents/, agent/, skills-lock.json, module build dirs.
- OTA fingerprint: package.json scripts are hashed. `git show 2078ae8:package.json > package.json`, run `npx expo-updates fingerprint:generate --platform android` and read the TOP-LEVEL `hash` (first "hash" in the JSON is a source's) = bcc1ded9, publish, `git checkout package.json`.
- OTA: `export GOOGLE_MAPS_ANDROID_KEY="$(grep -E '^GOOGLE_MAPS_ANDROID_KEY=' .env.local | cut -d= -f2- | tr -d '\r"')" && npx eas-cli@latest update --channel preview --environment preview --platform android --message "..." --non-interactive`. Never print the key. EXPO_PUBLIC_* are baked in at bundle time -> need OTA.
- `eas env:list <environment>` takes the env as positional arg, no --non-interactive.
- Importers: `-- --dry-run` first; import_official(p_spots, p_source) removes that source's refs not in the batch. regionAt: QLD = north of -28.175, east of 138°E.
- spots_in_bbox caps at 300; build-seo quarters tiles. Suburbs with <5 spots get no page. Labels must be "Street, Suburb" for GC/Brisbane.
- Bash hook blocks heredoc file writes: use Write tool for files (python heredocs for in-place edits are OK).
- Push / eas update / commits / prod DB / deploys only with the user's OK. No founder name. No attribution lines. Map shows ~N per street, never bays.

## Key files
src/app/index.tsx, scripts/import-bne.ts, scripts/import-gc.ts, scripts/build-seo.ts, src/rules.ts, src/holidays.ts, web/
