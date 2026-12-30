# What drivers want from parking apps, and what frustrates them

Date: 2026-12-12. Melbourne/Australia first, then global.

## Method and limits (read first)
- `agent-reach doctor` showed Reddit/Facebook/Twitter only as "unverified". Direct `opencli reddit` returned `SECURITY_BLOCK` (403), so I skipped it.
  Facebook groups were not attempted (needs a logged-in browser session). Nothing was posted or logged in anywhere.
- What worked: Exa web search (`mcporter exa.web_search_exa`). It returns Reddit thread text with top comments, App Store review pages, Trustpilot, Whirlpool archive and EasyPark's help pages.
  Exa hit its free rate limit mid-run, so about 25 queries ran, not the full list. ProductReview.com.au and Whirlpool gave almost nothing useful.
- Ranking below is a judgement from thread count and upvotes in what I found. It is not a statistical sample.
- Quotes are trimmed; posters are not named. Scores are as seen in the search result.

---

## 1. Top 10 pain points (ranked)

### 1. Paying extra: app service fees and surcharges
Biggest and most upvoted theme. Apps add 7.5% to 11.5% on top of the council rate, and some charge for extras.
- "Paystay 7.5% service fee ... Station pier. It used to be free parking on Sundays, now it's 6.50 an hour and on top they want a 'service fee'." (117 pts) https://www.reddit.com/r/melbourne/comments/1x3j64n/paystay_75_service_fee/
- "Paystay also charges you for notifications about expiring sessions." (same thread)
- "I didn't appreciate finding out that I was being charged an extra $0.29 to remind me when my parking was about to expire." (539 pts) https://www.reddit.com/r/melbourne/comments/au1xjs/paystay_app_charges_for_reminders_be_default/
- "EasyPark. Now costing you 10% more. TL;DR: Don't use the app." https://www.reddit.com/r/canberra/comments/tswnfi/easypark_now_costing_you_10_more_tldr_dont_use/
- EasyPark itself states "service fee of up to 11.5%", plus optional SMS reminders at $0.09. https://www.easypark.com/en-au/help/payment-pricing/what-s-the-cost-of-using-easypark

### 2. Can't find a spot / "no free parking exists" (the hunt)
- "City of Melb and free parking are mutually exclusive terms. Good luck and expect to pay." https://www.reddit.com/r/melbourne/comments/1jk8li7/car_parking_in_melbourne/
- "I got into the city by 7:30 to start parking spot hunting... Only to find they were all already full!" https://www.reddit.com/r/melbourne/comments/j64sdm/parking_in_the_cbd/
- "It took me a whopping 45 minutes!" to find street parking at 10pm. https://www.reddit.com/r/Entrepreneur/comments/19dfzhk/seeking_advice_on_creating_an_app_for_realtime/
- Useful answers are local knowledge: "Free after 6.30pm" on named streets. https://www.reddit.com/r/melbourne/comments/1dbpk3f/cbd_free_parking/

### 3. Signs are confusing or contradictory, so people get fined or towed
- "there is a major conflict between the middle 'no standing' and the bottom '1 hour parking'." https://www.reddit.com/r/melbourne/comments/1ag5scf/2pm_today_can_i_park_here/
- Sign said 1P to 7.30pm; a second panel added a meter hour: "P Meter 7.30pm - 8.30pm". https://www.reddit.com/r/australia/comments/2musgh/deceptive_parking_signs_in_melbourne_resulting_in/
- "Does a parking sign that says 2P mean I can only park for a maximum of 2 hours?" https://www.reddit.com/r/melbourne/comments/4unxvd/does_a_parking_sign_that_says_2p_mean_i_can_only/
- "Will I be alright to park here for an hour if I am not a resident with Area 1A or 1B permits?" https://www.reddit.com/r/melbourne/comments/1ola53a/how_is_this_enforceable/

### 4. Clearway / tow-away stings (fine plus tow, hundreds of dollars)
- "had to pay $470 to get it back, but now the council is trying to fine me an additional $200 on top". https://www.reddit.com/r/melbourne/comments/16rekaj/so_i_accidentally_left_my_car_parked_in_a/
- "$185 ... and also the $380 tow-away fee ... I didn't notice there was a small line on top of the sign". https://www.reddit.com/r/melbourne/comments/11ev6vr/infringement_notice_for_stopping_on_a_clearway/
- "We were too focused on the graffiti and sticker and did not notice the part above it actually shows tow away after 4." https://www.reddit.com/r/melbourne/comments/173km5f/parking_sign_vandalised_pay_the_fine/

