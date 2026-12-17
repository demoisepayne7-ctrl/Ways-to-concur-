# WAYS TO CONCUR — Sunspire integrated playtest

Austin Angels Studios. This finishing branch builds on the original World Dominion / Sunspire Districts playtest rather than the lightweight Beta 0.9 prototype. The previous main and repair-browser-build branches are unchanged.

## Play
Open `public/index.html` in a current desktop or mobile browser. For a static deployment, publish the repository root (which redirects to this file), or the public folder if supported. A server is optional: `npm install` and `npm start`.

Choose four specialists and a campaign, then Launch campaign. On Frontier of Crowns, select Enter Sunspire district. Sunspire has six objectives and car, motorcycle and helicopter interactions. Browser-local saves remain on the origin/device where they were created.

## Test
`npm test` checks the JavaScript server syntax and runs dependency-free logic regressions using a minimal DOM test double. The regressions cover starting all seven campaigns, recruitment, building, research, AI turns, troop counts, saved campaign recovery, malformed save rejection, treaty resets, all six Sunspire mission rewards and vehicle interaction. They do **not** validate actual browser rendering, keyboard/touch movement or physical controllers.

Manual release checklist:
- Launch each campaign; select and rotate the tabletop map and inspect neighboring territories.
- Recruit, build, research, attack, move troops and end turns; reload to restore a save.
- In Frontier of Crowns, walk to all six Sunspire checkpoints, enter/exit the car, bike and helicopter; confirm navigation, camera, collision and mission rewards.
- On Android Chrome, repeat with touch controls and check layout at portrait and landscape.
- Connect a real Xbox-style controller and verify mapping, movement and actions.
- Verify a deployed URL before making this the default branch.

## Changes in this finishing pass
- Recovered the full integrated Sunspire playtest as the browser entry point.
- Reset treaty timers when creating a campaign.
- Reconciled troop totals and unit composition after campaign and AI events.
- Reject incomplete/corrupt save payloads without replacing the active campaign; render log text without HTML interpretation.
- Added a reproducible logic test suite. Existing campaign and combat formulas remain intact.
