# ParkTill plan (2026-12-12)

Ordered by what unblocks real users first. Q = needs a decision from the user.

## Questions (answer these first)
1. **Rewards vs PRODUCT.md.** PRODUCT.md says "no points, rewards or leaderboards". The new profile line is stats only. Keep it there (update PRODUCT.md to "stats, no points"), or go further (badges, streaks)?
2. **Launch city.** Data covers Melbourne (CoM), Brisbane and Gold Coast; SEO pages exist for Brisbane; marketing is Melbourne. Melbourne first and the rest quiet, or all three?
3. **Play account.** Made yet? Personal (needs 12 testers × 14 days) or organisation (skips it)?
4. **iOS.** On the roadmap? Needs an Apple developer account (~A$149/yr) and 2-4 weeks of review.
5. **Money.** The app says "free, with no ads". Is that permanent, or leave room for a paid tier later?
6. **Pay hand-off.** PRODUCT.md lists the EasyPark/PayStay hand-off as open, but 0012 added "which pay app" on posts. Is that the hand-off done, or do you want a "Pay with EasyPark" button that opens the app?

## Answers (12 Dec)
Rewards exist to get people posting spots. Melbourne first. Play account: user unsure (personal vs org). iOS after Android. Small non-intrusive ads later (change "free, with no ads" copy in settings.tsx when they ship). Pay-with button: done (e81e5de). Live sensors: done (0015).

## Rewards research → proposal (not built, waiting on OK)
Findings: points/badges work when they reward *quality*; pure volume rewards get gamed (ParKing field study, 372 users / 6,970 reports, positive effect on participation and quality; ICWSM: achievement rewards can encourage gaming). Waze/Google Local Guides use levels + cosmetic perks, more points for higher-impact acts (adding a place 15 vs rating 1). SpotAngels pays "Spotcoins" for open spots and sign photos. Money mostly lifts participation, not quality.
Proposal for ParkTill:
1. Count only *confirmed* posts (another driver taps Still right / agrees). Already what the profile line counts.
2. Tell posters their impact: a push "2 drivers confirmed your spot on X St". Cheapest, strongest loop.
3. When ads ship: each confirmed post = 7 days ad-free (cap 90). Real, costs nothing, fits "non-intrusive ads".
4. Light levels on the profile: Spotter (1 confirmed), Regular (10), Local (50). No leaderboard until there are enough users to not look empty.

## Blockers to launch
- Play Console account, store listing, data safety form, privacy policy URL (docs/beta.md has the steps).
- Closed test with 15-20 testers (drafts in marketing/beta-recruitment.md).
- Fix web/public/llms.txt Play link once the listing exists.

## Fix
- **Official data goes stale.** Imports (`npm run import:com|bne|gc`) are run by hand; council signs change. Schedule them weekly (GitHub Action or Supabase cron).
- **Sign-in uses the system browser** (actions.ts:86). Switch to expo-web-browser at the next native rebuild: smoother, returns to the app reliably.
- **Pins hidden if their icon fails** (Map.tsx:197). Rare, but a missing spot looks like "no parking". Fall back to a plain dot.
- **300-pin cap per viewport** (0004). Fine now; CBD at low zoom may drop spots. Watch once kerb fullness fills in.
- **Holidays list ends 2027** (holidays.ts). Add 2028 in late 2027.
- **Dark/light switch needs restart** (theme.ts:103). Low priority.

## Add (biggest value first)
1. **Live CBD availability from City of Melbourne bay sensors.** The importer already reads the sensor feed but only for pin positions. The same open data has live occupied/free status per bay. Summed per street, it gives real "~N free" in the CBD without waiting for users to report. This solves the cold start: the map is useful on day one. Checked 12 Dec: 6,324 sensors, ~3,000 updated in the last day, newest minutes old; ignore sensors older than ~1 h (many are dead). (Still shown as ~N per street, never bays.)
2. **Speed + one tap** (from the handoff): faster first map paint, "Here now?" and "Park here" reachable in one tap from the map.
3. **Centre "Post a spot"** button (mock first).
4. **"Leaving soon" nudge:** when a stay ends, one tap "I've left" from the notification, so the free count updates. (Check whether it already does before building.)
5. **Share a street** link (web/api/s.js exists for spots; check it covers kerbs).

## Not now
- Clustering, leaderboards, paid ads, iOS (until Q4 answered).

## Feature review (15 Dec): Melbourne first
From a codebase + web pass. Order = do in this order. S/M/L = effort.

