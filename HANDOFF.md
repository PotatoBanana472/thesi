# Handoff (2026-12-15)

## Goal
Re-do Thesi's unposted reels so the hook holds (stakes or a question in frame 1, paid off in the video) and they don't look AI-made. The user posts them by hand.

## Done
- No app code changed. marketing/ is untracked (gitignored), so there's no commit.
- Deleted the posted reels: quiz-2026-12-13 and sign-3-answers-2026-12-15 (the 15 Dec one went up 14 Dec).
- **New style, approved direction** (pov-dinner v3: marketing/reels/pov-dinner-2026-12-14/thesi-pov-dinner-v3.mp4, 13 s):
  - plain ffmpeg, no HyperFrames
  - flat #24272B background with a phone mockup (phone.py → phone.png; screen hole 700x1517 at 190,300)
  - real app screenshots from marketing/store-shots/raw
  - captions in Arial Bold (font.ttf), black text on white boxes, TikTok "Classic" look
  - status-bar notification icons (Snapchat etc.) painted out with drawbox x170 y15 205x62
  - end card reused from park-flow-2026-12-14/endcard.png
  - build command: see Gotchas

## State
- npm test passes.
- Metricool: pov-dinner (old HyperFrames v1) was scheduled for 15 Dec 17:30 and has probably gone out; check before reusing that story. meter-7pm (old v1) is scheduled for 16 Dec 18:30. Neither was changed; swapping media needs the user's OK.
- pov-dinner folder still has its old HyperFrames files (index.html, hyperframes.json…); they can go once the user is happy.

## Next
1. Rebuild the rest in the pov-dinner v3 style. Planned hooks:
   - meter-7pm: "Don't pay this meter yet."
   - street-counts: "Only one of these streets has a free park. Pick one."
   - testers: "We need 12 Melbourne drivers."
   - park-flow: "Little Bourke St, 8pm. Free park or fine?" Re-cut from raw.mp4.
   - note: "Someone left this on your car. Do you have to move?"
2. Real screen recordings (adb screenrecord) beat stills. The phone was NOT on adb this session, so ask the user to plug it in.
3. Ask whether to swap the 16 Dec meter-7pm media in Metricool.

## Gotchas
- A hook blocks heredoc writes in Bash; use the Write tool.
- Build: `ffmpeg -loop 1 -t 13 -i <shot>... -loop 1 -t 13 -i phone.png -/filter_complex filter.txt -map "[v]" -t 13 -c:v libx264 -pix_fmt yuv420p -crf 18 -r 30 out.mp4` (exact inputs: pov-dinner filter.txt, input order map, sheet, detail, tap, endcard, phone).
- drawtext: escape colons as `\:`; avoid apostrophes.
- Honesty: every number on screen must come from the real screenshot. The story was moved Lygon St → Collins St for this reason.
- Captions stay above the phone; the platform UI covers the bottom.

## Key files
marketing/reels/pov-dinner-2026-12-14/{filter.txt,phone.py}, marketing/store-shots/raw/, marketing/reels/park-flow-2026-12-14/, marketing/hooks-test-2026-12-13.md
