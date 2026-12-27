# Deep Charge

*Swap. Blast. Dig deeper.*

A portrait, one-thumb swap-and-blast puzzle game. You're the blaster on the Ironvein Rig: rows of ore crates grind up the shaft, and you swap them to line up three of a kind and blow them before the stack hits the hazard line.

- **Swap:** drag a crate left or right. Keep dragging to slide it several columns.
- **Blast:** 3 or more of the same ore in a row or column blow. Crates above fall, and a fall that makes a new line is a chain.
- **Drill:** hold DRILL to push the stack up faster for bonus points.
- **Detonate:** chains and combos fill the charge meter. Tap DETONATE to blow the top two rows.
- **Cave-in slabs:** from the second mine on, rock slabs drop in. Blast a line next to one to crack it into fresh crates.
- **Modes:** Contracts (24 jobs across Ironvein Shaft, Cinder Pit, Frost Seam and The Abyss), Deep Shift (endless, runs through all four mines) and Blast Clock (2-minute score attack).
- **The Rig:** spend stars on Brake Shoes, Hot Wiring, Shoring Beams and a Spare Detonator. Unlock lamp colours and crate finishes.

Everything is drawn and synthesized in code (plain HTML5 canvas and Web Audio, no framework). Fonts: Bebas Neue and Alfa Slab One, SIL Open Font License (see `fonts/`).

## Install on Android

Open the page in Chrome, tap the ⋮ menu, then **Install app** (or **Add to Home screen**). It runs fullscreen in portrait and works offline.

## Develop

Serve the folder with any static server. Checks:

- `node tests/sim.mjs` plays every contract with a bot on several seeds and reports wins and times.
- `node tests/phone-check.cjs` screenshots every screen at phone sizes (needs Playwright and a Chromium at `/tmp/chromium`), checks for overflow and console errors, tests a drag, and plays the first contract.
- `node tests/make-icons.cjs` redraws the app icons.

Bump `VERSION` in `sw.js` on every release so installed copies update.
