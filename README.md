# Twivlet

Twivlet is a two-player browser game. Race through eight short puzzles on identical boards, invite a friend to a private room, or practice solo and against a bot.

This local multiplayer prototype runs on Node.js and SQLite. Guest play requires no external accounts.

## Quick start

Install Node.js 22.18 or newer. From the repository root, run

```sh
npm ci
npm start
```

Open [Twivlet](http://127.0.0.1:4173/) in a browser. To try multiplayer on one computer, open a second private window, select matching round counts, and press **Play** in each window. Two ordinary tabs share a guest. Choose **Practice** to play alone.

Use `npm.cmd` in place of `npm` if PowerShell blocks scripts. Stop the server with Ctrl+C.

## Play on a phone

Connect the phone and computer to the same trusted home network. Stop the local server and run the following command with your computer’s private IPv4 address in place of the example.

```sh
npm start -- 192.168.1.10
```

Open the second printed URL on the phone using `http://`. Other devices on the same subnet can also join. Admin access stays on the computer’s loopback address.

For a [friends playtest](docs/phase-6.md), use `npm run beta -- 192.168.1.10` with your computer's private IP. This starts a guest-only server on port 4174 with separate progress. Restart the server after editing browser assets.

## Repository layout

```text
src/
  client/        Lobby, game screens, settings, charts and styles
  server/        HTTP service, matchmaking, storage, accounts and moderation
  shared/        Puzzle rules and ranks shared by browser and server
  admin/         Local operator interface
public/          App manifest, icons and service worker
scripts/         Operator enrollment, icon generation and rating simulations
tests/
  load/          Disposable multiplayer benchmark and server measurements
  unit/          Game rules, accounts, records and permissions
  smoke/         End-to-end browser tests and temporary server setup
docs/            Gameplay, operations, design notes and roadmap
```

The server creates `data/twivlet.sqlite` on first use. Git ignores local data, environment files and installed dependencies. Keep database backups and credentials private.

## Development

| Command | Purpose |
| --- | --- |
| `npm test` | Run unit tests with Node’s built-in test runner |
| `npm run test:load` | Run 50 simultaneous WebSocket matches and verify recovery and storage |
| `npm run test:load -- --http` | Repeat the same workload using HTTP and server-sent events |
| `npm run test:latency` | Hold a tap, verify immediate feedback, then drop the socket mid-round |
| `npm run test:ui` | Check small screens, rapid taps, shortcuts, profile names, pauses and room invites |
| `npm run test:visual` | Capture desktop, phone, live match and local operator screens under `test-results/after` |
| `npm run smoke:profiles -- --screens` | Capture populated profiles and privacy states under `test-results/extra` |
| `npm run test:mobile` | Measure cold and repeat lobby loads in Chrome |
| `npm run smoke:all` | Run all five browser suites with locally installed Chrome |
| `npm run smoke` | Test multiplayer, scoring, reconnects and rematches |
| `npm run smoke:practice` | Exercise all eight games on a phone-sized screen |
| `npm run smoke:rooms` | Check private rooms and invitations |
| `npm run smoke:profiles` | Check profile visibility, search and standings |
| `npm run smoke:settings` | Check settings, offline practice and admin permissions |
| `npm run smoke:login` | Check email, Google, Discord, linking and session controls against a local test provider |
| `npm run simulate` | Simulate rating progression |
| `npm run icons` | Regenerate the PNG app icons |

Browser tests start temporary loopback servers with isolated databases. You can leave the main server stopped.

For a visual comparison, run `npm run test:visual -- before` before making changes, then `npm run test:visual` afterward. Each run replaces its own captures. Compare the contact sheets and full-size PNGs in `test-results`. Guest names and puzzle contents are randomized. The mobile view uses Chrome device emulation.

## Documentation

- [Phase 6 playtest and release checks](docs/phase-6.md)
- [Gameplay, controls and private rooms](docs/gameplay.md)
- [Local administration, database and optional Supabase sign-in](docs/operations.md)
- [Rating rules and simulation notes](docs/rating.md)
- [Original V1 roadmap](docs/TWIVLET.md) and [early lobby concepts](docs/PHASE-0.md)
