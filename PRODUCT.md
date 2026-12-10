# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

One shared Thesi look on Android and iOS, following Android (Material) conventions where the two differ. The beta ships as an Android APK.

## Users
Anyone looking for a street parking spot, in two situations:
- **Planning ahead:** checking where they can park near a destination before they leave.
- **Already there:** next to the car or circling the block, needing a fast answer to "can I park here now, and until when?".

## Product Purpose
Thesi turns confusing street-parking signs into a plain answer: can I park here now, and until when. Spots sit on a map with a colour-coded verdict. Rules are decoded from the sign. Drivers can check in and get a reminder before their time runs out. Success means a driver trusts the answer at a glance and doesn't get a ticket.

## Positioning
Thesi is crowdsourced parking information, not a payment app. It doesn't compete with EasyPark or PayStay. When a spot needs paying, Thesi can send the driver to those apps. Its own value is the decoded verdict plus community-posted and community-checked spots.

## Operating Context
- Used on the street, often one-handed, in sunlight, at a glance, sometimes while a passenger navigates.
- Seeded with City of Melbourne open data. Community-posted spots sit on top, with accurate/outdated votes.
- Check-in is verified by distance on the server. Android shows a lock-screen countdown.
- "Where I parked" stays on the device and is never sent to the server.

## Capabilities and Constraints
- Rule engine for timed, metered, permit, loading, disabled-only, no-parking, no-stopping and clearway rules, with public-holiday exceptions and next-change text.
- Browsing needs no account. Sign-in: Google, Apple (iOS), email code.
- Expo SDK 58 with Expo Router. Native folders are generated and never edited by hand.
- **Open decision:** hand-off to EasyPark/PayStay for paid spots isn't built yet.

## Brand Commitments
- Name: Thesi.
- Contact: Thesi's public email only, never a personal address.
- Never use the founder's name in the product or marketing.
- Red is reserved for no stopping, clearway, can't-park, and overdue on the Parked! screen.

## Evidence on Hand
- City of Melbourne open data (seed) and community posts.
- Screenshots in `docs/screenshots/`.
- No testimonials, user counts or partnerships exist. Don't invent any, and don't imply a partnership with EasyPark or PayStay.

## Product Principles
1. The answer comes first. "You're good until 09:00" beats any map decoration.
2. Readable in one glance, outdoors, one-handed.
3. Honest about uncertainty: community data shows its votes and age.
4. A complement to the paid apps, not a rival.
5. Private by default: where you parked stays on your phone.
