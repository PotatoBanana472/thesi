# Handoff (2026-12-15)

## Goal
Thesi (branch `design/premium`) heads for a Melbourne Google Play closed test. Next up: build the Melbourne-first fixes from the 15 Dec feature review in PLAN.md.

## Done
- 67348b2: PLAN.md "Feature review (15 Dec): Melbourne first" lists 20 items in groups A-D, plus the CoM × EasyPark × PayStay cross-reference.
- 3567bb7: project agents (.claude/agents) and skills-lock.json committed. .gitignore now covers skills copies, Gradle build output, brag-output*/ and marketing/.
- Marketing (untracked, by design):
  - All 3 reels now have made-up sound effects. Each reel folder holds a `thesi-<name>-sound.mp4`. Generator: `python marketing/reels/sfx.py <reel-folder>`.
  - The 15 Dec sign reel went up on IG + TikTok on 14 Dec. The user posts the 17 and 19 Dec reels by hand.

## State
- `npm test`: 65/65 pass. Tree clean. No app code changed this session.
- Analytics (14 Dec): quiz/"can you park here" posts win on both platforms (TikTok 188 views, IG 124). Viewers leave in 2-4 s; IG skip rate is about 70%. Five TikToks posted within 35 min on 9 Dec got 0 views. No PARK comments yet.

## Next
1. PLAN.md group A, in order:
   - Skipped CoM sign codes QP/FP15/SP (`parsePlate`).
   - Confirm the $7.30 meter rate (`comRate`).
   - Holidays after 2027 and part-day Christmas Eve.
   - Scheduled `import:com` plus a stale-data label.
   - Delete test spot 666 (prod DB: needs the user's OK).
2. Group B: start with the clearway tow alert (#6) and the "proof I parked" log (#7).
3. Item 13: default CoM metered spots to EasyPark. Spot-check 3 more zones on the phone.
4. Ask the user: launch Melbourne-only, or fix the BNE/GC wrong answers (#17-19) first?
5. Check the 15 Dec reel analytics. Metricool brand 8707894, tz Australia/Sydney. Metrics: IGRE*, TKPO*.

## Gotchas
- City of Melbourne `parkingzone` id = the EasyPark zone (pay_zone, 0016). PayStay is deprecated in CoM, so ignore it there.
- Space TikTok posts hours apart.
- The user posts reels to IG + TikTok manually; don't schedule them in Metricool.
- Rules:
  - Never `git add -A`.
  - Push, eas build, prod DB and deploy need the user's OK.
  - No founder name. Faceless reels, no voice.
  - UI work goes to a `dev` agent that runs `impeccable` first.
- A hook blocks heredoc file writes in Bash. Use the Write tool.
- Phone, Metro and OTA recipes: see git show 82cf249:HANDOFF.md.

## Key files
PLAN.md (feature review at the bottom), src/rules.ts, src/holidays.ts, scripts/import-com.ts, src/features/actions.ts, supabase/migrations/0016_pay_zone.sql, research/driver-needs.md
