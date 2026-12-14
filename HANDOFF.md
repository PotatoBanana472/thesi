# Handoff (2026-12-14)

## Goal
Thesi (branch `design/premium`) is heading for a Melbourne Google Play closed test. We're polishing screens and shipping preview OTAs.

## Done (all pushed to origin/design/premium)
- edc5730: while time's up on Parked, Pay with EasyPark and the rate line are hidden (OTA a75c2db8).
- 69f46a0: Report keeps Send report above the keyboard (KeyboardAvoidingView, like post/sign-in). Checked on the phone. OTA 726e1d9e (runtime bcc1ded9).
- Seen on the phone: the green ring stage (1 h stay), and it fits on one screen.
- Decided: no "remember last pay app" (each zone has only one pay app).

## State
- `npm test` passes 65 of 65; tsc and lint are clean. The tree is clean apart from untracked junk.
- The phone has a guest stay on La Trobe St (spot 558) until 2:02pm on 14 Dec.

## Next
1. The Report sent fade is still unseen: it needs a signed-in account on the phone (ask the user).
2. Ask the user about an `eas build` for closed-test testers (needs their OK).
3. Marketing: done. Reels for 15/17/19 Dec are approved and in marketing/reels/; the user posts them by hand. Don't schedule them, and don't look for a weekly brief.

## Gotchas
- **Phone:** it runs the dev build in guest mode.
  - To open the dev build, run `adb reverse tcp:8081 tcp:8081`, then `MSYS_NO_PATHCONV=1 adb shell am start -a android.intent.action.VIEW -d "exp+ticked://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8081"`.
  - If the screen is asleep, run `adb shell input keyevent KEYCODE_WAKEUP`. There's no lock screen.
- **Metro:** check `curl 127.0.0.1:8081/status` first; one may already be running. To start one, run `npx expo start --dev-client --port 8081`.
- **Deep links:** `thesi://parked` and `thesi://spot/558`, then Log my park (guest check-ins skip the 150 m rule).
- **UI work** goes through a `dev` agent (sonnet) that invokes Skill `impeccable` first. Screens must fit about 384×832 dp with no scrolling.
- **Never `git add -A`:** untracked junk (brag-output*/, marketing/, .claude/agents|skills, .agents/, agent/, skills-lock.json, module build dirs).
- **Needs the user's OK:** push, eas build, prod DB, deploy. OTA to preview is pre-approved. No attribution lines, no founder name.
- **OTA:** use the worktree at `C:/Users/pascy/AppData/Local/Temp/claude/s/141070425283/scratchpad/ota`.
  1. `rm -rf src assets/pay`, then copy src/ and assets/pay from the repo.
  2. Remove the splash lines **by pattern, not by line number** (the numbers drift): `sed -i '/SplashScreen/d;/Keep the native splash up/d' src/app/_layout.tsx`. Then diff against the repo copy: exactly 4 lines should be gone.
  3. Run tsc.
  4. Check the fingerprint: run `npx expo-updates fingerprint:generate --platform android > fp.json`, then read `.hash` with `node -e` JSON.parse. It must be bcc1ded9.
  5. Run `set -a; . ./.env.local; set +a; npx eas-cli@latest update --channel preview --environment development --platform android --non-interactive --message "..."`.
- **Git Bash + adb:** prefix with `MSYS_NO_PATHCONV=1` for any `/sdcard/...` path, or it gets mangled.
- **Report needs sign-in:** guests get "permission denied for table reports"; the UI hides Report behind requireAuth (a deep link to `thesi://report?spotId=558` skips that).
- **Phone:** never tap I've left or Forget this spot, and never submit anything unless the user asks.

## Key files
src/app/parked.tsx (Countdown, CarCard, footer buttons), src/queries.ts (useMyCheckIn), src/guestStay.ts, src/app/report.tsx, src/ui/index.tsx, DESIGN.md
