# Handoff (2026-12-09)

## Goal
Melbourne street-parking app **Thesi** (Expo SDK 58 + TS + Supabase Sydney, ref `jbhdlfpgipswmqpeppxt`). A spot is a street segment with a pin, label, approx_bays and rules. App email: thesi.parking.app@gmail.com.

## Done
- 40bf69b: **Lock-screen countdown (Android).** Local Expo module `modules/park-timer` shows an ongoing notification with a countdown chronometer. It starts on check-in, stops on check-out, sign-out or account deletion, and times out at `expires_at`. It is a no-op on iOS and on old builds. SDK 58 `expo-notifications` has no chronometer, so a module was needed.
- 40bf69b: **"Missing can't-park pin" bug.** The pin wasn't missing; `declutter` hid it behind a parkable pin. Pins now show "+N" for hidden neighbours, and tapping a +N pin zooms in 2 levels instead of selecting. Verified on the emulator.
- 233bac5: **Filter redesign.** The pill row under the search bar is replaced by a filter button in the search bar (`index.tsx`). It opens a panel with duration chips, "Free only" and Done. When a filter is active, a summary pill ("2h+ · Free") and a ✕ clear button show. The summary pill and the parked chip fade out while the map pans (`Map` `onMoving` prop, 300 ms debounce). Verified on the emulator.
- Supabase Auth Site URL set to `thesi://` with the `thesi://**` redirect (user did it).

## State
- `npm test` 33/33. Tsc and lint are clean. Not pushed (68bbc62 is the latest). `brag-output/` is untracked on purpose (25 MB). Never `git add -A` at the root.
- **Dev build `com.pascal.thesi` installed** on the emulator (EAS build 3b3d29ce, has the notification icon); `com.pascal.ticked` uninstalled. Verified on it: `thesi://` magic-link sign-in (test account `<test account>` via `scripts/dev-signin-link.mjs` + `am start -d`), check-in posts the "Parked" countdown notification (id 7301), check-out removes it. Light mode looks fine.

## Next
1. Done in 68bbc62 (verified on EAS build 3b3d29ce): Sign in closes itself on any sign-in. `src/app/+native-intent.tsx` returns null for `#access_token`/`#error` links; without it Expo Router pushed a 2nd map on top of Sign in and `router.back()` popped that instead. The shade shows the Θ icon in teal.
2. Done: Sign out no longer navigates (verified on the emulator: opened Saved mid-sign-out, it stayed; Menu showed the signed-out state). Delete account still goes to `/`.
3. **Then run `/brag` again** (the user wants an Instagram-ready launch video once the app is polished). Output goes to `brag-output/` (untracked).
4. Commit + push when the user asks (still unpushed). `ticked://` redirect removed in Supabase (user did it).
4. iOS Live Activity (`expo-widgets` `createLiveActivity`): wait until iOS ships. No documented countdown primitive.
5. Older items: CoM bay sensor feed, copy-from-nearby `official` filter, custom SMTP, Vercel deploy of `web/` (ask first), import cron, restrict the Maps key.

## Gotchas
- **`setSession` from the email link takes ~10–15 s on the emulator.** Wait ~20 s before you decide Sign in didn't close. JS `console.*` doesn't reach logcat; for debugging, render the value on screen and read it with `dev-ui.sh`.
- **Open the app:** Metro usually already runs on 8082; if not, `npx expo start --dev-client --port 8082`. Then `adb reverse tcp:8082 tcp:8082`. GPS: `adb emu geo fix 144.9641 -37.8098`. Restart: `am force-stop <pkg>` plus `monkey -p <pkg> -c android.intent.category.LAUNCHER 1`.
- **Fast refresh can leave Map state stale** (no +N shown). Force-stop and relaunch before you conclude anything.
- **Testing overdue:** use a service-role PATCH on `check_ins.started_at`. Keep `expires_at` in the future. Never fake the device clock.
- **Deep links** into the dev build are flaky; navigate in the app instead. Fresh install opens the dev launcher: type `http://localhost:8082` and Connect. The dev-tools gear can cover the account button; drag it down.
- **Check-in stuck "busy" on the emulator** = waiting on a GPS fix. Send `adb emu geo fix` again (must be within 150 m of the spot).
- **UI dump:** `sh scripts/dev-ui.sh N`. **Screenshots:** Bash `adb exec-out screencap -p > f` (PowerShell corrupts it).
- The hook blocks heredoc file writes. Use the Write tool for scratch scripts, then run `node --env-file=.env.local <script>`.
- **Don't close the filter panel in `onMoving`.** The map moves by itself after it loads, so the panel would close and taps would fall through to the pins.
- **Red is reserved** for can't-park and overdue. Declutter priority: selected, then parkable, then can't-park, then filtered-out.
- **SECURITY:** never print `.env.local`, `expo config --json`, or the Management API token. Never touch `ios/` or `android/`.
- **DB:** `npx supabase db push --remote --dry-run`, then `--remote --yes`.

## Key files
`modules/park-timer/` (native timer), `src/hooks/useNotifications.ts`, `src/features/actions.ts`, `src/features/Map.tsx` (declutter/+N/zoom), `src/app/index.tsx`, `src/geo.ts`, `src/rules.ts`, `supabase/migrations/`
