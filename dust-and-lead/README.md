# Dust & Lead

*Six bullets. One long night. Every outlaw in Perdition Gulch already died once.*

A portrait, one-thumb Western tap shooter. Ransom the bounty hunter has until sunrise to clean a cursed ghost town of undead outlaws, one 30-second showdown at a time.

- **5 bounties, 40 showdowns:** Main Street, Rail Yard, Buzzard Canyon, Silver Mine and Boot Hill, each ending in a boss (Deacon Bones, the Viper Twins, Carrion Sal, Old Rattler and the Pale Rider).
- **10 showdown rules:** Clean Out, Wanted Only, Bottle Range, Escort, Quick Draw, Last Six, Trick Shot, Dynamite, Lantern Light and Boss.
- **Six-shooter rhythm:** tap to shoot, tap the revolver or swipe down to reload, hold the revolver for Steady Hand.
- **Scoring:** combos up to x4, clean shots, hat shots, fast hits, accuracy stars and bounty ranks.
- **Gunsmith:** spend stars on sights, quick hands, Steady Hand, a second revolver and a leather duster. Unlock the lever rifle, the scattergun, grips, bullet trails and outfits.
- **Modes:** Standoff (endless), Daily Bounty and the Shooting Range. Outlaw difficulty after the Pale Rider.

Everything is drawn and synthesized in code (plain HTML5 canvas and Web Audio, no framework). Fonts: Rye, Bebas Neue and Alfa Slab One, SIL Open Font License (see `fonts/`).

## Install on Android

Open the GitHub Pages link in Chrome, tap the ⋮ menu, then **Install app** (or **Add to Home screen**). It runs fullscreen in portrait and works offline.

## Develop

Serve the folder with any static server, for example `npx serve .`. The checks in `tests/` use Playwright:

- `node tests/sim.js` plays all 40 showdowns with a bot and reports wins.
- `node tests/phone-check.js` screenshots each screen at 360, 390 and 412 px wide and checks for overflow and console errors.

Bump `VERSION` in `sw.js` on every release so installed copies update.
