# Playing Twivlet

If both players connect from the same IP address, Play and rematches show **Unrated · Shared network**. These matches leave RP, skill and guest trial usage unchanged. Two devices on the same Wi-Fi may have different addresses when connecting directly to the local server.

Choose Practice to select a game or shuffle, choose a difficulty, then play solo, face a local bot or follow the gold outline in a guided demo. Pause and Retry are available here. Solo and bot rounds have separate device-local personal bests per player, game and difficulty. Demos skip personal bests. All three modes leave online records unchanged.

| Game | Controls |
|---|---|
| Flash Memory | Recall the purple squares in any order. |
| Pulse Sequence | Replay the flashes in order with taps or keys 1–9. Press again for repeated tiles. A mistake leaves you on the same step. |
| Signal Hunt | Find the listed codes. |
| Echo Match | Pick identical pairs among the decoys. Tap your first choice again to cancel without losing a try. |
| Fault Zone | Use WASD, arrows or adjacent tiles to leave striped squares before the bar empties. |
| Pulse Runner | Use WASD, arrows or linked nodes to collect gold shards and unlock OUT. Crossed nodes block movement. |
| Circuit Shift | Rotate wires clockwise to power the rings from the bolt. Tiles with bolts in the corner are fixed. |
| Phase Lock | Tap Lock or press Space while the needle is inside the green band. The lower triangle marks your last attempt. |

Use touch or click on a tile. On a keyboard, move focus with arrows and press Enter. For movement games the arrows move directly, and you can also use the on-screen arrows or tap a neighboring square.

In Pulse Runner, IN is safe. The shrinking ring on landing protects you from beams for 0.85 seconds. Red patrols can still catch you. A hit costs a life and returns you to IN with your shards intact. After reaching OUT with every shard or losing all three lives, you can watch the rival’s packet, route, hazards and remaining lives in real time.

After finishing or running out of guesses, watch the rival’s board live. The pointer marks the latest tile selection. Movement games show the player and hazards. Circuit Shift shows actual wire rotations and Phase Lock shows the moving needle. Watching is read-only. Hidden solutions and future waves stay private.

Exit or the Twivlet logo opens a confirmation showing the RP cost. Escape or Keep playing dismisses it. Leaving before the first playable round voids the match. Later exits concede the match and use the same penalties as a disconnect.

For phone testing on a trusted home network, start with `node server.js 192.168.1.5` using the PC’s current private IPv4 address. Open the second printed URL on the phone while connected to the same router. The PC can keep using the first URL. The second listener accepts clients from the adapter’s IPv4 subnet. Anyone on that subnet can join. This uses plain HTTP. Stop with Ctrl+C when finished.

By default the server binds to loopback only. Guest cookies identify local players. SQLite stores guest ratings and match summaries in twivlet.sqlite. Active rooms live in memory and disappear on server restart without charging guest rounds. Closing the last connected tab starts a 15-second disconnect grace period during a match. Reloading restores the current phase and deadline. A reveal still in progress shows only its remaining time.

## Private rooms and matchmaking

Open Private room and create a room. The other player can scan the QR code, open the invitation or enter its six-character code. Use the [phone setup instructions](../README.md#play-on-a-phone) to connect over Wi-Fi. Share uses the native picker where supported and offers copying otherwise. The host selects games, difficulty and round count. The other player presses Ready, then the host starts. Changes clear readiness. Private matches pause for up to 60 seconds on disconnect and never change RP or guest trial usage.

Return to the room after results to keep the rivalry tally. Leaving transfers hosting to the remaining member. Removing a member rotates the code. Lobby seats are held for 60 seconds on disconnect. Idle lobbies expire after 15 minutes. Restarting the server clears live rooms, queue entries and pending rematches.

Play uses one queue on this server. It considers length, skill, measured connection latency, recent opponents, blocks and waiting time. You can practice while waiting, switch to Any, or choose a local bot after 15 seconds. Choosing the bot leaves the queue. The first mutual rematch is rated when eligible. Later consecutive rematches are unrated. The results page supports local reports and blocks. Preset reactions have a five-second cooldown. Use the profile button to mute them or change your guest name and avatar.

## Stats and standings

Choose My stats in the lobby for rated records, RP graph, skill chart, difficulty breakdowns, history and local practice results. The six axes use mean percentages of maximum points. The calculation weights played difficulties equally for each game and averages the relevant games. Only rated results count. Guest history shows five recent matches, registered history shows 30. The separate practice list covers 30 local rounds. Results include score details, a text summary and a PNG card without names or match IDs.

The SQLite entries table links each new match to both players in the rating transaction. Earlier matches with an explicit latest-result link are listed without guessing dates or bonus details. Earlier matches without those links remain in the results table. Names are never used to infer old ownership.

Registered profiles are available at /@username. Stats, skills and recent registered rated history are opt-in under Privacy. The leaderboard requires 10 completed rated matches after registration. Global RP hides players after 30 inactive days, weekly gains reset Monday UTC, and draws preserve best streaks. Movement compares with the start of the UTC day. Guest profiles stay private. A consecutive match with the same rival counts toward the rematch limit even through Play again. Requeue checks the preceding 24 hours and resets after either player faces a different online opponent.

## Settings and installation

Use the sliders button to choose light, dark or system appearance, high contrast, reduced motion, volume, lobby music and direction button layout. The speaker button mutes immediately. These preferences are local to the browser. The avatar picker has 32 choices. Settings also contains feedback and appeal forms. Multiplayer timers continue when a dialog is open.

Open http://127.0.0.1:4173/ on the PC. Use Install app when offered or the browser's install option. The worker caches only the offline practice page and its static assets. Open the root address once online before testing offline. Offline scores stay in a separate local practice store. The plain HTTP phone link supports browser play but needs secure hosting for service worker installation. The update button appears in the lobby, and ongoing matches do not automatically reload.
