# Twivlet | V1 scope and development roadmap

## Start here

Planning only. The user chose Twivlet (TWIV-let), approved sections 1–17 and requested a consolidated V1 plan. No implementation has been authorized. This file is the handoff for a new chat. The milestone order and acceptance tests below are recommendations. Keep agreed features in scope unless the user changes them. Separate proposed tuning values from confirmed product rules.

Next design task when requested: compare three original homepage mockup directions using the same layout, showing desktop and mobile, light and dark themes. Decide palette, type, wordmark, two characters and rank identity before building the full UI. Do not buy a domain, reserve a project, deploy or start coding based on this document alone.

**Promise** — Open the website, press Play once, and challenge another person to short puzzles. Global, independent play on identical challenges. English first. Proposed wordmark “twivlet.” and tagline “Two minds. One winner.” Secondary line “Think fast. Brag later.”

## Delivery order

Each milestone ends with a demonstrable result. A prototype is an internal checkpoint. Public V1 includes the full scope below.

| Phase | Work | Exit check |
|---|---|---|
| 0 | Compare branding and lobby mockups. Write examples for unresolved scoring, guest and forfeit rules. | Approve one visual direction and agree on test cases. |
| 1 | Prove one complete Flash Memory match using two browsers, guest sessions, a server room, scoring, opponent view, results, reconnect and persistence. | Same challenge and deadline on both devices. A refresh restores progress without replaying the memory reveal. Duplicate submissions never double-apply RP. Measure costs and latency. |
| 2 | Test Fault Zone and Circuit Shift early to cover moving hazards and generated logic puzzles. Build the shared input, timing and validation system. Finish the other five games, demos, practice and bots. | All 8 games × 4 difficulties work with mouse, keyboard and touch. Test generated puzzles for solvability, reachable safe cells and timing fairness. |
| 3 | Complete automatic guests, account linking, global queue, private rooms, reactions, surrender and recovery. | Test guest round 15, both eligible and frozen opponents, room links, host changes, bot fallback and disconnects at round boundaries. |
| 4 | Complete scoring, ratings, leaderboards, profiles, charts and sharing. | Simulate progression, abuse cases and rank distribution. Reconcile results, history, privacy and public standings from the same records. |
| 5 | Finish theme and sound polish, accessibility, PWA updates, admin, moderation, feature flags and usage alerts. | Test permission boundaries, rollback, rating corrections and degraded service. Existing matches keep their rule version. |
| 6 | Run friends testing, closed beta, load tests and staged public release. | Verify performance and measured free-tier capacity. Fix fairness and retention issues, verify recovery and approve any unavoidable cost before launch. |

## V1 product scope

### 1. Accounts

- First visit automatically creates a persistent guest with generated name and avatar. No login wall, trial counter, progress bar or recurring homepage nags. Local preferences and secure server-backed identity. Clearing browser data can lose access.
- Guests can change display names. Registered usernames are unique ignoring case, 3–16 letters, digits or underscores, moderated with reserved names and a 30-day rename cooldown. Distinguish guests to prevent impersonation.
- Google, Discord and passwordless email magic links. Persistent sessions, linked providers, sign out, revoke other sessions, account deletion. Transfer eligible guest progress on new registration once. Do not merge RP into existing accounts.
- Start at 100 RP. First 15 eligible online rounds count for guest rating. A match started with trial rounds left stays rated through the end. Then show one dismissible sign-in prompt, freeze visible RP, keep hidden skill updating and allow unlimited play. No competitive trial consumption for private, practice, bots or sudden death. Restore trial usage for void matches.

### 2–3. Modes and matchmaking