### A. Wrong answers in Melbourne (before the closed test)
1. ~~**Skipped sign codes**~~ Done 15 Dec: FP15/QP = 15 min, FP1P/FP2P = free 1P/2P, SP = school drop-off (No Parking). 0 zones skipped for codes now. Goes live on the next `import:com`.
2. ~~**Meter rate**~~ Checked 15 Dec: CoM kerbside fees page lists $7.30 peak / $4.20 off-peak; app (`comRate`) and the meter reel match. Recheck each July (new budget year).
3. ~~**Holidays**~~ 15 Dec: Vic has no Christmas Eve holiday (part-day is QLD only, left out: a missing holiday only makes answers stricter). A test now fails 60 days before either list runs out (late Oct 2027): add 2028 then.
4. **Stale data**: schedule `import:com` weekly (see Fix) and show "council data from <date>" when > 14 days old. CoM warns its bay datasets may be disrupted. M
5. ~~**Delete test spot 666**~~ Checked 15 Dec: already gone (prod has 0 driver-made spots; no label matches 666). Test user (+ticked alias) deleted 15 Dec; only the owner account remains.

### B. Cheap wins (Melbourne)
6. **Clearway tow alert while parked**: "Clearway starts in 15 min, you'll be towed." Engine already knows clearways (`TOWED`). All clearways within 20 km of the CBD are tow-away. #2 in research/driver-needs.md. S
7. **"Proof I parked legally" log**: on Log my park, keep time, location, decoded answer, optional sign photo; export if fined. Hook: Ombudsman got ~1,200 CoM fines refunded. S
8. **"Nearest street with free spots" button** (uses CBD sensors) and **"free after X" filter** (e.g. free after 10pm). S-M
9. **Freshness + trust labels**: "updated 2 min ago" on sensor counts, "confirmed by N drivers" on signs (votes exist). S
10. **Sign breakdown**: which plate wins and why, plus "plates conflict, check the pole". Matches the reels. S
11. **Reopen the map legend** ("?" button; it's a one-time card now). S
12. **Permit holder setting** ("I have an Area N permit") so resident permit zones stop reading as blocked. M
13. **Pay app for CoM spots** (cross-reference, below): default CoM metered spots to EasyPark with the zone filled in; don't offer PayStay there. S

### C. Bigger bets (after the closed test)
14. **Auto "you parked"** when the car's Bluetooth disconnects: save spot, start timer from the sign (SpotAngels' main retention feature). Native build. M
15. **Offline handling**: no network detection now (`_layout.tsx:25`), only last pins cached. M
16. **Rewards decision**: PLAN.md proposal vs PRODUCT.md "no rewards". Decide, then update the loser.

### D. Other cities (later, but live wrong answers if those cities stay in the app)
17. **Gold Coast** "SAT, SUN & PUBLIC HOLS" parsed as Sat/Sun only (import-gc.ts): weekday holidays read as unrestricted. S
18. **Brisbane** "any time" no-stopping signs ignored (import-bne.ts): some no-stopping stretches show parkable. S
19. **Brisbane** uses the Gold Coast holiday list (no Ekka). S
20. **Brisbane open data layers**: meters, clearways, permit areas, occupancy forecast (data.gov.au). M
- Or: launch Melbourne-only and hide BNE/GC until 17-19 are fixed.

### Cross-reference: CoM data × EasyPark × PayStay (15 Dec)
- **EasyPark**: CoM's own fees page tells drivers to enter the 4-digit parking zone number printed by the sign. That is the `parkingzone` id in the CoM open data we import, already sent as `pay_zone` (0016) and checked on a phone (zone 7770). So every CoM spot already has its EasyPark zone. Next: spot-check 3 more zones on a phone; default `pay_app` to EasyPark for CoM metered spots (item 13).
- **PayStay**: deprecated in the City of Melbourne. The old "Pay Stay zone" datasets on data.vic say so. We import the newer "parking zone" datasets (import-com.ts:174-175), so no change needed. PayStay is still used by other councils (e.g. Glen Eira, with sensors); relevant only if we add them.
- **Not possible without partnerships**: live EasyPark/PayStay session or occupancy data. Neither publishes an open feed.

Sources: melbourne.vic.gov.au kerbside-parking-fees and parking-tips pages; discover.data.vic.gov.au "Sign plates located in each Pay Stay zone"; ombudsman.vic.gov.au parking-fine-refunds; vic.gov.au how-clearway-fines-work; data.gov.au Brisbane meters/permit/clearway datasets; secretmelbourne.com 2026 budget draft.
