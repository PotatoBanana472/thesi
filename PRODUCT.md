# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

One shared ParkTill look on Android and iOS, following Android (Material) conventions where the two differ. The beta ships as an Android APK.

## Users
Anyone looking for a street parking spot, in two situations:
- **Planning ahead:** checking where they can park near a destination before they leave.
- **Already there:** next to the car or circling the block, needing a fast answer to "can I park here now, and until when?".
- **Commuters:** drivers parking at train-station car parks, who need to know how full the car park is before they leave home.

## Product Purpose
ParkTill helps drivers find a street parking spot. Drivers log when they park and how long they'll stay, so other drivers can see which spots are taken and when they come free, and head for one that is opening up. Each spot also carries a decoded verdict from its sign (can I park here now, and until when), and a reminder before the driver's own time runs out. Success means a driver finds a spot faster, trusts the answer, and doesn't get a ticket; and the drivers who log their stay are what make the next driver's search work.

## Positioning
ParkTill is crowdsourced parking information, not a payment app. It doesn't compete with EasyPark or PayStay. When a spot needs paying, ParkTill can send the driver to those apps. Its own value is live, community-logged availability (who is parked where, until when), plus the decoded verdict and community-posted and community-checked spots.

## Operating Context
- Used on the street, often one-handed, in sunlight, at a glance, sometimes while a passenger navigates.
- Seeded with City of Melbourne open data. Community-posted spots sit on top, with accurate/outdated votes.
- A spot is a stretch of kerb (or a car park), not a single bay. The map says a spot is free only when a fresh council sensor or driver report backs it; otherwise it shows that you may park there, and about how many spaces it has. It never shows individual bays.
- Logging a stay asks how long the driver will stay. An "I've left" action ends the stay early.
- Each spot has an estimated capacity, set by whoever posts it and correctable by others. Logged stays can only show a spot filling up (every space logged = full), never that it has room.
- Car parks also take a quick "how full is it?" report (nearly empty, half, nearly full, full); without a recent one, a car park's room is unknown.
- Other drivers only see totals ("Full, more by 14:30"), never one person's stay or its end time.
- The filter takes how long the driver needs ("I need 3 hours") and hides spots that can't give it.
- When a stay is nearly up, a notification offers "Add 30 min" (capped by the sign's time limit). At its end, it asks "Still parked?" so a forgotten "I've left" doesn't hold the count. No background location.
- The map filters out spots where the driver can't park right now; it doesn't just colour them.
- People log out of goodwill: no points, rewards or leaderboards.
- Scope: all of Melbourne, train-station car parks included.
- Check-in is verified by distance on the server. Android shows a lock-screen countdown.
- "Where I parked" stays on the device and is never sent to the server.

## Capabilities and Constraints
- Rule engine for timed, metered, permit, loading, disabled-only, no-parking, no-stopping and clearway rules, with public-holiday exceptions and next-change text.
- Browsing needs no account. Sign-in: Google, Apple (iOS), email code.
- Expo SDK 58 with Expo Router. Native folders are generated and never edited by hand.
- **Open decision:** hand-off to EasyPark/PayStay for paid spots isn't built yet.

## Brand Commitments
- Name: ParkTill.
- Contact: ParkTill's public email only, never a personal address.
- Never use the founder's name in the product or marketing.
- Red is reserved for no stopping, clearway, can't-park, and overdue on the Parked! screen.

## Evidence on Hand
- City of Melbourne open data (seed) and community posts.
- Screenshots in `docs/screenshots/`.
- No testimonials, user counts or partnerships exist. Don't invent any, and don't imply a partnership with EasyPark or PayStay.

## Product Principles
1. Finding comes first: where is a spot free now or soon. The sign verdict backs it up ("You're good until 09:00"); neither is map decoration.
2. Readable in one glance, outdoors, one-handed.
3. Honest about uncertainty: community data shows its votes and age.
4. A complement to the paid apps, not a rival.
5. Private by default: where you parked stays on your phone.
6. Logging a stay is the give that makes the get work: it must take one tap and say plainly what others see.
