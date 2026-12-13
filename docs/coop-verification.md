# HYŌKAI co-op verification

The game runs from a static site. Choose **DESCEND** for solo or **CO-OP** to host for two or three players. A public room appears in **OPEN LOBBIES**. Private rooms require the five-character code. Join before the host starts. The host controls retries and must stay connected. Esc only opens your own menu during co-op.

## Temple update

The live GitHub Pages game uses the HYŌKAI WebSocket relay for discovery and gameplay. Both devices must show **Online relay**. A host registers a code before displaying it. A public game also advertises its current seat count on the directory socket. Private games never advertise.

Local builds default to direct WebRTC. Use `?direct` on all devices for the same path on Pages. Direct and relayed rooms are independent.
`npm run dev:lan` serves separate local WebSocket rooms for browsers on the same host and port.
In either mode, choose CO-OP and have the host wait for the roster before starting.

`tools/coop-browser.cjs` accepts `GAME_URL` and `SHOT_DIR`. Run once normally and once with
`--lobbies` to cover private admission, validation, full rooms, late retry and timeout behavior.
The combat fixture checks each diver's choice on B1 and verifies that the party resumes on the same floor,
then checks the separate implant menu before B2. These are real browser connections with scripted combat
on one computer, including a touch viewport. Separate devices and restrictive networks still need a field test.

## Relay checks

Use Node 24 with Playwright on NODE_PATH. Run `node tools/coop-devices.cjs` to have touch WebKit find a public Chrome room, start a dive and verify guest movement and host health changes with WebRTC disabled. Use `--built` after building to serve local assets in place of the live client during this test. Both modes use the deployed relay. Set `COOP_REGION=apac-se` or `COOP_REGION=wnam` on the host to exercise a placement hint. The test checks round-trip ping in the lobby and in play.

`node --test tests/latency.test.ts` connects two game simulations at 60 Hz with 7–9 frames of delay each way. It checks one roll per press, movement reconciliation, immediate local shot feedback and a single confirmed shot. It does not measure any particular internet route.

The Cloudflare mirror uses the same lobby. Add `--mirror` to the browser test commands and `-f site=cloudflare` to the workflow dispatch to check that site instead.

For an independent network, run `node tools/coop-devices.cjs --host`. Within three minutes run `gh workflow run coop-check.yml -f code=ABCDE` with the test host’s new code. This opens an automated guest on a GitHub runner. Only use this with a disposable test room. The workflow verifies a two-way exchange and leaves.

The Worker in `relay/worker.mjs` routes only HYŌKAI traffic from the configured browser origin. The v6 relay assigns one Durable Object per room code. Auto lets the first connection (normally the host) determine placement. A selected region is a best-effort Cloudflare location hint. The shared directory receives only validated public ads and departures. Public hosts refresh their listings about every eight seconds until the dive starts. The v5 endpoint stays isolated for older tabs. A snapshot carries a recipient bit mask that the relay replaces with the sender ID. Guests send one 12-byte input at a time to the host. The server holds no saved progress. Run `npm run build` first to prepare the fallback site assets. Deploy the relay and fallback game together with `npx wrangler deploy --config relay/wrangler.jsonc`. For offline testing, use Wrangler dev with an ORIGIN override matching the Vite origin, and set VITE_COOP_RELAY to the WebSocket URL including /v6/ before building. Run `tools/coop-browser.cjs --relay --arms` and repeat with `--lobbies`.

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

Both Nostr and MQTT completed three three-peer connection trials. These measurements refer to direct mode, which still uses Trystero with public Nostr signaling and STUN. Some network pairs cannot connect directly. The default WebSocket relay avoids this requirement.

## Reproduction

Run `npm run dev` on port 5173. With local Chrome and Playwright available to Node, run the following from the project root. For a separate Playwright install, point `NODE_PATH` to its node_modules directory. The multiplayer tests use live public signalling. The main browser script updates the six screenshots.

```sh
node tools/coop-solo.cjs
node tools/coop-browser.cjs
node tools/coop-browser.cjs --lobbies
```

[Open lobbies](screens/coop_open.png) · [Host roster](screens/coop_crew.png) · [Combat](screens/coop_dive.png) · [Touch](screens/coop_touch.png) · [Revive](screens/coop_revive.png) · [Lift](screens/coop_lift.png)
