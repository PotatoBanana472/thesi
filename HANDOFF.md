# Handoff (2026-12-14)

## Goal
Thesi (branch `design/premium`) is heading for a Melbourne Google Play closed test. We're polishing the Parked page and shipping preview OTAs.

## Done (local commits, not pushed)
- **5cfed78: the overflow fix.** While the Parked! card shows, Your car (and its divider) is hidden. A `party` state in the page drives this: Celebrate calls `onGone`. Your car slides back in when the card folds away. Both states fit on one screen, checked on the phone.
- **OTA a45e2bd2 (preview, runtime bcc1ded9)** contains 0787f99, 6cc8725 and 5cfed78. All Parked work is now in an OTA.
- The Your car meter line (pay app's logo, grey rate, green "Pay with X") was done earlier and the user is happy with it.

## State
- `npm test` 65 pass; tsc and lint clean. Clean tree apart from untracked junk.
- The guest stay on La Trobe St ended at 11:33am and is now overdue. It's stored locally on the phone only.

## Next
1. **Visual hierarchy.** The user asked for it to be checked. Four issues were found and not yet fixed; send them through a `dev` agent that invokes Skill `impeccable` first:
   - In Your car, "Pay with EasyPark", "Add photo" and "Walk back" are the same green at the same weight. Paying should rank higher.
   - The alignment is mixed: the title and line under it are left-aligned, but the meter line and the links are centred.
   - In the reminder, the dark "10" box outweighs "Still parked? At 11:23am".
   - Celebrate says "Enjoy your 13m" while the ring says "12 min": two different time formats for the same thing.
2. **Check overdue on the phone:** the overdue text and the red arc. Then the user taps I've left.
3. **Not seen on any device:** the Report sent fade, and the green ring stage (needs a stay of 45 min or more).
4. **Open questions:**
   - "Remember the last pay app used": unclear if the user wants it.
   - The City of Melbourne 2P "pay again" rule.

## Gotchas
- **Metro:** a long-running Metro can start returning 500 on `/`, with "runtimeversion:resolve exited 3221225794". Restart it: `npx expo start --dev-client --port 8081`.
- **Phone:** it runs the dev build and is signed out (guest mode). Run `adb reverse tcp:8081 tcp:8081`, then open `exp+ticked://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8081` with `adb shell am start -a android.intent.action.VIEW -d ...`. The launcher list may be empty, so use that link.
- **Testing the Celebrate card:** with the map open, open `thesi://parked?new=1`. It needs a fresh screen: a link sent while Parked is already open reuses it, and the card won't show.
- **Guest check-ins** skip the 150 m rule: open `thesi://spot/558`, then Log my park.
- **UI work** goes through a `dev` agent (sonnet) that invokes Skill `impeccable` first. Screens must fit about 384×832 dp with no scrolling.
- **Never `git add -A`:** untracked junk (brag-output*/, marketing/, .claude/agents|skills, .agents/, agent/, skills-lock.json, module build dirs).
- **Needs the user's OK:** push, eas build, prod DB, deploy. OTA to preview is pre-approved. No attribution lines, no founder name.
- **OTA:** use the worktree at `C:/Users/pascy/AppData/Local/Temp/claude/s/141070425283/scratchpad/ota`.
  1. `rm -rf src assets/pay`, then copy src/ and assets/pay from the repo.
  2. Delete the 4 SplashScreen lines (import, comment, preventAutoHideAsync, hide) from `src/app/_layout.tsx`.
  3. Run tsc. Check the fingerprint is bcc1ded9 (`npx expo-updates fingerprint:generate --platform android`).
  4. `set -a; . ./.env.local; set +a; npx eas-cli@latest update --channel preview --environment development --platform android --non-interactive --message "..."`
- **Phone:** never tap I've left or Forget this spot, and never submit anything unless the user asks. In Git Bash, prefix `adb shell` paths with `MSYS_NO_PATHCONV=1`.

## Key files
src/app/parked.tsx (party state, Celebrate, CarCard, MeterLine), src/ui/index.tsx (PayButton, PayIcon), src/rules.ts (meterPrice), DESIGN.md
