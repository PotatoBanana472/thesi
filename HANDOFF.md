# Handoff (2026-12-14)

## Goal
Thesi (branch `design/premium`) is heading for a Melbourne Google Play closed test. We're polishing the Parked page and shipping preview OTAs.

## Done (local commits, not pushed)
- **6c2b0f4, aa3f229, 0787f99, 6cc8725: Your car meter line.** On a metered stay, Your car shows `$7.30/h now` in grey, then the pay app's logo and "Pay with EasyPark" in green. Tapping the line opens the app via `openPayApp`.
  - Before the meter starts it reads `from 6pm` instead of `now`.
  - For coins or card only it's one grey line, with no link.
  - The logo comes from the new `PayIcon` in src/ui/index.tsx.
  - Seen on the phone and the user is happy with it.
- **User decision:** keep the "Pay with X" button in Add time as well ("you pay when you add time"). Both stay.
- **Seen on the phone:** the photo nudge works. The gap above the footer is about 85 dp, which is fine, so no cap is needed.
- **OTA 14cec6a1 (preview)** contains only 6c2b0f4 and aa3f229. 0787f99 and 6cc8725 are not in any OTA yet.
- **DB:** check-in 9 (a stale open stay from 10 Dec) now has `ended_at` set to its own `expires_at`. Nothing else changed.

## State
- `npm test` 65 pass; tsc and lint clean. Clean tree apart from untracked junk.
- A guest stay on La Trobe St is running on the phone until 11:33am, stored locally only.

## Next
1. **Fix the 7 s overflow.** While the Parked! card shows, the page is taller than the screen: Add time and I've left are cut off and the footer line is hidden. Idea: hide Your car while `fresh`, or shorten the card.
2. **Check overdue on the phone after 11:33:** the overdue text and the red arc. Then the user taps I've left.
3. **Ship an OTA** with 0787f99 and 6cc8725, using the recipe below.
4. **Not seen on any device:** the Report sent fade, and the green ring stage (needs a stay of 45 min or more).
5. **Open questions:**
   - "Remember the last pay app used": unclear if the user wants it.
   - The City of Melbourne 2P "pay again" rule.

## Gotchas
- **The phone is signed out (guest mode).** Stays live in localStorage, not the DB, so DB check-ins don't show on it. Guest check-ins skip the server's 150 m rule, so you can log a CBD park from home: open `thesi://spot/558`, then Log my park.
- **The phone runs the dev build.** Run `adb reverse tcp:8081 tcp:8081`, then tap the 127.0.0.1:8081 entry; Metro runs on this PC. `thesi://parked` opens the Parked page. Back from a deep-linked page exits the app.
- No CoM spot has `pay_app` in the DB. The app still shows EasyPark at CoM spots, because the spot card derives it.
- **UI work** goes through a `dev` agent (sonnet) that invokes Skill `impeccable` first. The impeccable launcher was missing this session. Screens must fit about 384×832 dp with no scrolling.
- **Never `git add -A`:** untracked junk (brag-output*/, marketing/, .claude/agents|skills, .agents/, agent/, skills-lock.json, module build dirs).
- **Needs the user's OK:** push, eas build, prod DB, deploy. OTA to preview is pre-approved. No attribution lines, no founder name.
- **OTA:** reuse the worktree at `C:/Users/pascy/AppData/Local/Temp/claude/s/141070425283/scratchpad/ota`.
  1. `rm -rf src assets/pay`, then copy src/ and assets/pay from the repo.
  2. Strip the 4 expo-splash-screen lines from `src/app/_layout.tsx`.
  3. Run tsc. Check the fingerprint hash is bcc1ded9 (`npx expo-updates fingerprint:generate --platform android`).
  4. `set -a; . ./.env.local; set +a; npx eas-cli@latest update --channel preview --environment development --platform android --non-interactive --message "..."`
- **Phone:** never tap I've left or Forget this spot, and never submit anything unless the user asks. In Git Bash, prefix `adb shell` paths with `MSYS_NO_PATHCONV=1`.

## Key files
src/app/parked.tsx (MeterLine, CarCard, Celebrate), src/ui/index.tsx (PayButton, PayIcon), src/rules.ts (meterPrice), src/queries.ts (guest stays), DESIGN.md
