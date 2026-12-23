# Rating and simulation notes

## Provisional decisions

Run `npm run simulate` for a fixed-seed progression scenario with 1,000 synthetic players. After 500 random pairings per player the median was 334 RP and the maximum 795 RP. The zero floor also increased mean RP over time. This is a tuning check, not a player forecast. The ten thresholds and top-100 Crown tier still need real playtesting.

- Soft Arcade theme. Any against Any selects five rounds.
- The listed mistake allowance is inclusive. The next mistake ends play. Accuracy is one minus misses divided by the failure threshold. Failure progress counts distinct correct tiles.
- Draws change no RP. Tiebreaks contribute to performance but do not consume trial rounds. Expectation uses hidden skill for both players. Guest eligibility locks at match start.
- Grace expiry uses completed rounds for the winner's quartile, rounded after scaling. Both expired connections void the match.
- This uses Node HTTP, server-sent events and SQLite for local testing. Public hosting, production matchmaking, cross-device network measurements and cloud cost validation remain open.
