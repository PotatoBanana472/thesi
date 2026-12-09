# Beta testing Thesi (Android, Australia)

Verified 2026-12-10 against Google Play Help (answer 14151465) and the Expo docs for SDK 58 (EAS Submit, internal distribution).

## Recommendation

Use **Google Play closed testing with a public opt-in link** as the main route. Testers install from the Play Store (no "unknown sources" warning, automatic updates), and it counts toward Google's production-access requirement. Keep an **EAS internal APK link** as a quick fallback for a few friendly testers.

| | Play closed testing (opt-in link) | EAS internal APK link |
|---|---|---|
| Tester friction | Tap link, opt in, install from Play | Download APK, allow "install unknown apps", accept warning |
| Updates | Automatic | Manual re-download |
| Needs Play Console account | Yes (US$25 one-time fee) | No |
| Counts toward production access | Yes | No |
| Build type | `.aab` | `.apk` |
| Tester management | Anyone with the link can opt in (Play "free-form" or Google Groups list; link is for the track) | Anyone with the URL can install |
| Review delay | First release on a track may be reviewed (hours to days) | None |

## The Google rule (current)

For **personal developer accounts created after 13 Nov 2023** (Google Play Help, "Testing requirements for new personal developer accounts"):

- Run a closed test with **at least 12 testers opted in**.
- Testers must stay opted in for **14 consecutive days**. Someone who leaves and rejoins restarts their 14 days.
- Then use **Apply for production** on the Play Console Dashboard. The form asks how you recruited and engaged testers, a summary of feedback, target audience / value proposition / first-year install estimate, and what you changed from feedback.
- Review is usually 7 days or less, and can be longer. Too few testers or low engagement means you keep testing.

Aim for 15-20 opted-in testers so a few drop-outs do not reset the clock. Organization accounts are not subject to this rule. Google also has separate identity/device verification for new accounts; check the Play Console for what it asks of you.

## Route A: Play closed testing

### One-time setup (user)

1. Create a Play Console developer account (personal, ~US$25 fee; identity verification required).
2. In Play Console, create the app: name "Thesi", package `com.pascal.thesi` (from `app.json`).
3. Complete the required app content: privacy policy URL, data safety form (location, email, photos), content rating, target audience, ads declaration. The app collects precise location, email and user-uploaded photos.
4. Create the Google service account for EAS Submit: follow https://expo.fyi/creating-google-service-account, grant it access to the app in Play Console, then upload the JSON key at expo.dev > Credentials > Android > your app > "Google service account key for Expo Submit" (or `npx eas-cli@latest credentials --platform android`). Never commit the key.
5. Set build-time env vars in EAS (the build reads them, `.env.local` is not uploaded). In the `production` environment, set `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_SHARE_BASE_URL` as plain/sensitive, and `GOOGLE_MAPS_ANDROID_KEY` as a secret:

   ```bash
   npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --visibility plaintext
   npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --visibility plaintext
   npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_SHARE_BASE_URL --visibility plaintext
   npx eas-cli@latest env:create --environment production --name GOOGLE_MAPS_ANDROID_KEY --visibility secret
   ```
6. **Maps key:** the Google Maps Android key is restricted by package + SHA-1. Play re-signs the app with the Play App Signing key, so after the first upload add the **App signing key SHA-1** (Play Console > Test and release > App integrity) to the key's restrictions in Google Cloud, plus the EAS upload-key SHA-1 for the APK route. Otherwise the map is blank in Play builds.

### eas.json changes needed

`eas.json` currently only has a `development` profile. Add:

```json
{
  "cli": { "version": ">= 16.0.0", "appVersionSource": "remote" },
  "build": {
    "development": { "developmentClient": true, "distribution": "internal", "environment": "development", "android": { "buildType": "apk" } },
    "preview": { "distribution": "internal", "environment": "production", "android": { "buildType": "apk" } },
    "production": { "environment": "production", "autoIncrement": true }
  },
  "submit": {
    "production": {
      "android": { "track": "alpha", "releaseStatus": "draft" }
    }
  }
}
```

Notes:
- `production` produces an `.aab` by default (the Play Store rejects APKs). `autoIncrement` bumps the remote `versionCode` each build; Play requires a higher code per upload.
- Closed testing tracks in the API are `alpha` (default closed track) or a custom track name; `internal` is internal testing (up to 100 named testers, no 12/14 requirement credit). Use `alpha` for the closed test.
- `releaseStatus: "draft"` uploads without rolling out, so you finish the release in the console. Remove it later to auto-roll out.
- The `development` profile currently lacks the `production` env; `preview` above uses `environment: "production"` so it hits the real backend.

### Commands (user runs these; the second one costs EAS build minutes)

```bash
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile production
npx eas-cli@latest submit --platform android --profile production --latest
```

Expo notes the first `eas submit` can create the first release itself (internal track by default; here the profile sets `alpha`). If Google refuses the very first API upload for a brand-new app, upload the `.aab` once by hand in Play Console and use `eas submit` from the second release on.

### In Play Console

1. Test and release > Testing > Closed testing > Create/manage the track (`Alpha`). Create a release if the draft exists, add release notes, and roll out.
2. Testers tab: create a tester list (an email list, or a Google Group). Copy the **opt-in URL** (`https://play.google.com/apps/testing/com.pascal.thesi`). Testers must be signed in to a Google account, open the link, tap "Become a tester", then install from Play.
3. Select countries: Australia (add others as wanted).
4. Collect 12+ testers, keep them opted in 14 days, ship at least one update during that time (to show engagement), gather feedback (the app has Menu > Send feedback), then Dashboard > Apply for production.

Tell testers: they must use the Google account the invite goes to, and must not leave the test for 14 days.

## Route B: EAS internal APK link (fallback)

```bash
npx eas-cli@latest build --platform android --profile preview
```

When it finishes, EAS prints an install URL (also on the build page at expo.dev). Send it to testers; they open it on the phone, download the APK, allow installing from their browser/messaging app, and accept the unverified-app warning. Anyone with the URL can install (32-char UUID in the URL); to require an Expo login, turn off "Unauthenticated access to internal builds" in the project settings on expo.dev. Updates mean sending a new link.

Limits: no credit toward the 12-testers/14-days rule, and Play Protect may warn.

## Backend/security reminders before strangers use it

- The publishable key and URL ship in the app by design; data protection is Row Level Security and the RPCs in `supabase/migrations/`. Never put the service role key in an EAS env var for the app build.
- Test data in production (test user, spot 666) should be deleted before inviting anyone.
- Sign-in on Android is email code/link (Apple sign-in is iOS only). Supabase default SMTP is heavily rate limited; with 15-20 testers consider custom SMTP first.
