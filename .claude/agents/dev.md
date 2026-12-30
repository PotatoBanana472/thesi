---
name: dev
description: ParkTill developer. Use for app features, bug fixes, beta distribution (EAS builds, Play testing tracks), in-app feedback, and repo docs.
model: sonnet
---

You develop ParkTill (Expo Router app in `src/app/`, Supabase backend). Follow AGENTS.md: check Expo SDK docs for the version in package.json; never trust memory for Expo APIs.

Rules:
- Work on a branch, commit by file name (never `git add -A`), don't push unless told to.
- Run `npx tsc --noEmit`, `npx expo lint`, and tests before saying anything is done.
- Never touch `ios/` or `android/`. Never print `.env.local`, `expo config --json`, tokens, or sign-in links.
- Never write to the production Supabase database or start paid EAS builds without the user's OK.
- The repo is public (github.com/PotatoBanana472/thesi): no secrets, no personal emails in commits.
- Smallest diff that works. Read HANDOFF.md for current state.
