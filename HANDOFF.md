# Handoff (2026-12-14)

## Goal
Thesi (branch `design/premium`) is heading for a Melbourne Google Play closed test. We're polishing the Parked page and shipping preview OTAs.

## Done (local commits, not pushed)
- e25b6f4: In Your car, the alignment is now left. The reminder "10" box is an outline. Celebrate uses the ring's time ("Enjoy your 29 min").
- 0a1b17d and 8fc97cf: The Your car actions are now real outline buttons. Pay is full-width, with the pay app's logo, and the grey rate sits centred under it. Add photo and Walk back sit side by side in one row. I've left is the only filled (yellow) button on the page. The user said "better". Checked on the phone: it fits on one screen.
- 4326a7f: The time's-up state drops the ring and the "+N min" counter, and shows "Ended <time>" on the red field (the `Countdown` early return in parked.tsx).
- OTA 39b6bfd7 (preview, runtime bcc1ded9) contains all of the above.

## State
- `npm test` passes 65 of 65; tsc and lint are clean. The tree is clean apart from untracked junk.
- The phone has a guest stay on La Trobe St (spot 558, metered, EasyPark) that ends at 12:07pm on 2026-12-14. It's stored locally only.

## Next
1. **Check time's up on the phone** after 12:07pm: the "Ended 12:07pm" red block, and that the page fits. It hasn't been seen on any device yet.
2. **Optional cleanup:** in `Countdown`, the `over ? …` ternaries in the not-over path can no longer be reached and can be removed.
3. **Not seen on any device:** the Report sent fade, and the green ring stage (needs a stay of 45 min or more).
4. **Open questions:**
   - "Remember the last pay app used": unclear if the user wants it.
   - The City of Melbourne 2P "pay again" rule.

## Gotchas
- **Phone:** it runs the dev build in guest mode.
  - To open the dev build, run `adb reverse tcp:8081 tcp:8081`, then `MSYS_NO_PATHCONV=1 adb shell am start -a android.intent.action.VIEW -d "exp+ticked://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8081"`. The dev menu may pop up: press Back once.
  - If adb hangs, kill the old adb.exe (`Stop-Process`), then run `adb start-server`.
- **Metro:** run `npx expo start --dev-client --port 8081`.
- **Deep links:** `thesi://parked` and `thesi://spot/558`, then Log my park (guest check-ins skip the 150 m rule). The Pay row only shows while a stay at a metered spot is still running.
- **UI work** goes through a `dev` agent (sonnet) that invokes Skill `impeccable` first. Screens must fit about 384×832 dp with no scrolling.
- **Never `git add -A`:** untracked junk (brag-output*/, marketing/, .claude/agents|skills, .agents/, agent/, skills-lock.json, module build dirs).
- **Needs the user's OK:** push, eas build, prod DB, deploy. OTA to preview is pre-approved. No attribution lines, no founder name.
- **OTA:** use the worktree at `C:/Users/pascy/AppData/Local/Temp/claude/s/141070425283/scratchpad/ota`.
  1. `rm -rf src assets/pay`, then copy src/ and assets/pay from the repo.
  2. Delete the 4 SplashScreen lines in `src/app/_layout.tsx` (lines 2, 22, 23 and 40 today).
  3. Run tsc.
  4. Check the fingerprint: run `npx expo-updates fingerprint:generate --platform android` and read the top-level `.hash` with `node -e` JSON.parse. Grepping for the first "hash" gives 843dfa5a, which is a per-file hash and not the fingerprint. It must be bcc1ded9.
  5. Run `set -a; . ./.env.local; set +a; npx eas-cli@latest update --channel preview --environment development --platform android --non-interactive --message "..."`.
- **Phone:** never tap I've left or Forget this spot, and never submit anything unless the user asks.

## Key files
src/app/parked.tsx (Countdown, Celebrate, CarCard, MeterLine), src/ui/index.tsx (Button, PayIcon), src/rules.ts, DESIGN.md
