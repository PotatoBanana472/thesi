# Design proposals (2026-12-13)

Proposals only; no code changed. Input: `docs/research-drivers.md` (cited as R1-R8 for its sections 1-6 and "What this suggests" items 1-8, written R#1..R#8 below). Screens read: `src/app/index.tsx`, `src/features/SpotSheet.tsx`, `src/app/parked.tsx`, `src/features/Map.tsx`, `src/rules.ts`, `src/free.ts`, `src/hooks/useNotifications.ts`, `docs/screenshots/01-03`.

Note: the screenshots are older than the code (they show a "Park here" button and a green "You're good until 07:00" card; the sheet now says "Log my park" and heads with `verdictHead`). Re-shoot before using them as a baseline.

Constraints honoured throughout: the map and sheet show "~N free" per street, never single bays; no founder name; no payments, wallets, upsells or guilt copy; native controls (Switch, system sheet, system fonts); light and dark via the existing `colors` tokens.

## Ranking by impact

| # | Proposal | Effort | Risk |
|---|---|---|---|
| 1 | Plain-English times: am/pm, "today / tomorrow", everywhere | S | Low |
| 2 | Verdict-first sheet: yes/no sentence before any detail | M | Low |
| 3 | Tow vs fine: separate wording and colour for towing rules | M | Medium (data) |
| 4 | Parked screen: countdown plus the NEXT restriction | M | Low |
| 5 | Reminders: on by default, confirmed, and honest when blocked | S | Low |
| 6 | Data-age honesty ("updated 2 min ago") | S | Low |
| 7 | Sort the list by how long you can stay | S-M | Low |
| 8 | Trust line ("No account, no fees") | S | Low |

## 1. Plain-English times (R#2, R1)

**Problem.** Drivers misread am/pm and ambiguous day references ("Is 4:30 am or pm?"; R1). The sign's shorthand is exactly what fails them.

**Now.** `formatUntil` in `src/rules.ts:234` forces 24-hour (`hourCycle: 'h23'`) and returns "15:40" today or "Mon 10:00" otherwise. Every surface inherits this: sheet hero (`verdictText`, `rules.ts:256`), pin pills (`pinLabel`, `rules.ts:241`, e.g. "07:00" in the screenshot), Parked hero (`parked.tsx:188`), reminder copy (`useNotifications.ts:57`), rule rows ("2P Meter 19:00-22:00 Mon-Fri", `shortTime`).

**Proposal.** Two formatters, one source of truth:
- Long (sheet, Parked, notifications): "6:30pm" today; "tomorrow 7am"; "Mon 7am" within 6 days; "Mon 14 Dec, 7am" beyond. No leading zero, lower-case am/pm, ":00" dropped ("7am", "6:30pm"). Say "midnight" and "noon" instead of 12am/12pm.
- Short (map pills only, width-limited): "6:30p" is ambiguous in its own way, so pills show the stay instead of a clock where possible ("2h", "4h", "No limit" already exist via `stayLabel`), and a clock only as "7a" / "6:30p". Open question below.
- Rule rows: "Mon to Fri, 7am to 7pm" in full words, not "Mon-Fri 07:00-19:00".
- Use `Intl` `en-AU` with `hour12: true` plus a small post-process (en-AU gives "pm" lower-case on recent engines; check on Hermes, per AGENTS.md do not assume). Respect the system 24h setting? Recommendation: no. The point is unambiguity; "6:30pm" is clear to everyone.

**States.** Dark mode unaffected (text only). Screen readers: say "until 6:30 pm today", not the pill text. Overdue copy: "Was due 4:30pm".

**Effort S** (one function and a few call sites; tests in `rules` need string updates). **Risk** low; width of pills and Android timer notification text.

## 2. Verdict-first sheet (R#1, R1)

**Problem.** "The question drivers ask is 'Can I park here, right now, and until when?'" The answer should be a sentence, not a glyph plus clock (R1).

**Now.** `SpotSheet.tsx:60-100`: the first row is the street name and the "~N free" meta line, then an optional "Here now?" row (`:75`), then the sign line (`:80-90`) whose head is a bare "Until 15:40" or "No stopping". Screenshot 02 does lead with a green pill, but the pill says "You're good until 07:00" while the rule that ends it is a loading zone, and detail (Rules on the sign) is one tap away.

**Proposal.** The first thing in the sheet is a full-width verdict card (keep the existing green/yellow/red `verdictInk`), then the street name below it.
- Can park, limit: "Park here until 6:30pm" / sub "2 h 10 min, then 2P limit ends" (not "2P limit": say "2-hour limit").
- Can park, no limit: "Park here, no time limit" / sub "Nothing on the sign for the next 7 days".
- Can park, then a blocker: "Park here until 4:30pm" / sub "Clearway from 4:30pm: towed" (ties into #3).
- Meter: "Pay to park until 6pm" / sub "Meter 2-hour limit. Free after 6pm."
- Can't: "Don't park here" / sub "Clearway until 6:30pm" or "Permit holders only".
- Arrive later (filter): "Park here from 5pm: free until 8pm" so the verdict stays about the chosen time.
- "~2 free" stays in the meta line under the street name, grey, never in the verdict, because a count must not read as a promise (R5).

Colour is never the only signal: card carries a leading word ("Park here" / "Don't park here" / "Pay to park") and the existing `SignGlyph`.

**States.** Loading: skeleton of the same height (no layout jump). Unknown rules: "We don't have the sign for this street. Check it yourself." in neutral grey, not green. Dark: use the same tokens as `verdictInk`; verify contrast of the yellow state in dark.

**Effort M** (new copy matrix in `verdictText`, sheet layout, a few tests). **Risk** low; keep "Check the sign" visible so "Park here" is not read as a guarantee.

## 3. Tow vs fine (R#3, R1)

**Problem.** "One means fine, the other means lose your car." Clearway towing gets the most fear (R1).

**Now.** `TYPE_LABEL` (`rules.ts:185`) says "Clearway", "No stopping", "No parking" in the same red as every other block (`RED`, `rules.ts:204`). Nothing says "towed".

**Proposal.** Introduce a severity, not just a rule type: `tow` (clearway, tow-away zones), `fine` (no stopping, no parking, expired meter, permit), `info`.
- Wording in the verdict sub-line and the "next restriction" line: "Clearway 4:30pm-6:30pm. You can be towed." vs "No stopping 7am-9am. You can be fined."
- Visual: tow gets a small tow-truck icon and a darker, distinct red ("danger") plus a one-line banner in the sheet; ordinary fines keep the current red. Don't add a third colour to the map: the map already shows "can't park" as red; the difference lives in the sheet and Parked screen, which is where the decision is made.
- Also the lead-up: while the car is still allowed ("Park here until 4:30pm") the sub-line must say "Clearway from 4:30pm: towed" so a driver doesn't read only the green.
- Never state a fine amount or tow fee (we can't back it).

**Effort M.** **Risk medium**: the council data may not flag tow-away zones separately from clearways. If it can't, ship the clearway case only ("Clearway: vehicles can be towed") and leave "No stopping" as a fine. Needs a check against the rules table before building.

## 4. Parked screen: countdown plus next restriction (R#4, R2, R3)

**Problem.** Drivers get fined while "paying or trying" and need to know why the time is what it is and what comes next (R2). Reminders should warn before a clearway starts, not just at the paid end (R3).

**Now.** `parked.tsx` `Countdown` (`:158-195`): "Staying until / 15:40", ring, "left", no reason. The cause (limit vs clearway start vs 4 h auto check-out) exists as `moveBy` and `verdict.limitedBy` (`rules.ts:268-272`) but is not shown.

**Proposal.** Under "Staying until 4:30pm" add one reason line, and a "Then" line:
- Reason: "Clearway starts at 4:30pm. Your car can be towed." / "2-hour limit reached." / "Auto check-out after 4 hours."
- Next: "Then: free until 6:30pm" or "Then: no restriction tomorrow" (from `evaluate` forward from `until`). Only shown when it changes the action ("After 6:30pm: free").
- Overdue state keeps "Move now" (`parked.tsx:188`) and adds "Clearway is active: you can be towed" when relevant.
- "Add 30 min" (`parked.tsx:93`) stays; when the sign allows no more, show the button disabled with the reason ("The sign allows no more time") rather than failing after the tap (`extendBy` already returns 0).

**States.** Light: green hero (existing). Dark: same hero tokens. Reduce-motion: ring already static-capable; no new animation.

**Effort M** (one extra `evaluate` call and two lines of copy). **Risk** low.

## 5. Free reminders: on by default, confirmed, honest when blocked (R#4, R3)

**Problem.** "Allow notifications" often did not enable the alert and drivers got fined (R3). Reminders are the #2 wish (R3).

**Now.** Already good: check-in schedules the reminder automatically (`actions.ts:169, 195`), the Parked screen shows "We'll nudge you at 15:30" (`parked.tsx:149`) and a "Still parked? reminder" `Switch` (`parked.tsx:233-257`). The gap is failure: `scheduleMoveCarReminder` returns `false` when notifications are off (`useNotifications.ts:52-56`), and both `actions.ts` call sites swallow it with `.catch(() => false)`, so the "Celebrate" banner can claim "We'll nudge you" when nothing was scheduled. The Switch shows an error only after a manual toggle (`parked.tsx:244`).

**Proposal.**
- Source of truth: show the reminder line only if a reminder really exists (`hasMoveCarReminder`). If scheduling failed: "Reminder is off. Notifications are blocked for ParkTill." with an "Open Settings" button (`Linking.openSettings()`), in the Celebrate card and the Reminder row. No nag modal, no repeat prompts.
- Copy when on: "We'll remind you at 4:20pm, 10 minutes before." Say "free" nowhere; just don't charge or tease.
- Where a clearway is next (#4), remind before the clearway starts ("Clearway starts in 10 min"). `reminderAt` already takes `until`, which is the restriction time.
- First-run: ask for notification permission at the first "Log my park", with a one-line reason above the system prompt ("So we can remind you before you must move"), not at launch.

**Effort S.** **Risk** low. Android exact-alarm lateness is already covered by the 10 min lead (`useNotifications.ts:50`).

## 6. Data-age honesty (R#7, R5)

**Problem.** Drivers doubt availability and stale sensors (R5): "that free spot might be gone in a few minutes".

**Now.** `agoLabel` (`free.ts:61`) exists and the sheet shows it for reports (`SpotSheet.tsx:156`, "COUNCIL SENSORS · 5 MIN AGO"), but the sheet footer is the generic "City data, may be out of date. Check the sign." (screenshot 02, `SpotSheet.tsx:101`), and the "~N free" meta line has no age.

**Proposal.**
- Meta line: "~2 free · updated 2 min ago" in the tone colour with the age in grey. Ages: "just now", "2 min ago", "1 h ago"; over 30 min turn grey and say "last seen 40 min ago"; over 3 h drop the count and show "No recent count".
- Never "live". Footer stays: "Counts are estimates. Check the sign."
- Map: no per-pin timestamps (clutter). One line in the filter panel or list header: "Council sensor data, updated 2 min ago".

**Effort S** (free.ts already has `sn.at`). **Risk** low; if sensor `at` is the fetch time rather than sensor time, label as "checked" not "updated".

## 7. Sort and filter by how long you can stay (R#5, R3)

**Problem.** AltSide-style ranking by stay length is loved (R3); ParkTill is a differentiator only if it leads with this (R5).

**Now.** A "Need N h" filter exists (`index.tsx:30-31`, chips `index.tsx:351-353`): shorter spots go yellow on the map ("Only 1h20") and disappear from the list. The list itself sorts by distance only (`index.tsx:151-152`, `nearby`), and a driver who doesn't pick a filter never sees stay length in a row.

**Proposal.**
- List rows carry the stay as the lead text ("Up to 4 h", "2 h limit", "No limit") next to "~3 free".
- A sort control in the list header (native-feeling segmented/menu): "Nearest" (default) | "Longest stay". Keep distance visible in both.
- Rename the filter section "How long do you need?" with chips "Any, 1 h, 2 h, 3 h, 4 h+" (4 becomes "4 h+"). Keep the yellow too-short pins; add the list footer "3 spots hidden: stay under 2 h" so hiding isn't silent.
- Map colour stays about free vs full (don't overload); no gradient legend.

**Effort S-M.** **Risk** low; "Longest stay" must be time-aware (arrive-later filter).

## 8. Trust line (R#6, R4)

**Problem.** Parking apps are known for fees, wallets and sign-in walls (R4). ParkTill has none; say so quietly.

**Now.** Copy exists only in settings/menu fragments; the sheet disclaimer is a caution, not a promise.

**Proposal.** One line under the first-run search and in the menu: "No account needed. No fees. We only use your location while the app is open." (verify this last sentence is true, R4). "Check the sign" stays small grey in the sheet footer, not red. Note `requireAuth('park')` (`SpotSheet.tsx:94`) gates logging a park behind sign-in; the research (R4, R6) says that is the friction to watch. Recommend letting a signed-out driver start a local timer and asking for an account only to share it.

**Effort S** (copy) / M (guest park). **Risk** low / medium (guest data model).

## Not proposed

- Per-bay pins or bay-level counts (against the product constraint).
- Streaks, badges, "you saved $X" copy, countdown urgency colours before the last 10 minutes (dark patterns).
- A paid tier for reminders (R4).

## Open questions

1. Map pills: replace "07:00" with a stay ("2h", "4h") or a clock like "7a"? Which reads faster at a glance?
2. Does the council rules data distinguish tow-away from clearway (#3)? If not, accept clearway-only tow wording?
3. Should guests (no account) be able to start a parked timer (#8)?
4. Is the "only while the app is open" location claim true for the Android park timer and Bluetooth/other features (#8)?
5. Are 24-hour times intentional for some users (e.g. a setting), or can 12-hour be the only format?
