# Phase 6 playtest

**Current scope** is a supervised friends test on a trusted home network. Public access remains off.

The rated multiplayer smoke test and load probe use simulated separate addresses on a disposable server. The visual suite checks shared-address play and admin review using the normal local listener.

## Host a session

1. Run `npm run beta` for one computer. For phones on the same Wi-Fi, run `npm run beta -- 192.168.1.10` with the PC's current private IPv4 address. In PowerShell use `npm.cmd` if needed. Use the printed HTTP address ending in `:4174`. Anyone on the allowed subnet can reach the game. The room code controls who joins a particular match.
2. Use separate devices or browser profiles. Choose **Private room** and share the code with one friend. Try three rounds, switch devices, and try normal matchmaking. Beta progress and messages stay in `data/beta.sqlite`. Regular guest identities and ratings stay separate. Browser preferences and practice on the beta origin may persist between sessions.
3. Compare each board, check the rival view after finishing first, reload once mid-round and try both exit controls. Compare the warning with the final RP change. Ask whether either player would play again and why. Use **Give feedback** on results to include the match ID. Leave out personal information.
4. To review messages, enroll once with `npm run beta:admin -- owner` in a private terminal following the [operator instructions](operations.md). Use [beta administration](http://127.0.0.1:4174/admin) on the host. Record device type, game, round, issue and whether it reproduced. Keep IDs and feedback private.
5. Pause new games before shutdown, let active matches finish and stop with Ctrl+C. Back up the stopped beta database privately before upgrades. Check that a restart restores completed results. In-progress games are held in memory and cannot survive a server restart.

## Phase 6.1 performance

The browser uses a same-origin WebSocket at `/live` for game events and picks. During play the server sends the changing move data. It sends full views on phase changes and reconnects. If the socket fails, the browser switches to server-sent events and HTTP actions for the rest of the page session. An unconfirmed tap is never automatically replayed.

Two local runs of `npm run test:load` each completed 50 simultaneous Flash Memory matches and all 10 reconnects. Each time, the extra guest was rejected at capacity and admitted when space reopened.

| Local measurement | WebSocket run 1 | WebSocket run 2 |
| --- | ---: | ---: |
| Picks | 2,490 | 2,520 |
| Pick to event p75 | 8 ms | 5 ms |
| Pick to event p95 | 16 ms | 10 ms |
| Pick to event maximum | 37 ms | 23 ms |
| Largest play event difference between seats | 6 ms | 3 ms |
| Total event payload | 1.66 MB | 1.66 MB |
| Longest event loop stall over the entire run | 534 ms | 248 ms |

The local driver measures event delivery before rendering. Puzzle difficulty and machine load vary across runs. A fresh fallback run with `npm run test:load -- --http` measured 9 ms p75, 16 ms p95 and 36 ms maximum over 2,496 picks with 3.40 MB of events. The historical spikes below cannot be attributed to HTTP alone. Startup and other work can still stall the server even when active moves are fast.

With the same five-session mobile simulation described below, p75 Play readiness reached 579 ms cold and 312 ms repeat. LCP reached 612 ms cold and 328 ms repeat. The simulation uses desktop Chrome with a phone viewport and throttled networking. Browser throttling may affect WebSockets differently from HTTP. This does not measure physical phone or production latency.

`npm run test:latency` holds a tap until after the next animation frame and an extra 180 ms. It checks for immediate neutral animation, no speculative hit, server confirmation, then a working second tap after a forced socket closure. It also checks asset revalidation.

Before deployment, integrate the intended HTTPS origin, session checks and WSS upgrade path on the host. The current listeners accept local HTTP origins only. Measure real device frame times, round trips between regions, reconnects and sustained mixed-game load there before deciding on regional queues or raising capacity.

## Phase 6 baseline measurements

Run `npm test`, `npm run smoke:all`, `npm run test:load` and `npm run test:mobile` separately. Benchmarks use disposable databases. The following is a single local Node 22.18 run. Times are milliseconds.

| Flash Memory burst | p75 | p95 | Maximum |
| --- | ---: | ---: | ---: |
| Queue POST | 278 | 349 | 368 |
| Join to paired screen event | 283 | 354 | 368 |
| Pick to matching event | 25 | 40 | 68 |
| Difference in play event arrival between seats | 2 | 3 | 4 |

101 guests connected in 1.59 s including the initial ping exchange. 100 entered together and completed 50 three-round matches in 31.7 s. The spare guest was refused at capacity and admitted afterward. All ten interrupted clients resumed. All 150 board pairs and deadlines agreed. Total RP was conserved. The server peaked at 69 MiB RSS and the SQLite file grew by 241,664 bytes. The longest event-loop delay was 698 ms. Investigate startup bursts and sustained traffic before raising capacity.

A second run also passed all match and recovery checks, including 50 stored puzzle sets and 100 device records. Queue p75 fell to 123 ms but pick-to-event p75 rose to 58 ms, p95 to 247 ms and maximum to 456 ms. The largest difference between seats reached 115 ms. The event loop stalled for up to 911 ms. Investigate these spikes before treating 50 matches as a sustained capacity limit.

The load driver runs on the same PC as the server. It uses Flash Memory to make both seats' moves reproducible. It measures event arrival, excluding rendering. Mixed-game concurrency, real network asymmetry, long sessions and player retention need separate testing.

Five fresh Chrome contexts at 390 × 844 with 80 ms simulated latency and 10/3 Mbps download/upload produced these 75th percentiles. No CPU throttling was applied.

| Lobby metric | First visit | Repeat |
| --- | ---: | ---: |
| First contentful paint | 324 ms | 80 ms |
| Largest contentful paint | 684 ms | 440 ms |
| Play visible and enabled | 658 ms | 418 ms |
| Layout shift during startup | 0 | 0 |
| Encoded page body bytes reported by Chrome | 31,458 | 67,720 |

Resource timing excludes open streams and background service worker installation. Confirm the full install size, interaction latency and startup on physical phones.

## Phase 6.2 gameplay checks

- Run `npm run smoke:boards` to replay server-generated views for both seats in all eight games. The test compares board contents, confirms that spectator input sends no moves and writes desktop and mobile screenshots to `test-results/boards/`. It uses a controlled clock and simulated transport.
- Run `npm run smoke` and `npm run smoke:runner` for live two-browser checks including transport fallback, reconnect and spectating. Run `npm run smoke:practice` for touch, sound toggling, number keys, pause and retry.
- During the friends test, check physical phone tap accuracy, sound timing and perceived latency on separate devices. Try a missed wave, consecutive repeated tiles, canceling a pair, and a reconnect after finishing first.

## Release decisions

- **Friends** — collect feedback across all eight puzzles on phones and desktop. Reproduce timing or scoring disputes before expanding.
- **Closed beta** — verify HTTPS, sign-in, account recovery, abuse handling, backup restore and restart behavior on the intended host. Measure queue abandonment, rematches, next-day returns and device-specific win rates with consenting testers.
- **Public rollout** — measure hosted requests, CPU, active duration, storage, bandwidth and email volume under mixed traffic. Compare usage to [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/), [Supabase](https://supabase.com/pricing) and [Resend](https://resend.com/pricing) limits if those services are used. The local Node/SQLite test cannot establish free-tier capacity. Keep the budget at ₹0 unless spending is explicitly approved.
- Expand gradually. Pause new matches on incorrect RP, lost results, recurring disconnects or approaching quotas. Drain active rooms, roll back the affected configuration or build and repeat recovery checks before reopening.
