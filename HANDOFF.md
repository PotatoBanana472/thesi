# Handoff (2026-12-12)

## Goal
Thesi on branch `design/premium` (local, NOT pushed; PR to main only when user asks). Now: make the real app look like the POV dinner reel render (user: "the render looks good"). Marketing Melbourne continues. App not downloadable yet (no Play dev account).

## Done
- Code unchanged since 03cda0a (`npm test` passes). 
- POV dinner reel built: marketing/reels/pov-dinner-2026-12-14/ (index.html, thesi-pov-dinner-v1.mp4, snaps/contact-sheet.jpg). Scheduled IG Reel + TikTok Tue 15 Dec 17:30 Sydney, Metricool uuid 6727296347753891565.
- Earlier, still scheduled: TikTok carousel Sun 13 Dec 09:00 (uuid -7641152440346130142); quiz reel IG+TikTok Sun 13 Dec 18:00 (uuid 852421995272880459).
- User confirmed TikTok privacy is "Everyone" (0 views cause still unknown).

## Next
1. **App restyle to match the render.** Open snaps/contact-sheet.jpg + index.html (all CSS/SVG there, tokens = src/theme.ts dark). Run the app (`/run` or dev-ui), screenshot the map + SpotSheet, list differences, then change the app. Render traits: dark asphalt map (Map.tsx DARK_STYLE), dashed kerbs with ink casing (DASH_M/GAP_M), tapped kerb widens + filled paint plate "~3 FREE", map pans so kerb sits above sheet; sheet = surface #3A3D40 with 8px paint top rule, big "~3 free" count block on green tint + capacity bar + "NOW ~3 FREE OF ~8", 2P glyph + "You can park / Until 9:02 pm", Directions (outlined) + Log my park (yellow); search slab = ink fill, white 3px edge. Ask user which differences matter before big changes. Native-only changes need EAS build; JS ones can go OTA (ask first).
2. Mon 14 Dec: Metricool analytics (carousel vs quiz reel). Strategy: Melbourne useful-fact / POV posts, no "download" CTAs.
3. Play dev account (user) -> tester recruitment posts; fix web/public/llms.txt Play link.
4. Daily Reddit helpful comments (marketing/reddit-drafts-2026-12-12.md; user posts by hand).

## Gotchas
- Never `git add -A`: exclude brag-output*/, marketing/, .claude/agents/, .claude/skills/, .agents/, agent/, skills-lock.json, module build dirs.
- Reels: copy an existing reel dir (assets, hyperframes.json, package.json), `npx --yes hyperframes@0.10.25 check`, `snapshot --at ... -o snaps`, `render -q delivery -o X.mp4 .` (~5 min, background). Mark intended map/sheet layering with data-layout-allow-occlusion/overlap/overflow.
- Metricool (brand 8707894, tz Australia/Sydney): media via Drive create_file (sha256 ref) + share anyoneWithLink, `https://drive.google.com/uc?export=download&id=ID`. TikTok needs tiktokData.title. updateScheduledPost replaces post and changes id (uuid stays).
- Reels: faceless, no voice, never reuse video, no founder name, map shows ~N per street (never bays), no invented rules for real named streets.
- Push / eas update / commits / prod DB / posting only with user's OK. No attribution lines. Bash hook blocks heredoc writes: use Write tool.

## Key files
marketing/reels/pov-dinner-2026-12-14/index.html, src/features/Map.tsx, src/features/SpotSheet.tsx, src/theme.ts, src/app/index.tsx