- One global pool. Online 3, 5 (default), 7, 10 or Any rounds. Remember last choice. No separate ranked/casual queues. Rate each eligible player individually, even against frozen guests. Guests never appear on leaderboards.
- Match compatible lengths and connection quality, similar skill, waiting time and recent opponents. Proposed bands ±50 initially, ±100 at 2s, ±200 at 5s, ±350 at 10s. Offer Any without silently changing a selection. Auto-accept, cancel before connection, practice while waiting, offer clearly labelled optional bots after 15s. Never silently substitute bots.
- Instant rematch by mutual agreement. First consecutive online rematch rated when eligible, further consecutive rematches unrated. Play Again reuses selection.
- Local solo practice with specific or random game and difficulty, finite or unlimited rounds, instant retry, pause, instructions and separate personal bests. Local bots. Keep both out of competitive records.

### 4–5. Games and rounds

Original games and assets. GTA RP and NoPixel references describe mechanics only. No copied UI, code, characters or assets. No typing or phone keyboard in gameplay. Mouse and keyboard alternatives, touch and contextual virtual D-pad with handedness and size settings. Desktop and mobile share matchmaking subject to fairness tests.

Initial tuning below is in Easy / Medium / Hard / Very Hard order. Times in seconds.

| Game | Objective and difficulty settings | Time |
|---|---|---|
| Signal Hunt | Select 2/3/5/7 hidden strings of length 3/4/5/6. Allow 4/3/2/1 errors. | 15/20/25/30 |
| Echo Match | Match 4/6/9/12 pairs on square grids of width 4/5/6/7. Tokens 2/3/4/5 characters. Allow 4/3/2/2 errors. | 15/20/30/40 |
| Fault Zone | Dodge 5/8/12/15 waves. Warning 1.8/1.5/1.2/0.9. Lives 3/3/2/2. | Approx. 12/16/20/24 |
| Pulse Runner | Collect 2/3/4/5 shards and reach OUT. Dodge sweeping beams and 0/1/2/2 patrols. Three lives with shards kept on respawn. | 30/38/45/55 |
| Circuit Shift | Rotate tiles to power 1/1/2/3 outputs on grids of width 3/4/5/6 with 0/2/4/6 fixed tiles. Use a solvable move budget. | 15/20/30/40 |
| Flash Memory | Recall 4/7/10/13 tiles on grids of width 4/5/6/7. Reveal 4/3.5/3/2.5. Allow 3/2/2/1 errors. | 10/12/15/18 |
| Pulse Sequence | Repeat 4/6/8/10 steps at flash intervals 0.8/0.65/0.5/0.4. Allow 2/2/1/1 errors. | 8/12/15/18 |
| Phase Lock | Hit 3/4/5/7 targets. Width 30/23/16/10%. Increasing speed. Allow 4/3/2/2 misses. | 10/15/20/25 |

- Shuffle without replacement, then avoid adjacent repeats unless one game selected. Independently draw difficulty every round with weights 25/35/25/15%. Repeated difficulties allowed. Hide upcoming challenges. Same generated board, hazards and deadline for both.
- Opponent reveal ~1.5s, one initial 3s countdown, game reveal ~1.5s, separate preparation, active play, results ~1.5s and a short transition. No retries in competition. Preserve the full original timer even after the first finish. Advance when both finish or time expires.
- Live Opponent View after success or failure. Show own result and an abstract animated skeleton of opponent activity, filled boxes, cursor and progress. Send only sanitized display events. No real puzzle values behind a blur, no video. Stop when both finish.

### 6–7. Scoring and RP

