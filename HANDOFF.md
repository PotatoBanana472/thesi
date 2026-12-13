# Handoff (2026-12-14)

## Goal
Thesi (branch `design/premium`) is heading for a Melbourne Google Play closed test. We're polishing the UI and shipping preview OTAs.

## Done (local commits, not pushed)
- **ac89e80: photo nudge.** The Celebrate card shows "Add a photo so you can find it" with a camera button, only when the park has no photo. The card then holds for 7 s instead of 2.6 s.
- **86c7115: flicker pass.**
  - `useSpot` seeds from the cached `['spots']` card.
  - SpotSheet fades text when you switch spots (new `useSwapFade` in src/hooks/motion.ts).
  - The Report sent state fades in and closes the keyboard.
- **416828b: contrast pass.**
  - Overdue hero text and ring use ink (`onAccent`) on the red: 4.8:1.
  - The last-10-min arc is `RED_ON_ASPHALT`.
  - Tokens fixed: signNo #F78F85, signDisabled dark #85B2EC, border light #7A7F84.
  - Hero `flexGrow` removed, so it's natural height and the ring no longer jumps.
  - Delete account is now a red link at the bottom of the Menu scroll area. Sign out is full width.
- **70899e2: pin-to-pin sheet.** Switching pins now runs `LayoutAnimation` (180 ms), so the sheet height eases when the verdict wraps to 3 lines. Seen on the phone: one crossfade frame, no jump.
- **Phone checks done:** spot detail seeding (fully drawn 0.4 s after the tap, no flicker); duration chips OK; ring stages (yellow, red) and the overdue state seen live.
- **Checked from code only:** Menu signed in, Undo bar after I've left.
- **OTAs on preview, all runtime bcc1ded9:**

  | Group | Contains |
  |---|---|
  | 31243a09 | Parked page + photo nudge |
  | 97ca44b7 | flicker pass |
  | 6d8cdb94 | contrast pass (includes 416828b) |
  | adc8a704 | pin-to-pin sheet (includes 70899e2) |
| 14cec6a1 | Your car meter line (latest; 6c2b0f4 + aa3f229) |

## State
- `npm test` 65 pass; tsc and lint clean. The working tree is clean, apart from untracked junk.
- None of the 416828b changes have been seen on the phone yet, because there was no active park.

## Next
Start here: if the user has an active park, do item 1 on the phone. If not, start item 3.

1. On the user's next park, check on the phone:
   - the overdue text and the red arc
   - the gap above the footer now that the hero has no grow. If it looks bad, cap the grow (for example `flexGrow` with a `maxHeight`).
   - the photo nudge
2. Not checked on any device:
   - the Report sent fade
   - the green ring stage (needs a 45 min+ stay)
3. Done (6c2b0f4, aa3f229): Your car shows `$7.30/h now • Pay with X` (tap opens the app), or `from 6pm` before the meter starts. Not seen on the phone yet. If "remember the pay app" meant the last app the user paid with, that's still open.
4. Open question: the City of Melbourne 2P "pay again" rule.

## Gotchas
- **UI work** goes through a `dev` agent (sonnet) that invokes Skill `impeccable` first. Screens fit about 384×832 dp with no scrolling.
- **Never `git add -A`:** untracked junk (brag-output*/, marketing/, .claude/agents|skills, .agents/, agent/, skills-lock.json, module build dirs).
- **Needs the user's OK:** push, eas build, prod DB, deploy. OTA to preview is pre-approved after the fixes. No attribution lines, no founder name.
- **OTA:** reuse the worktree at `C:/Users/pascy/AppData/Local/Temp/claude/s/141070425283/scratchpad/ota` (its node_modules are already in).
  1. `rm -rf src assets/pay`, then copy src/ and assets/pay from the repo.
  2. Strip the 4 expo-splash-screen lines from `src/app/_layout.tsx`.
  3. Run tsc. Check the fingerprint hash is bcc1ded9 (`npx expo-updates fingerprint:generate --platform android`, then the JSON `.hash`).
  4. `set -a; . ./.env.local; set +a; npx eas-cli@latest update --channel preview --environment development --platform android --non-interactive`.
- **Phone:**
  - Metro is on 8081. Run `adb reverse tcp:8081 tcp:8081`.
  - Never tap I've left or Forget this spot, and never submit anything.
  - The phone is in French and currently on the Light theme.
  - In Git Bash, prefix `adb shell` paths with `MSYS_NO_PATHCONV=1`.
- **Maestro:** run `~/maestro/bin/maestro test .maestro --test-output-dir <scratchpad>`.
- **Contrast checker:** `C:\Users\pascy\AppData\Local\Temp\claude\s\441522063574\scratchpad\c.mjs` (it's in the scratchpad, so it may get cleared).

## Key files
src/app/parked.tsx, src/theme.ts, src/features/SpotSheet.tsx, src/hooks/motion.ts, src/app/settings.tsx, DESIGN.md
