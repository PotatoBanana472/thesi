# What drivers want and complain about (research, 2026-12-13)

Sources: r/melbourne and other city subreddits, Play/App Store and ProductReview.com.au reviews of PayStay, EasyPark, CellOPark, SpotAngels and ParkMobile, a Uswitch/Carwow UK survey (2025), INRIX and ParkMobile surveys, an academic study of 1,192 parking app reviews that includes PayStay, and the Melbourne sensor-app competitors. Gathered with Exa search. Reddit's own API was blocked.

## 1. Reading the sign is the main pain (Melbourne)
- The top r/melbourne parking posts are photos of signs captioned "can I park here?" Examples: "Am I stupid? How long can I park here on a Friday afternoon in January?" (779 pts, 333 comments) and "Melbourne parking be like…" (3,038 pts). In the comments people disagree about the answer. One reply: "Looking at how much debate here… the sign has failed."
- What people get wrong: am vs pm ("Is 4:30 am or pm?"), stacked plates that conflict (No Standing over 1P), clearway vs no standing ("One means fine, the other means lose your car"), seasonal or weekend-only rules, permit zones, and "is it free after 6pm?" (it varies by area, and the CBD now runs to 8 or 10pm).
- "Not that hard when you've got time to decipher, but when you're driving around looking for a park… it's pretty impossible to read on the fly."
- Clearway towing gets the most fear and the most jokes. Drivers want to know whether the car will be towed or only fined, and when the clearway starts.
- **The question drivers ask is "Can I park here, right now, and until when?"** The answer they want is yes or no plus a time, not a copy of the sign.

## 2. Being fined despite paying or trying
- "Parking ticket 3 minutes after paying" (593 pts). City of Melbourne sensors start the clock when the car arrives, not when payment starts.
- PayStay or EasyPark sessions ended early, didn't register, or had the wrong rego picked (an old car left as the default).
- Rules in the app didn't match the sign, or the time zone was wrong (an EasyPark user was fined because the app used NSW daylight saving time in Queensland).
- Uswitch survey (UK): 47% of drivers have been unfairly fined while using a parking app.
- Takeaway: show the car's state clearly ("You're fine until 4:30pm"), count down from when the car arrived, and say which sign or rule the answer came from.

## 3. Expiry reminders: the most-wanted feature, often broken or paywalled
- PayStay charges about 30–35c per SMS reminder and has no free push reminder ("isn't this just a simple countdown timer?"). CellOPark puts reminders behind Premium, and accepting "enable notifications" quietly starts a $1.99/month charge.
- On Park Smarter, ParkChicago and PayByPhone, "Allow notifications" did not switch on the expiry alert. Drivers missed it and got fined.
- In the survey's wishlist, "alerts before time expires" is #2 (33%) and "clear local restrictions and time limits" is #3 (33%).
- An NYC indie app (AltSide) that users love: spots ranked by how long you can stay, countdown timers, customisable reminders, holiday awareness, and a map coloured green (good for days) to red (move now).
- Takeaway: free reminders that are on by default, shown and confirmed at the moment of parking, plus a warning before a clearway or restriction starts, not only when paid time runs out.

## 4. Dark patterns and money: the top source of 1-star reviews
- Preloaded wallets that you always overpay into (PayStay), auto top-up, hidden service fees ("fees may apply"), and paid features that used to be free (SpotAngels).
- Silent subscriptions (CellOPark Premium, EasyPark business cold calls) that can only be cancelled by phone or on the website.
- Asking for an account, phone number or 24/7 location just to look at the rules: "I just want to check parking restrictions… doesn't allow me to log in when I don't want to share my location 24/7." "I can't even try it out without signing in."
- Repeated data breaches (SpotAngels) make people wary of parking apps that hold personal data.
- Takeaway: ParkTill's lack of payments and fees is a selling point. Usable without an account, location only while the app is in use, and no paywall on rules or reminders. Say so plainly.

## 5. Availability: wanted, but nobody trusts it
- INRIX survey: 94% want real-time availability. In practice drivers doubt it: "that free spot might be gone in a few minutes", and stale sensors.
- Melbourne already has several apps built on the City of Melbourne sensors: ParkThere (live sensors, community reports, reminders, ads plus Pro), Kerby (beta, lock a bay, Expo), ParkWhere, MelbPark and On-Street Parking CBD. All of them are CBD-only, show one pin per bay and are mostly small and new.
- Takeaway: ParkTill's "~N free per street" plus "how long can I stay" is the difference. It leads with what the driver can do rather than with a sensor dot. Don't promise a specific bay will still be free.

## 6. General app UX complaints
- Confusing, cramped interfaces. Zone codes that don't match the signs. Tiny text ("letters too small, impossible to read"). Time sliders that jump from 5 minutes to 40 hours. After paying, the app returns to the same screen, so people pay twice.
- It's hard to see that a session is active or to end it early.
- Slow or failed start: a forced update or login loop while you're standing next to the car.
- Battery drain from background location. Car-Bluetooth auto-save asks every time ("just silently save in the background!").
- Survey (UK): 35% dislike needing several apps, 27% find interfaces confusing or clunky, and 19% hit hidden fees.

## What this suggests for ParkTill (input for the design pass)
1. **Answer first:** the spot sheet or map tap leads with a big verdict, e.g. "Park here — free until 6:30pm (2P)", "No — clearway 4:30–6:30pm, towing", or "Permit only". The rule detail comes second.
2. **Am/pm and day spelled out** in plain words ("until 4:30 this afternoon", "tomorrow 7am"). Never show the sign's shorthand on its own.
3. **Tow vs fine:** clearway and tow-away get their own colour and wording, separate from an ordinary fine.
4. **Parked state as the hero:** once parked there's one clear countdown and the next restriction ("Move by 4:30pm — clearway starts"). A free reminder is on by default and confirmed on screen ("We'll remind you at 4:15").
5. **Ranked by how long you can stay:** let drivers filter or sort streets by stay length ("good for 4h+"), not only by free vs paid.
6. **Trust copy:** "No account needed. No fees. No wallet." and a short "always check the sign" note, kept quiet and not alarming.
7. **Availability honesty:** "~N free, updated 2 min ago" with the age of the data, never a promise.
8. **Fast and forgiving start:** usable straight away with no sign-in wall, big tap targets, readable type and dark mode (already shipped).
