# Handoff (2026-12-14)

## Goal
Thesi (branch `design/premium`) is heading for a Melbourne Google Play closed test. We're polishing the Parked page and shipping preview OTAs.

## Done (all pushed to origin/design/premium)
- f3a6eef: removed the dead `over ?` branches from the running path of `Countdown` (parked.tsx).
- 29aa172: time's up now shows when the app is opened after a stay ends. `useMyCheckIn(userId, graceMs)` and `activeGuestStay(raw, now, graceMs)` keep an ended stay for 1 h, but only on the Parked page (other callers use 0). While time's up, Add time and "The sign allows no more time" are hidden, because the server's `extend_stay` refuses an ended stay. I've left still works (`check_out` closes it).
- Checked on the phone: the red "Time's up • La Trobe St / Ended 12:07pm" block shows with Your car, and it fits on one screen.
- OTA a33a4840 (preview, runtime bcc1ded9) contains all of the above.

## State
- `npm test` passes 65 of 65; tsc and lint are clean. The tree is clean apart from untracked junk.
- The phone's guest stay (La Trobe St, spot 558) now has a new 1 h stay on La Trobe St (spot 558), until 2:02pm.

## Next
1. Done (edc5730, OTA a75c2db8): during time's up, Pay and the rate line are hidden. Not pushed yet.
2. Green ring seen on the phone (2026-12-14) and it fits. The Report sent fade is still not seen: it needs a signed-in account (guests get "permission denied for table reports"; the UI gates Report behind requireAuth).
4. **Bug:** on the Report screen, the Send report footer sits behind the open keyboard (no keyboard avoidance), so you must close the keyboard to send. UI fix goes through the dev agent with impeccable.
3. Decided no on "Remember the last pay app": each zone has only one pay app.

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
- **Phone:** never tap I've left or Forget this spot, and never submit anything unless the user asks.

## Key files
src/app/parked.tsx (Countdown, CarCard, footer buttons), src/queries.ts (useMyCheckIn), src/guestStay.ts, src/ui/index.tsx, DESIGN.md