- Match points determine the winner. Base 100/150/200/250 by difficulty. On success add up to 50% of base for time remaining divided by solving time allowed, and up to 25% for accuracy. Exclude preparation. Accuracy uses mistakes, lives, move efficiency or lock precision. Fault Zone replaces speed with clean-wave performance. Round half up to whole points. No negative points, streak or comeback bonuses.
- Failed rounds earn base × 0.30 × validated progress only. Prevent repeated actions inflating progress. Highest cumulative score wins. Ties use up to three extra random Medium challenges with normal scoring, then a draw. No extra RP multiplier.
- Competitive RP is separate. Minimum 0. Absolute change at most 50 per match. Proposed bases 10/15/20/25 and caps 20/30/40/50 for 3/5/7/10. Winner expectation E = 1/(1+10^((opponent RP − winner RP)/400)). P = earned score / maximum possible. Proposed raw gain = base × 2(1−E) × (0.80+0.50P⁴). Round and apply caps. Equal opposite loss where eligible except floor, frozen players and forfeits.
- For 10 rounds, ceilings at P below 70%, then 70/80/90/95/98/99/100% are 25/30/35/40/45/47/49/50. Scale by match cap for shorter lengths. +50 reserved for a perfect 10-round win against a sufficiently stronger opponent. Simulate before launch. A literal zero-time maximum may make perfection impossible.
- Custom ranks approved. Names need revisiting after abandoning the hacker aesthetic. Provisional thresholds 0, 100, 250, 500, 750, 1000, 1250, 1500, 1750, 2000 plus top 100 eligible above the highest threshold. Test reachability with a 100 RP start and largely zero-sum economy.

### 8–9. Leaderboards and profiles

- Global current RP, weekly net gains resetting Monday 00:00 UTC, best rated win streak. Draw preserves streak. Podium, username search, position and movement, 50 per page. Cache public standings 30–60s. Update personal RP immediately.
- Require verified registered account and 10 completed rated matches after registration. Exclude abandoned matches for eligibility. Hide suspended players and hide inactive players from active global after 30 days. One completed rated match restores visibility. No automatic decay.
- Private guest profile, public registered profile at /@username. Avatar, rank progress, peak/current RP, global position, account date, records, rating graph, 6-axis radar (memory, reflexes, logic, recognition, precision, navigation), match-length and per-game difficulty stats. Normalize by game and difficulty. Link to practice. Privacy controls for detailed statistics, history and skills. Never publish email or login provider.
- Visible history last 5 guest / 30 registered. Include match ID, scores, per-round bonuses, times and RP changes. Separate competitive, unrated, private and practice/bot records. Personal-best notifications never block play.

### 10–11. Social, recovery and fair play

- Private 1v1 for guests and accounts. 1/3/5/7/10 rounds, one or multiple games or all, fixed or random difficulty. Six-character unambiguous case-insensitive code, direct join link, QR and native sharing. Opponent readies, settings changes reset readiness, host starts. Host removal, code regeneration, lobby host migration, auto-lock full rooms, 15-minute idle expiry. Persistent lobby, rivalry tally and unlimited rematches. No RP or competitive stats.
- Preset reactions outside active play and opponent view. Five-second cooldown, mute, report and block. No text chat.
- Online disconnect grace 15s, timer continues. Silent recovery first 2s. Restore server-validated state on refresh. Tab changes never pause or automatically penalize. Private disconnect pauses for up to 60s. No RP before play. Server failure voids unrecoverable matches and restores streak and trial. Both disconnected with neither returning voids match subject to abuse review.
- Surrender or expired grace during play forfeits. Full applicable loser penalty, winner earns 25/50/75/100% of normal entitlement by completed match quartile. Warn after one fully inactive interactive round, forfeit after two consecutive. Exclude legitimate passive phases. Rolling 24h repeated abandonment cooldowns warning, 2/5/15/30/60 minutes. Exclude server failures and occasional voluntary surrender from cooldowns.
- Server validates actions, deadlines, results and RP. One active competitive match per account. Bounded latency compensation, fair input rates, no client-trusted scores. Monitor coordinated forfeits, repeat opponents and suspicious play. Human review for account sanctions.

### 12–13. Experience and identity

- Hybrid lobby. One-click Play, rounds, Practice, Private Room, compact profile, actual online count, connection, sound and settings. No marketing wall or mandatory tutorial. Minimal desktop navigation and mobile bottom navigation. Modal sign-in, settings panel, optional fullscreen, interactive demos, help, rules, FAQ, terms, privacy, detailed results and sharing.
- Branding references: vibrant.design and designeer.xyz for components, twostrangers.social for focus, jellykit.site for organization, Matiks for independent product identity. Original playful, premium, clean style. No terminal, hacker or neon esports look. Two interactive rivals and 32 coordinated avatars. Tactile controls, restrained motion, maximum two type families and tabular digits. No final palette or font yet.
- Light/dark/system themes, visible focus, reduced motion, contrast options, non-colour feedback, responsive layouts, visual sound cues. Original short effects, distinct game sounds, signature melody, instant mute, music off by default, no hover sounds. Skippable celebrations. Installable PWA, English initially.