### 5. Paid in the app but still fined (app failure or user error)
- "I came back later that night before my parking had expired and I had a ticket" (had screenshot of payment). EasyPark App Store review, Sep 2025. https://apps.apple.com/au/app/easypark-parking-made-easy/id449594317
- App needed an update at the car park: "paid for the parking at 9:48 ... got a ticket at 9:45." (140 pts) https://www.reddit.com/r/newcastle/comments/1i737ho/forcing_people_to_use_easypark_is_beyond_stupid/
- "Parking infringement even though I paid, wrong rego entered on PayStay." https://www.reddit.com/r/melbourne/comments/1qaeswn/parking_infringement_even_though_i_paid_wrong/
- "Easypark has worked like once out of the 4 times I've tried to use it too." https://www.reddit.com/r/melbourne/comments/x23wof/why_did_we_need_another_parking_app/

### 6. Too many apps (one per council) and app-only payment
- "We're going to end up with 4 or 5, going to end up uninstalling and just going back to paying at the meter." (same thread as #5)
- "Different councils, different contracts, different vendors." (top comment, same thread)
- "Parking is cheaper, but only if you download their shitty app. ... the app doesn't even work." (102 pts) https://www.reddit.com/r/melbourne/comments/1rby0yy/parking_is_cheaper_but_only_if_you_download_their/
- "a pretty large portion of the population without smart phones, forcing everyone to download a third party app ... is a disgrace." (Newcastle thread above)

### 7. Account friction, balances and shady billing
- "The big paystay scam is you have to prepay and maintain a balance with them and can't just PAYG." (PayStay fee thread above)
- "Bastards still have $11.00 of mine they won't release ... Took a month to get my money back." https://www.reddit.com/r/melbourne/comments/tkuze8/will_you_miss_paystay_finishing_up_in_melbourne/
- EasyPark cold call upgraded someone to "Business Premium: $9.90 a month ... no mention of a monthly charge on the call". https://www.reddit.com/r/melbourne/comments/1g5anko/easypark_cold_call_just_be_wary/
- "Does not accept international credit cards ... In the middle Melbourne, full of tourists." (EasyPark App Store, 2024)

### 8. Stale or untrustworthy data (crowdsourced and scraped rules)
- SpotAngels "showed two 'free of charge' strips in my neighbourhood that will both get you an $80 ticket within an hour." https://www.reddit.com/r/TorontoDriving/comments/vdoc31/anyone_using_spotangel_to_look_for_a_parking_spot/
- "Part of the issue with spot angels is that it's user generated information and ... 75% of the time I couldn't determine" https://www.reddit.com/r/longbeach/comments/1nhmd8g/would_you_use_a_free_app_to_avoid_70_street/
- Parkopedia: "the actual cost of parking is incredibly inaccurate ... best using this as a guide". https://apps.apple.com/gb/app/parkopedia-parking/id409340361
- "street parking restrictions can and do change." https://www.reddit.com/r/sydney/comments/w4jspz/are_there_any_apps_for_finding_good_parking/

### 9. Running out of time / forgetting to move (timer anxiety)
- "I have parking anxiety, and if I'm stuck at an appointment longer than expected ... I usually end up spending more money than I need to." (EasyPark App Store, praising live extend/stop)
- "I just use a phone alarm, it works 100% of the time." (67 pts; the bar a reminder must beat) https://www.reddit.com/r/longbeach/comments/1nhmd8g/would_you_use_a_free_app_to_avoid_70_street/
- "The RinGo app wouldn't let me pay for parking past 6:30pm" then a fine. https://www.reddit.com/r/drivingUK/comments/1mb18oa/got_parking_fine_but_app_didnt_let_me_pay_for/

### 10. Shrinking supply and hoggers (resentment, not fixable by an app)
- "Everywhere in the city is suddenly metered parking until 10pm, even on sundays! I used to be able to find free parks easily after work." https://www.reddit.com/r/melbourne/comments/1gxus6r/melbournes_parking_self_destruct/
- "Hilux, Triton, generic utes and tradie vehicles everywhere. None moved for the entire time". https://www.reddit.com/r/melbourne/comments/j64sdm/parking_in_the_cbd/
- Fake QR codes on pay machines (Perth, 77 pts): "Do not scan any of these qr codes". https://www.reddit.com/r/perth/comments/1nj796s/joondalup_parking_app_scam/

---

## 2. What people say they want (and their wording)
- **Where can I park, and for how long.** "any parking apps that show where there's P1/P2/no parking limits?" https://www.reddit.com/r/sydney/comments/w4jspz/are_there_any_apps_for_finding_good_parking/ ; "hard to know which streets offer long enough parking" https://www.reddit.com/r/sydney/comments/6n7h1a/kerbside_parking_mapapp/ ; "no other way to zoom into a map and see which parking spots are free for X amount of time" https://www.reddit.com/r/AskNYC/comments/155snzb/find_parking_app/
- **Rules explained in plain words.** A Melbourne solo dev's launch pitch (96 pts): "I get anxiety trying to decipher those 4-panel parking signs ... It interprets the rules for you". https://www.reddit.com/r/AussieFrugal/comments/1pn1my2/finally_built_something_to_help_dodge_parking/ Note: this competitor, "ParkThere", also claims real-time spots. Worth looking at.
- **Live availability.** "Why doesn't a live street parking finder app exist yet?" https://www.reddit.com/r/AskTechnology/comments/b47j5e/why_doesnt_a_live_street_parking_finder_app_exist/
- **Pay only for time used, stop or extend remotely.** "you tell it when you leave and it stops charging straight away". https://www.reddit.com/r/Launceston/comments/1drqqvk/is_it_better_to_buy_a_parking_ticket_than_using/
- **Free reminders.** Now table stakes; charging for them caused a 539-pt backlash.
- **Proof and trust.** People screenshot payments "because I was wary".
- Words people use: "free", "P1/P2", "how long can I park", "clearway", "tow", "tradies", "service fee", "rort", "scam", "just let me pay at the meter".
- Also seen: accessible bays, early-bird car parks, cheaper alternatives to CBD prices.

## 3. Complaints about existing apps
- **EasyPark (AU):** fee up to 11.5% (2022 Canberra: 10%, 2.5% on subscription); pushy business-upgrade call ($9.90/mo); "paid but fined" claims; app update blocks payment at app-only car parks; no international cards; Fremantle overnight tickets silently end 23:59 (review). Positives: "very user friendly", pay only for time used. App Store about 4.8 (34K) but Melbourne threads are mostly hostile.
- **PayStay:** 7.5% fee at Station Pier; $0.29 reminder fee by default; prepaid balance and slow refunds; wrong-rego fines. Left City of Melbourne in 2022.
- **PayByPhone/RinGo (UK):** extension not recorded then fine; app refuses time on event days.
- **SpotAngels:** crowdsourced rules wrong or unclear; "free" strips that earn tickets; ignores seasonal changes. Still praised in the US as the only "what's allowed" map.
- **Parkopedia:** prices and restrictions inaccurate ("Rates aren't as stated on app", Trustpilot 3.0 on 130 reviews); fiddly time setting. Good car park coverage.
- **Council apps generally:** one per council; app-only car parks; QR scams.

---

## 4. Does ParkTill fix each pain point?

| # | Pain point | ParkTill today | Smallest change |
|---|---|---|---|
| 1 | Service fees | Partial. ParkTill is free and "Pay with" only hands off, but the fee still happens in the other app. | On the Pay button show "EasyPark adds up to ~11.5%. Meter here? Pay at the meter." |
| 2 | Hunting for a spot | Partial. "~N free" plus CBD sensors; outside CBD relies on reports. | Show "updated X min ago" or "no data"; a "nearest street with free spots" button. |
| 3 | Confusing signs | Mostly. Rules per street exist. | One plain line computed from current time: "Now: 2P until 6pm, then free. Tow-away after 4pm." Flag "panels conflict, check the pole". |
| 4 | Clearway tow/fine | Partial. Clearways shown; no warning. | Banner and notification when parked in or near a clearway window. Reuse the park timer. |
| 5 | Paid but fined | No (ParkTill is not the payer). | After Pay hand-off, prompt "Screenshot your receipt, check your rego" and store a time/place note. |
| 6 | Too many apps | Partial. Pay button opens the right app. | Pick the app by council; say "Pay at meter" where no app is needed. |
| 7 | Billing friction | N/A. | One onboarding line: "ParkTill never takes payment or holds a balance." |
| 8 | Stale data | Partial. Sensors live; rules static; reports expire. | Label every count: sensor / recent report / rules only. One-tap "this rule is wrong". |
| 9 | Timer anxiety | Mostly. Park timer with reminders. | Keep reminders free and reliable (benchmark: a phone alarm); add one-tap "I moved the car". |
| 10 | Supply, hoggers | Not fixable. | Show "free after 6:30pm / free Sunday" windows as a filter. |

## 5. Top 5 highest-value changes
1. **Plain-English "right now" verdict per street**, computed from time of day ("Park 2h until 6pm, then free. Tow-away after 4pm"). Covers pain points 3 and 4 and what users and a rival app are asking for.
2. **Clearway / tow-away warning notification** using the timer and rules. Fine plus tow runs $470 to $650 in the threads, the most emotional story.
3. **Freshness and confidence on every count** ("live sensor 3 min ago" / "driver report 40 min ago" / "rules only"). Distrust of crowdsourced data is the main reason apps get dropped.
4. **Fee transparency on "Pay with" plus a proof prompt** (screenshot receipt, check rego). Turns the number one complaint into a trust feature without ParkTill handling money.
5. **"Free after X" / "free Sunday" filter and a "nearest street with free spots" button**, so the free-parking hunt is one tap.
