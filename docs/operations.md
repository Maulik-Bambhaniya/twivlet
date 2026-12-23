# Running Twivlet

Run commands from the repository root. If PowerShell blocks npm scripts, use `npm.cmd` in place of `npm`.

## Local operators

To replace an exposed or lost owner password and authenticator key, run `npm.cmd run admin:setup -- owner --rotate` in a private terminal on the host. For beta use `npm.cmd run beta:admin -- owner --rotate`. This immediately replaces both factors. Save the new password and scan the QR code into an authenticator app or add the time-based setup key manually. Never share the terminal output. Enter the six-digit code from the app on the sign-in page. Restart older server builds to clear any existing admin sessions.

Only the PC loopback listener serves http://127.0.0.1:4173/admin. There are no default credentials. On the PC, use a private interactive terminal in the project folder and run `npm run admin:setup -- owner` once. Save the generated password in a password manager and enter the separate setup key into an authenticator. Never share the key, password, terminal output or database. Run `npm run admin:setup -- moderator` separately if needed. Each role has one local login. The database holds password hashes and authenticator secrets. Restrict filesystem access to trusted operators.

Sessions expire after 30 minutes. Changes require a fresh sign-in after five minutes. Use a new authenticator code each time. Both roles can review reports and appeals, inspect saved matches by ID, warn players, suspend multiplayer access or restore it. Suspensions do not interrupt matches in progress. Only owners can post compensating rating entries or publish and roll back settings. Use the signed RP amount to correct a rating in the lobby. Corrections are limited to 50 RP at a time and preserve existing match records. A reason is required for each change.

To pause new multiplayer matches, turn off matchmaking and private rooms, preview, and publish. Existing rooms keep their match version. Rollback publishes a new revision based on a saved one. Capacity alerts in the admin page use 50%, 70%, 80%, 90%, 95% and 100% of the concurrent match limit. The default limit of 50 is a configurable local setting, not measured capacity. Alerts do not measure cloud billing. Device comparisons use coarse browser categories. The server saves generated challenge boards for operator review, without raw input logs.

## Optional sign-in

Without provider settings the app runs as guests. For a configured Supabase project set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` before starting Node. Enable the intended providers and allow the return URL `http://127.0.0.1:4173/auth/return` for the default port. Use the profile menu on the PC loopback address. Email links must return to the same browser within 15 minutes. Sign-in is disabled on plain HTTP LAN addresses. No provider credentials belong in this repository.

The first sign-in for a new identity retains the current guest's progress. Returning accounts retain their original progress. Signed-in players can link another identity from their profile, sign out or revoke other local sessions. These are local SQLite sessions. External provider setup, live OAuth and email verification, account deletion and production moderation remain open.

## Local storage

The server and enrollment command both use `data/twivlet.sqlite` by default. The directory is created automatically. Stop the server before backing it up. Keep the database and its backups private. To use an alternate database, set `TWIVLET_DB` to the same path for both commands. Set `PORT` to change the default port of 4173.

## Offline updates

Bump the cache name in [the service worker](../public/sw.js) when changing the offline bundle. Keep the asset list in sync with the explicit public routes in [the server](../src/server/server.js).
