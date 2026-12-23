# Twivlet Phase 0

Open lobby-preview.html and switch between directions, viewports and themes. The lobby shows a sample guest profile and simulates the three entry buttons.

| Direction | Palette | Type | Rivals | Sample rank |
|---|---|---|---|---|
| Soft Arcade | Lavender, violet and apricot | System sans | Pip and Tuck | Spark |
| Field Notes | Cream, moss and coral | Georgia display with system sans | Clover and Bramble | Sprout |
| Match Press | Warm paper, berry and periwinkle | Impact display with system sans | Scout and Dash | Contender |

All three explore the lowercase twivlet. wordmark. Character names and ranks are provisional.

## Rules to confirm before the match prototype

| Scenario | Expected result or decision |
|---|---|
| Medium Flash Memory success with 6 seconds left of 12 and full accuracy | 150 base + 37.5 speed + 37.5 accuracy = 225 match points. |
| Medium Flash Memory failure with 4 of 7 distinct target cells found | Proposed progress is 4/7. Award 26 points after rounding 150 × 0.30 × 4/7. Repeated cells leave progress unchanged. |
| Both players remain tied after three Medium tiebreakers | Record a draw. Proposed visible RP change is zero for both. Confirm whether tiebreaker points enter the RP performance calculation. |
| Guest enters a five-round rated match with 13 eligible rounds used | Apply eligible rating through the end of the match. Show the dismissible prompt once afterward, then freeze visible RP while hidden skill keeps updating. |
| Eligible guest faces a frozen guest | Apply visible RP only to the eligible guest. Confirm which rating enters the expectation formula for the frozen opponent. |
| Match is voided after consuming guest trial rounds | Restore trial usage and prior streak. A duplicate result submission leaves those values unchanged. |
| One player surrenders after 3 completed rounds of a 5-round match | Proposed quartiles use completed rounds divided by scheduled rounds, with exact boundaries assigned to the lower quartile. The winner gets 75% of normal entitlement and the loser receives the full applicable penalty. Confirm rounding after the multiplier. |
| A disconnect starts during active play and the player returns after 10 seconds | Restore server-validated state with the original deadline. At grace expiry, apply forfeit rules if only that player remains disconnected. |

