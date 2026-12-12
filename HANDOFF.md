# Handoff (2026-12-12)

## Goal
Thesi on branch `design/premium` (local, NOT pushed; PR to main only when user asks). Focus: marketing Melbourne. App is NOT downloadable yet: user has no Play dev account.

## Done
- Code unchanged since 03cda0a (`npm test` 51 pass). OTA confirmed on phone; IG/FB Christmas carousel went live Sat 12 Dec 9am.
- TikTok carousel (Sun 13 Dec 09:00 Sydney, uuid -7641152440346130142): slide 6 + caption now "Follow for more Melbourne parking" (no "link in bio"/"Free on Android"). Source marketing/xmas-carousel/index.html: `?tall` shows `.tt` spans, IG version shows `.ig`.
- Quiz reel IG+TikTok (Sun 13 Dec 18:00, uuid 852421995272880459): re-rendered marketing/reels/quiz-2026-12-13/thesi-quiz-2026-12-13-v4.mp4 (end card "Follow for more"), caption "Did you get it in 3 seconds? Yes or no below 👇". Optional pinned answer: "No. Clearway till 9:30 (tow), loading zone till 10, then 2P meter till 6:30pm."
- Reddit drafts for u/thesi_parking: marketing/reddit-drafts-2026-12-12.md (East Richmond fine comment, r/SideProject ASO comment, r/AndroidClosedTesting test-swap post template).
- Analytics 12 Dec: ~zero. IG 0-1 reach per post, 0 followers, reel 4 views; TikTok 0 views on all 5 videos (suspicious); FB no data.

## State
Nothing to commit beyond HANDOFF (marketing/output dirs stay untracked). No background processes running.

## Next
1. User: check TikTok app why 5 videos have 0 views (privacy "Everyone"? in review?). Post the 2 Reddit comments by hand.
2. Mon 14 Dec: re-check Metricool analytics (carousel vs quiz reel, ~24h data) and adjust. Strategy: no generic app-feature promos (nobody can download); Melbourne useful-fact posts.
3. User creates Play dev account (personal US$25 = 12 testers x 14 days; org = needs D-U-N-S, exempt). Then: r/AndroidClosedTesting swap post + "Melbourne Android drivers wanted" post. Fix web/public/llms.txt Play testing link (dead until then).
4. Daily: 3-5 fresh Reddit threads, draft helpful comments, no plugs until ~50-100 karma.
5. Older: Phosphor icons (needs EAS build); GC/Brisbane kerb direction; Search Console sitemap; in-app review prompt; PR design/premium -> main (ask).

## Gotchas
- Never `git add -A`: exclude brag-output*/, marketing/, .claude/agents/, .claude/skills/, .agents/, agent/, skills-lock.json, module build dirs.
- Reddit browsing: chrome-devtools MCP on www.reddit.com works (old.reddit -> login). Read `shreddit-post` attrs (created-timestamp, comment-count, post-title, permalink) + `shreddit-comment`. Sub search: /r/X/search/?q=parking&sort=new&restrict_sr=1. Scripts in scratchpad grab.js/read.js (may be wiped).
- Metricool (brand 8707894, tz Australia/Sydney): media needs public URL: Drive create_file (sha256 ref), share anyoneWithLink, `https://drive.google.com/uc?export=download&id=ID`; Metricool copies it, Drive copies deletable after. updateScheduledPost replaces whole post and changes id (uuid stays).
- Council facts (scripts/import-com.ts): 663 blocks/7,967 bays; metered 8pm Sat/Sun 441; Sat 1pm 476 metered, 446 2P; 196 weekday loading zones end 16:00 (only 175 start 07:00). No public-holiday info in feed.
- HyperFrames: `npx --yes hyperframes@0.10.25 render -q delivery -o X.mp4 .` in composition dir (~5 min, run in background).
- r/melbourne bans app promotion. Reels faceless, no voice, never reuse video. No founder name. Map shows ~N per street, never bays.
- Push / eas update / commits / prod DB / deploys / posting only with user's OK. No attribution lines. Bash hook blocks heredoc writes: use Write tool.

## Key files
marketing/reddit-drafts-2026-12-12.md, marketing/xmas-carousel/caption.txt, marketing/reels/quiz-2026-12-13/index.html, web/public/llms.txt
