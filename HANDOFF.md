# Handoff (2026-12-11)

## Goal
Thesi redesign + UX on branch `design/premium` (local, NOT pushed; PR to main only when user asks). Australia-wide via council data. Next focus: marketing Melbourne.

## Done
- 83dd964 UI feedback pass: Public Sans font, muted paint palette (src/theme.ts PAINT), soft accentTint row press, roomier empty state, "Street or suburb" placeholder.
- 76df0bb Post: RuleEditor uses Select (type), day presets + Custom, stay stepper; meter price + pay app (migration 0012 `spots.pay_app`, APPLIED to prod); Emil-style ease-out motion.
- c2c2bf0 Compact controls (Chip 40 dp + hitSlop, Button `small` 44 dp, RuleEditor footer Remove-link/Cancel/Done); sign photo "Gallery" button; kerb lines take direction from the whole road segment (fixes diagonal/crossing lines). Melbourne import RE-RUN to prod (663 spots).
- 03cda0a Post: "Paying" card (pay app + price/h) always shown.
- OTA published preview/android, runtime bcc1ded9, group 12b9e6a6. User has not yet checked on phone.

## State
- `npm test` 51 pass; tsc + lint clean. Nothing pending uncommitted (except untracked junk listed under Gotchas).

## Next
1. User checks latest OTA on phone (Post screen, map kerb lines, gallery picker, palette/font).
2. Market Melbourne. r/melbourne bans app promotion: do NOT post there. Instead: r/SideProject, r/AusStartups (self-promo threads), r/androidapps; Melbourne Facebook groups (ask admins); faceless reels (marketing/reels/, marketing/ugc-plan.md, marketing/beta-recruitment.md). Reddit account u/PotatoBanana472 has ~2 karma; opencli has no submit command, so the user posts manually. Drafts only; posting/scheduling only with user OK.
3. Phosphor icons (phosphor-react-native + react-native-svg) = native, needs next EAS build, not OTA.
4. GC/Brisbane kerbLines still fit per spot (no segment axis); apply the same fix if diagonals show there.
5. Older items: Search Console sitemap submit; freepark ideas (filled vs outlined pins, "did it work?" prompt, sign guide pages); Brisbane polish (No Stopping signs, kerb grouping, Ekka holiday); in-app review prompt; PR design/premium -> main (ask).

## Gotchas
- Never `git add -A`: exclude brag-output*/, marketing/, .claude/agents/, .claude/skills/, .agents/, agent/, skills-lock.json, module build dirs.
- OTA fingerprint: `git show 2078ae8:package.json > package.json`, `npx expo-updates fingerprint:generate --platform android | python -c "import sys,json;print(json.load(sys.stdin)['hash'])"` must be bcc1ded9..., publish, `git checkout package.json`. (`npx @expo/fingerprint` gives a different hash: don't use it.)
- OTA: `export GOOGLE_MAPS_ANDROID_KEY="$(grep -E '^GOOGLE_MAPS_ANDROID_KEY=' .env.local | cut -d= -f2- | tr -d '\r"')" && npx eas-cli@latest update --channel preview --environment preview --platform android --message "..." --non-interactive`. Never print the key.
- Migrations: `npx supabase db push --remote` (prod). Local check: `npm i --no-save @electric-sql/pglite @electric-sql/pglite-postgis && node supabase/check.mjs supabase/migrations/*.sql`.
- Importers: `-- --dry-run` first. Public key in .env.local is EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY. spots_in_bbox caps at 300.
- Scraping: use agent-reach (Exa search + `opencli reddit read <id>`); reddit.com direct/Jina is 403.
- Bash hook blocks heredoc file writes: use Write tool (python heredocs for in-place edits OK).
- Push / eas update / commits / prod DB / deploys only with user's OK. No founder name. No attribution lines. Map shows ~N per street, never bays.

## Key files
src/app/post.tsx, src/features/RuleEditor.tsx, src/ui/index.tsx, src/theme.ts, scripts/import-com.ts, src/app/index.tsx, marketing/beta-recruitment.md
