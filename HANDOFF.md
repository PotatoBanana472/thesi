# Handoff (2026-12-14)

## Goal
Thesi (branch `design/premium`) is heading for a Melbourne Google Play closed test. This session was marketing: reels for 15, 17 and 19 Dec, which the user posts by hand.

## Done
- No app code changed. Last app commits: edc5730 (time's up hides Pay), 69f46a0 (Report keyboard, OTA 726e1d9e).
- All 3 reels are approved. The user posts them manually; don't schedule them in Metricool. Captions: marketing/reels/captions-2026-12-15-17-19.md.
- **15 Dec reel**: rebuilt as "Can I park here?" on a real CC BY photo of a 2P 9am–6pm sign (Matthew Paul Argall, CC BY 2.0; the credit is on screen and in the caption).
  - Styled through impeccable in road-plate style: Overpass plus Overpass Mono, square yellow time plate, green guide-sign answer plates.
  - Ends with an on-video "Seen a worse sign? DM us a photo" (10–12.6 s), then the end card. 15.5 s long.
- **19 Dec reel** (call for testers): says Melbourne only; perk is "ad-free for life + your name in the app, if you want".
- **Founding-tester perk** (saved to memory): ad-free for life + opt-in name in the credits. Ads will come later, non-intrusive, Letterboxd-style. Wording updated in marketing/comment-keyword.md.
- marketing/sign-submissions.md has the reply for DM'd sign photos, a backup Reddit permission DM with 3 r/melbourne candidate posts, and a log table.

## State
- `npm test` passes 65 of 65. The tree is clean apart from untracked junk; marketing/ is untracked, by design.
- 15 Dec frames are checked: no overlaps. The bottom third is empty on purpose, since the platform caption UI covers it.
- The 17 Dec reel (street counts) is still motion graphics and is untouched. The user felt the motion-graphic look "looks AI".

## Next
1. The user may want the empty bottom of the 15 Dec reel filled (taller photo crop or a darker gradient). Ask first.
2. Consider giving the 17 and 19 Dec reels the 15 Dec road-plate styling, or use real app screen recordings (adb, guest mode).
3. When viewers DM sign photos, log them in sign-submissions.md and turn them into "we decode your sign" reels.
4. Still open from before: the Report sent fade needs a signed-in phone, and the `eas build` for closed-test testers needs the user's OK.

## Gotchas
- **Reel work**: HyperFrames in each marketing/reels/<name>/ folder.
  - `npx --yes hyperframes@0.10.25 check`, then `render -o <name>.mp4 --quiet`.
  - The safe zone flags text below about y=1230 or near the edges. Check frames with ffmpeg.
- **Photos**: free sign photos online are scarce (Openverse found 1). Reddit photos need the poster's permission. OpenCLI Reddit returns 403, but Exa search works.
- **Hooks**: a hook blocks heredoc file writes in Bash. Use the Write tool.
- **UI/design calls** go to a `dev` agent (sonnet) that invokes the `impeccable` skill first.
- **Rules**: never `git add -A` (untracked junk). Push, eas build, prod DB and deploy need the user's OK. No founder name. Faceless reels, no voice.
- **Phone, Metro and OTA recipes**: unchanged; see git show 82cf249:HANDOFF.md.

## Key files
marketing/reels/sign-3-answers-2026-12-15/index.html, marketing/reels/captions-2026-12-15-17-19.md, marketing/sign-submissions.md, marketing/comment-keyword.md, DESIGN.md
