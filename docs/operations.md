# Running Twivlet

Run commands from the repository root. If PowerShell blocks npm scripts, use `npm.cmd` in place of `npm`.

## Local operators

To replace an exposed or lost owner password and authenticator key, run `npm.cmd run admin:setup -- owner --rotate` in a private terminal on the host. For beta use `npm.cmd run beta:admin -- owner --rotate`. This immediately replaces both factors. Save the new password and scan the QR code into an authenticator app or add the time-based setup key manually. Never share the terminal output. Enter the six-digit code from the app on the sign-in page. Restart older server builds to clear any existing admin sessions.

Only the PC loopback listener serves http://127.0.0.1:4173/admin. There are no default credentials. On the PC, use a private interactive terminal in the project folder and run `npm run admin:setup -- owner` once. Save the generated password in a password manager and enter the separate setup key into an authenticator. Never share the key, password, terminal output or database. Run `npm run admin:setup -- moderator` separately if needed. Each role has one local login. The database holds password hashes and authenticator secrets. Restrict filesystem access to trusted operators.

Sessions expire after 30 minutes. Changes require a fresh sign-in after five minutes. Use a new authenticator code each time. Both roles can review reports and appeals, inspect saved matches by ID, warn players, suspend multiplayer access or restore it. Suspensions do not interrupt matches in progress. Only owners can post compensating rating entries or publish and roll back settings. Use the signed RP amount to correct a rating in the lobby. Corrections are limited to 50 RP at a time and preserve existing match records. A reason is required for each change.

To pause new multiplayer matches, turn off matchmaking and private rooms, preview, and publish. Existing rooms keep their match version. Rollback publishes a new revision based on a saved one. Capacity alerts in the admin page use 50%, 70%, 80%, 90%, 95% and 100% of the concurrent match limit. The default limit of 50 is a configurable local setting, not measured capacity. Alerts do not measure cloud billing. Device comparisons use coarse browser categories. The server saves generated challenge boards for operator review, without raw input logs.

## Optional sign-in

Guest play remains available. Login is limited to the regular server on the PC loopback address. The HTTP LAN and beta listeners keep guest mode.

1. In Supabase Authentication → URL Configuration add `http://127.0.0.1:4173/auth/return` to Redirect URLs. Match the port to your regular server.
2. If the project root has no `.env`, copy `.env.example` to `.env`. Set `SUPABASE_URL` to the project URL and `SUPABASE_PUBLISHABLE_KEY` to the publishable key beginning with `sb_publishable_`. Keep secrets and service-role keys out of Twivlet.
3. Start with `TWIVLET_AUTH_PROVIDERS=email`. Enable email and use Supabase's default magic link template. Test with a project team member. [Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) is needed to reach other recipients.
4. To enable [Google](https://supabase.com/docs/guides/auth/social-login/auth-google) or [Discord](https://supabase.com/docs/guides/auth/social-login/auth-discord), register the callback shown by Supabase in each provider console, usually `https://<project-ref>.supabase.co/auth/v1/callback`. Store the provider client ID and secret in Supabase. Only add configured providers to the comma-separated list, for example `email,google,discord`.
5. Save the file, wait a second and refresh the lobby. Settings supplied through the process environment take precedence and require a restart to change. Changing the file cancels pending requests. Open the newest link in the same browser within 15 minutes. Keep the server running during sign-in.

New accounts keep the current guest's progress and get a unique player name. Returning accounts retain their original progress. From the profile, link another identity, sign out or revoke other Twivlet sessions. Sessions last 30 days on this SQLite server. Supabase verifies identity only. Account deletion and public hosting are separate work. Run `npm run smoke:login` to check the flow without sending mail. Verify each live method separately before release.

## Abuse controls

The local server uses the direct socket IP address. It compares keyed hashes in memory and discards the key on restart. Forwarded headers have no effect. Each address can create 10 guests per 10 minutes. The following limits use rolling one-minute windows.

| Action | Per player | Per address |
|---|---|---|
| Enter a room | 5 | 20 |
| Create a room | 5 | 15 |
| Admin sign-in | — | 8 per role |

Room limits count successful attempts too. Guest, room and move limits return HTTP 429 with Retry-After. Each socket and each player has a 20-move burst allowance that refills at 20 per second. HTTP moves share the player allowance. Excess WebSocket traffic closes the socket with code 1008.

Shared-address online matches are unrated. Review flagged forfeits in the admin queue. A shared connection alone does not establish cheating. Review records contain the match, time, player and reason.

Keep the current HTTP listener on loopback or a trusted LAN. Before public deployment, configure HTTPS, validate the public origin for HTTP, WebSocket and auth callbacks, and establish trusted client IP handling at the proxy. Set TWIVLET_SECURE_COOKIES=1 in the server process environment when terminating TLS upstream. This flag alone does not enable HTTPS. Direct TLS requests enable Secure automatically. Restarting clears the limits. Multiple instances need coordinated limits and address comparisons.

## Local storage

The server and enrollment command both use `data/twivlet.sqlite` by default. The directory is created automatically. Stop the server before backing it up. Keep the database and its backups private. To use an alternate database, set `TWIVLET_DB` to the same path for both commands. Set `PORT` to change the default port of 4173.

## Offline updates

Bump the cache name in [the service worker](../public/sw.js) when changing the offline bundle. Keep the asset list in sync with the explicit public routes in [the server](../src/server/server.js).
