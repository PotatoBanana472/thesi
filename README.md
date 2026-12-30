# ParkTill

A mobile app that turns confusing street-parking signs into a plain answer: **can I park here now, and until when?** Spots are shown on a map with a colour-coded verdict, the rules are decoded from the sign, and you can check in and get a reminder before your time runs out.

Currently seeded with City of Melbourne open data, with community-posted spots on top. Android and iOS (Expo), plus a small web share page.

## Screenshots

| Map | Spot sheet | Spot detail |
|---|---|---|
| ![Map](docs/screenshots/01-map.png) | ![Spot sheet](docs/screenshots/02-spot-sheet.png) | ![Spot detail](docs/screenshots/03-spot-detail.png) |

| Filters | List | Credits |
|---|---|---|
| ![Filters](docs/screenshots/04-filters.png) | ![List](docs/screenshots/06-list.png) | ![Credits](docs/screenshots/05-credits.png) |

## Features

- Map of nearby spots with pins coloured by what is allowed right now (Apple Maps on iOS, Google Maps on Android).
- Rule engine that evaluates timed, metered, permit, loading, disabled-only, no-parking, no-stopping and clearway rules against the current time, with public-holiday exceptions and "next change" text.
- Spot details with sign glyph, street-name-first labels, reported price and community votes (accurate / outdated).
- Check in at a spot (server verifies you are close), get a "move your car" notification, and on Android a lock-screen countdown.
- "Where I parked": saved on the device only (never sent to the server), with an optional photo.
- Post a new spot with a sign photo, report bad spots, block a poster, save spots, delete your account.
- Filters, search, shareable links that open a server-rendered preview page.
- Sign in with Apple (iOS) or a one-time email code/link (PKCE). Browsing needs no account.

## Tech stack

- **Expo SDK 58**, React Native 0.88, React 19, TypeScript (strict typecheck), **Expo Router** (typed routes, file-based screens in `src/app/`).
- **Supabase** (Postgres + PostGIS, Auth, Storage) in Sydney. Data access is locked down with **Row Level Security** and **SECURITY DEFINER RPCs** with an empty `search_path`: anonymous users cannot read the `spots` table directly and go through RPCs such as `spots_in_bbox`, `get_spot`, `create_spot`, `check_in`, `report_price`, `block_spot_poster` and `delete_account`. Schema changes are versioned in `supabase/migrations/`.
- **TanStack Query** for server state, **Zod** for validating rows coming back from the API.
- **Native Android module** (`modules/park-timer`, Expo Modules API, Kotlin) for the lock-screen parking countdown. It degrades to a no-op on iOS and on builds without it.
- `expo-maps`, `expo-location`, `expo-notifications`, `expo-image`, `expo-image-picker`, `expo-sqlite` (localStorage for on-device data), `expo-apple-authentication`.
- **Web share page** (`web/`): one Vercel serverless function that server-renders spot pages with Open Graph tags.
- Builds and distribution via **EAS** (see [docs/beta.md](docs/beta.md)).

## Architecture notes

- **Rules are data, logic is shared.** `src/rules.ts` holds the rule schema and evaluation (verdict, next change, formatting); `src/geo.ts` has distance and label helpers. Both are unit tested. The web page keeps a copy of the rule formatter and a test fails if the two drift.
- **Privacy by construction.** The parked location stays on the device. The poster's id is not sent to clients; blocking works through an RPC keyed on the spot. Official (imported) spots are never auto-hidden by reports.
- **Moderation.** Reports and "outdated" votes can hide community spots automatically (trigger-based); banned users are rejected by policy checks.
- **Import pipeline.** `scripts/import-com.ts` pulls City of Melbourne parking data into official spots via a service-role-only function (CC BY 4.0 credit shown in the app).
- **No secrets in the client.** Only the Supabase URL and publishable key ship in the app. The service role key is used only by the local import script.

```
src/app/        Expo Router screens (map, spot, post, report, saved, parked, settings, sign-in)
src/features/   Map, spot bottom sheet, rule editor, actions
src/ui/         Shared components and design tokens (theme.ts)
src/rules.ts    Rule schema + verdict engine
modules/        park-timer native Android module
supabase/       SQL migrations
web/            Vercel share-page function
scripts/        Data import and dev helpers
```

## Local setup

Requirements: a current Node LTS, an Android emulator/device or iOS simulator. The app uses native modules (maps, the timer module), so Expo Go is not enough: use a development build.

```bash
npm install
cp .env.example .env.local     # fill in your own Supabase project values
npx supabase db push           # apply supabase/migrations to your project
npx eas-cli@latest build --platform android --profile development   # or: npx expo run:android
npx expo start --dev-client
```

Environment variables (see `.env.example`):

| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase project (public values) |
| `GOOGLE_MAPS_ANDROID_KEY` | Android map key, read in `app.config.ts` at build time |
| `EXPO_PUBLIC_SHARE_BASE_URL` | Where the web share page is hosted |
| `SUPABASE_SERVICE_ROLE_KEY` | Import script only. Never ship it or prefix it `EXPO_PUBLIC_` |

## Scripts

| Command | What it does |
|---|---|
| `npm start` | Start the Expo dev server |
| `npm run android` / `ios` / `web` | Start and open on a platform |
| `npm test` | Unit tests (rules, geo, theme, auth links, share page, import) using Node's test runner |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | `expo lint` |
| `npm run import:com` | Import City of Melbourne data (`-- --dry-run` to preview) |

## Beta testing

See [docs/beta.md](docs/beta.md) for distributing to testers (Google Play closed testing and EAS internal builds). In the app, Menu > Send feedback opens an email to the project address.

## Data and licence

Spots come from City of Melbourne open data (CC BY 4.0) and other users, and may be wrong or out of date: always check the sign. The project is MIT licensed (see `LICENSE`).
