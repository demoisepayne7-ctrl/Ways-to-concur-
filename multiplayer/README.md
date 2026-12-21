# WAYS TO CONCUR — 2v2 room prototype

This milestone adds private four-player rooms without editing the existing Sunspire browser build. It is a lobby and ready-check service, not synchronized multiplayer gameplay.

## Run locally

On a computer with Node.js 18 or newer, from the repository root:

```sh
node multiplayer/server.cjs
```

Open http://localhost:3000/ . The existing solo game is available at /game. No third-party npm packages are required.

For a LAN test, have four devices on the same trusted Wi-Fi open the host computer's LAN address on port 3000. Allow the port only on a trusted private network if needed. For internet testing, deploy the Node server to an HTTPS-capable host and share that host's URL and the seven-character room code. GitHub Pages alone cannot host this server. Do not expose a development host directly to the public internet.

## Test the room service

```sh
node --test multiplayer/server.test.cjs
```

Manual acceptance: create a room, share the code privately, join with three other browsers/devices, select two commanders per coalition, ready up, and have the host complete the ready check. Confirm all four screens display match-ready. Try a fifth join, a full team, an unauthorized start, and leaving the room. Use separate browsers or browser profiles if needed.

## Limits

- Match-ready is a lobby state only; the campaign is still solo.
- Rooms and tokens live in memory and expire after four hours without activity; a server restart clears rooms. A player can reconnect using the same tab session while the server retains the room. Offline players occupy their slot until they leave or the room expires.
- Invitation codes are not accounts; room membership uses per-player bearer tokens. Use HTTPS on public hosts. Rate limits are basic, not production DDoS protection.
- Room updates use polling every 2.5 seconds. There is no global matchmaking, chat, gameplay synchronization or permanent save database.
- Tests cover HTTP endpoints and server state, not real devices or browser layout. The next milestone is authoritative shared territory state and a 2v2 turn order.
