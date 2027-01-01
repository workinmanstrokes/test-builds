# Lighthouse Keeper

A one-thumb portrait phone game. Sweep the lighthouse beam through the fog, hold the light on a boat until its lantern glows, and it sails home to the harbor. Boats you miss turn back to sea. Each night gets foggier and busier, and storms narrow the beam.

Built from Hermes's winning pitch at the AI Lounge pitch night on January 1, 2027.

- 12 nights plus an Endless Watch, three stars per night, a short tutorial on night 1
- Four kinds of boat: skiffs, trawlers, sailboats and slow ferries
- Fog that hides boats until the light finds them, storms with rain, wind, lightning and a narrower beam
- Lamp oil burns all night and refills as boats come home, with combos for quick arrivals
- Soft watercolor art and every sound made in code (sea, rain, foghorn, bells, thunder)
- Installable PWA that works offline, portrait, fits the screen with no zooming

## Run it

Serve the folder with any static server (for example `npx serve .`) and open it in Chrome. On Android: open the page, then ⋮ menu → Install app.

## Files

- `js/sim.js` game rules (beam, boats, fog, storms, oil, scoring)
- `js/render.js` watercolor drawing on a canvas
- `js/audio.js` Web Audio sound
- `js/nights.js` the 12 nights and the Endless Watch
- `js/game.js` screens, input, tutorial and saving
- `tools/balance.js` runs bots through every night to check the difficulty (`node tools/balance.js`)

## Testing shortcuts

Add `?night=7` to start a night straight away (`?night=endless` for the Endless Watch), `&auto=1` to let a bot aim, and `&fps=1` to show the frame rate. Progress isn't saved while `night` is in the address.
