# Thesi plan (2026-12-12)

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
Proposal for Thesi:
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
