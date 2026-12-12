# HYŌKAI co-op verification

The game runs from a static site. Choose **DESCEND** for solo or **CO-OP** to host for two or three players. A public room appears in **OPEN LOBBIES**. Private rooms require the five-character code. Join before the host starts. The host controls retries and must stay connected. Esc only opens your own menu during co-op.

## Temple update

Current protocol peers must all use the same build. `npm run dev` and the static build use WebRTC.
`npm run dev:lan` serves separate local WebSocket rooms for browsers on the same host and port.
In either mode, choose CO-OP and have the host wait for the roster before starting.

`tools/coop-browser.cjs` accepts `GAME_URL` and `SHOT_DIR`. Run once normally and once with
`--lobbies` to cover private admission, validation, full rooms, late retry and timeout behavior.
The combat fixture checks each diver's choice on B1 and verifies that the party resumes on the same floor,
then checks the separate implant menu before B2. These are real browser connections with scripted combat
on one computer, including a touch viewport. Separate devices and restrictive networks still need a field test.

## Historical checks on the multiplayer branch

- `npm test` passed 25 tests, including a full floor-nine snapshot round trip with a three-player boss. `npm run build` and `python -m tools.check_ship` passed.
- The solo baseline at `7574ff8` used seed 71223 and scripted movement, firing, rolls, reload and abilities. All four SHA-256 checkpoints at frames 60, 120, 240 and 360 matched after refactoring, after scaling and on the final gameplay revision `ad97695`. The run finished with three kills and 330 points. The separate `?debug&play` smoke test also entered gameplay without console errors.
- Three isolated Chrome pages joined through public Nostr signalling on one machine. One guest joined by code and one via discovery. All three saw the same seed, lockdown regrouping, movement, a kill, a 30% revive and a lift that waited at 2/3. Each selected an implant. A team wipe and host retry restored floor two and the chosen implants. Opening the host menu kept simulation time advancing. Closing a guest left two divers playing. The remaining guest saw “Host left” on the title screen when the host quit.
- A second run verified private two-player admission, invalid code handling, rejection of full and already-started rooms, and a timeout with Retry in about 16 seconds.
- Combat checks used the game's debug hooks to arrange encounters, set inputs, place divers, force damage and unlock the lift. The connections, simulation, snapshots, lobby controls and rendering ran in Chrome. The touch page used an emulated 844 × 390 landscape viewport.

## Traffic and limitations

Host-side WebRTC data-channel counters over a 7.19-second floor-one combat sample yielded the following decimal KB/s. These include the game connection's data-channel messages. They exclude transport overhead and public discovery. This sample is not a worst-case measurement.

| Guest | Received | Sent | Combined |
| --- | ---: | ---: | ---: |
| 1 | 12.27 | 1.37 | 13.64 |
| 2 | 12.27 | 1.39 | 13.66 |

Both Nostr and MQTT completed three three-peer connection trials. The online adapter in `src/net/transport.ts` uses Trystero with five public Nostr relays and public STUN only. The next acceptance check is a real device on another network, ideally using mobile data against home Wi-Fi. Some network pairs cannot connect without TURN. Public relay availability can change.

## Reproduction

Run `npm run dev` on port 5173. With local Chrome and Playwright available to Node, run the following from the project root. For a separate Playwright install, point `NODE_PATH` to its node_modules directory. The multiplayer tests use live public signalling. The main browser script updates the six screenshots.

```sh
node tools/coop-solo.cjs
node tools/coop-browser.cjs
node tools/coop-browser.cjs --lobbies
```

[Open lobbies](screens/coop_open.png) · [Host roster](screens/coop_crew.png) · [Combat](screens/coop_dive.png) · [Touch](screens/coop_touch.png) · [Revive](screens/coop_revive.png) · [Lift](screens/coop_lift.png)