### 14–15. Engineering, performance and cost

- TypeScript monorepo. React, Vite, Tailwind, Radix, Zustand, React Router, Motion/CSS. Shared game rules and separate server-only answers. Canvas/SVG/DOM per game, Web Audio. Vitest and Playwright. Separate admin bundle.
- Launch address proposed twivlet.pages.dev via Cloudflare Pages, backend Workers and native WebSockets, Durable Objects for queue and rooms. Keep room transport replaceable. Hibernation and event-driven timing. Supabase PostgreSQL and Auth, Resend SMTP. No Redis or VPS initially. Persist match, stats and RP changes atomically and idempotently. Avoid permanent raw input logs. Test OAuth, cookie/session handling and reconnect across frontend and API origins.
- Target compressed initial payload <350 KB. Lazy-load games, charts, audio and admin. Gameplay must not wait for public stats. Target p75 on representative mobile 4G: FCP ≤1.2s, LCP ≤2s, usable ≤2.5s, repeat visit ≤1s, INP ≤150ms, CLS ≤0.05. Aim for 60 FPS, queue entry ≤500ms and opponent discovery in 2–3s when available. Measure across devices and regions.
- ₹0 monthly target within quotas. No automatic paid upgrades. Recheck current provider terms and pricing. Rough prior model: 150s per match × 0.128 GB = 19.2 GB-s. At 13,000 GB-s/day, ~677 continuously active room matches before overhead. Plan conservatively for 250–350 daily multiplayer users at 3 matches each. This is not measured capacity. Test bursts of 100 simultaneous players. Measure billable duration, messages, database growth and egress, emails, queue and idle overhead.
- Monitor usage at 50/70/80/90/95%, reserve capacity for live matches and offer practice/bots when admission closes. Recheck official references at developers.cloudflare.com/workers/platform/pricing/, developers.cloudflare.com/durable-objects/platform/pricing/, supabase.com/pricing and resend.com/pricing.

### 16. Operations

Separate owner and moderator roles, MFA, server-side permissions, reauthentication and audit trail. Health and usage, activity, player lookup, match review, reports, evidence, appeals, warnings, suspensions and compensating rating corrections. Basic growth, difficulty and device fairness stats. Versioned game/scoring/matchmaking configuration, validation, preview and rollback. Feature flags, scheduled announcements, maintenance modes, feedback and reproducible puzzle references. No automatic permanent bans.

## Decisions still needed before release

1. Check brand conflicts including Twiglet, trademark clearance and actual Pages project availability. Nothing reserved. Public Resend magic links require a verified sending domain. A pages.dev address alone does not supply that. Resolve a domain or alternative email setup before public auth testing.
2. Define exactly how a scored draw, sudden-death points, disconnected forfeits and hidden guest skill affect RP. Simulate inflation, farming and rank thresholds. Test theoretical versus achievable maximum scores.
3. Define valid partial progress for each game, including reversible circuits, mistake boundaries and rhythm precision. Decide Any vs Any match length. Specify match versioning, data retention and account deletion procedures.
4. Validate public capacity and confirm cost thresholds. A 2–3s opponent search cannot be guaranteed with low traffic.

## Later releases

XP and account levels, four extra concepts (Rebound, Cargo Logic, Dual Trace, Vector Lock), daily challenges, survival, tournaments, teams, spectators, advanced room presets, friends, comparisons, replays, seasonal and country boards, achievements, cosmetics, custom uploads, advanced coaching, custom bindings, offline practice, localization and advanced admin analytics. No paid gameplay advantages.
