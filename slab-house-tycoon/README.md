# Slab House Tycoon — High-End Slab Redesign + Finished Story

A single-player trading-card-shop tycoon. Buy parody packs, inspect
pulled cards with a loupe at the Inspection Desk, grade and slab them,
then sell raw, sell slabbed, or run a Whatnot-style live auction —
and build Slab House from a folding table into the premier shop in
town, chapter by chapter, until you reach Slab House Legend.

All sets, players, and creatures are **original parody content** — no
real athletes, teams, or copyrighted characters. All 143 card names
across the 16 sets are fixed parody puns and never change.

## Play the web version (instant, no install)

Open `index.html` in any browser (double-click it, or serve the folder).
It is a complete, self-contained HTML5 canvas game:

- **The Story — from folding table to Slab House Legend.** Seven
  chapters, each wired to real game state, each paying a one-time cash
  reward (total $1,225):
  1. **First Pack** — open your first pack ($50)
  2. **First Slab** — grade your first card ($75)
  3. **Set Collector** — complete any full set ($150)
  4. **Gem Mint** — pull a Gem Mint 10 ($200)
  5. **Big Sale** — one single sale of $500 or more ($250)
  6. **The One of One** — pull a 1/1 chase card ($500)
  7. **Slab House Legend** — hold $7,500 cash and own 15+ graded
     slabs ($0 — the finale itself is the reward)
  Progress shows in the Story panel on the Shop screen (current
  chapter, progress bar, all chapters listed). Finishing chapter 7
  opens the finale: your run stats (days, packs, graded, slabs,
  earned, best sale, best card, cash) with **Keep playing** or
  **New Game+** (resets the run, keeps a Legend badge in the header).
  Old saves migrate automatically (save v4): earned progress carries
  over, rewards never pay twice.
- **Pack Shop** — 16 parody sets (Gridiron Legends $30, Hardwood Heroes $30,
  Diamond Kings $30, Frozen Fury $30, Pitch Legends $25, Pocket Kaiju $25,
  Critter Clash $25, Mythic Marvels $35, Panel Punchers $35, Fairway Kings
  $30, Court Kings $30, Asphalt Aces $35, Knockout Kings $30, Cosmic
  Voyagers $35, Dungeon Delvers $35, Haunted Hollow $25). Each pack pulls
  5 cards, last card guaranteed
  Rare or better. No F2P wait timers.
  **1/1 chase:** 1% of packs — the guaranteed card is a black-and-gold
  1/1 instead, stamped 1/1 and worth 10×. Same player, one of one.
  Old saves migrate automatically on load: cards pulled before the
  trading-card redesign get their jersey number, team, position, and
  collector number backfilled from their set.
- **Inspection Desk** — drag the loupe over the card to reveal the 4
  real grading metrics: Front Centering (e.g. 55/45), 4 Corners
  (whitening), 4 Edges (wear), Surface print lines (tilt the light
  past ±25° to reveal them). All 4 metrics unlock grading. The loupe
  floats **above your finger** so you can always see what you're
  magnifying (it flips below near the top of the desk); a dashed line
  and a small ring mark the exact spot your finger is on. The desk
  itself is a wood-framed felt table with a stitched border, a light
  pool, and a drop shadow under the card.
- **Grading & Slab Reveal** — three tiers: Economy $10, Regular $25,
  Express $75, across four grading companies (Slab House Grading,
  Vault, Prism, Crown). Grade 1–10 is weighted from the hidden
  sub-grades (centering 30%, corners 25%, edges 20%, surface 25%).
  Value multipliers: Gem Mint 10 = 5×, 9 = 3×, 8 = 2×, 7 = 1.5×,
  6 = 1.2×, 5 = 1×, lower grades pay less than base. Pop reports
  track how rare each grade is.
- **Live Stream Auction** — 15-second countdown, Hype Chat button that
  boosts bidder momentum, AI bidders Whale (rare huge jumps), SnipeBot
  (strikes in the last 4 seconds), BargainHunter (early small bids,
  walks away above 1.2× value), and a manual Gavel Slam. A bid in the
  final 3 seconds adds 2 seconds (max 2 extensions).
- **Collection** — everything you own, with Sell and Send-to-Auction.
- **Card Show** — four tables of sellers with star ratings; some
  listings are fakes — check the cert before you buy.
- **Hobby News** — the shop ticker; prices move with the news.
- Progress (cash, inventory, stats, story) saves to browser
  localStorage (save v4; older saves migrate on load).

Self-test: open `index.html?autotest=1` — it runs the full flow
(pack → inspect → grade → sell → auction → story) and prints
PASS/FAIL (154 checks). Headless harness: `node harness.cjs`
(256 checks, including story milestones and the slab-spec agreement
between the HTML tile and the canvas desk renderer).

## Shop Floor, Vault Reset, and the economy

- **Shop Floor (idle layer)** — six fixtures from the $75 Folding
  Table to the $600k Second Storefront earn cash every second, with
  ×2 output milestones at 10/25/50 owned and offline earnings at 50%
  rate capped at 4 hours (welcome-back panel on return).
- **Vault Reset (prestige)** — reset cash and fixtures to bank
  permanent **Slab Stars** (+30% floor output each). Star *n* costs
  $25k × n^2.4 of run earnings, so later stars take longer than the
  first; 10 stars opens the Hall of Fame Vault. (Renamed from "Full
  Renovation" on 2026-12-23 — a slab is a graded card in a case, not
  a house.) Pre-tune saves keep every fixture and star they earned.
- **Pack economy** — packs are $25–$35 in-game cash, odds are printed
  on the Pack Shop screen, duplicates are kept, and there is no
  monetization at all: no IAP, no paid currency, no ads.
- Intended lifespan, the full curve, save-state tests, and the
  pending Android playtest checklist live in
  `docs/economy-and-playtest.md`. All buttons are ≥48px (52px for
  repeated Buy/reset actions) with safe-area insets for phones.

## Look & feel — the high-end slab redesign

Warm card-shop theme throughout: deep brown panels with gold
gradient buttons, stat chips, and headings — elevated, not replaced.
Every card now presents as a **premium graded slab**:

- **Frosted slab-case framing** — translucent acrylic case, bright
  rim, inset shadows, and a top sheen over every tile and every desk
  card, with a per-parallel glow (matte Common, silver Uncommon,
  refractor Rare, rainbow Ultra, black-gold Secret, black Prizm 1/1).
- **Slab label bar** — like a real grading slab: the SH house chip,
  player name, a big gold grade number (or the rarity mark while raw),
  and a cert strip (grader · cert number · grade word, e.g.
  "VLT · SH-0042 · GEM MINT").
- **Refined hierarchy** — name, set, rarity, collector number, and
  value are ranked clearly on every tile; gold-foil accents mark the
  grade, the 1/1 stamp, and the best pull.
- Every pack shows its own **card back** (gold-bordered, set-colored,
  SLAB HOUSE monogram). Opening a pack reveals the five pulls in a
  staggered flip-in, and the best pull gets a pulsing gold glow.
  Tiles lift on hover; slabbed cards glow gold. The Inspection Desk
  is a wood-framed felt table (light pool, speckle, stitched border,
  vignette) with a brass-ringed loupe and a face-down card back when
  the desk is empty.

One shared slab description (`slabSpec`) drives both the HTML tile
renderer and the canvas Inspection Desk renderer, so the grade, cert,
and parallel on a tile always match the same card on the desk.
Mobile fit: everything fits a 412px phone screen with no sideways
scrolling and no pinch-zoom.

## Card art direction

Every card is a composition, not a pose: each position/sport has a
distinct silhouette (three-point stance, diving receiver, flying comic
hero, low goalie crouch, golf swing, tennis serve, checkered-flag wave,
boxing jab with red gloves), and each card rolls a deterministic figure
scale, horizontal anchor, hair style/color, skin tone, and day/dusk/
night scene from its set + name — no two cards in a set share the same
pose + scale + anchor + hair + scene combination (asserted by the
self-test and the headless harness). The art window is a drawn scene,
not a flat gradient: stadiums with crowd dots and floodlights, a
hardwood court with a hoop, a baseball diamond, hockey boards and ice,
a soccer pitch, comic halftone dots with a skyline, a golf course with
a flagstick and bunker, a tennis court with a net, a racetrack with a
checkered finish line, a boxing ring with ropes, and creature habitats
(forest, volcano, ocean, storm sky, ringed alien planet, robot circuit
board, deep space, dungeon stonework, haunted house under a full moon).
The card frame and name bar carry the team color, and each set has its
own frame treatment (Gridiron double border, Hardwood rounded corners,
Panel comic drop shadow, Fairway thick border, Court rounded inset,
Asphalt dashed border, Knockout hard shadow, Cosmic inner glow, Dungeon
groove, Haunted double border). Rarity is a real parallel: Common plain, Uncommon silver
shimmer, Rare refractor grid, Ultra rainbow holo sweep, Secret
black-gold, and the 1/1 chase stays a black Prizm with a gold stamp.
The same figure spec drives both the HTML tile renderer and the
canvas Inspection Desk renderer, so the two can never drift apart.

## Godot 4 version

Godot 4.3 project, portrait 720×1280 (`project.godot`, main scene
`main.tscn`). Open the folder in Godot 4.3+ and press Play.

| File | What it does |
|---|---|
| `scripts/card_data.gd` | Card resource: the 9 parody sets, pack pulls, hidden sub-grade rolls |
| `scripts/grading.gd` | Grade 1–10 from sub-grades + value multipliers (Gem Mint 10 = 5×) |
| `scripts/economy.gd` | Cash, inventory, pack buying, raw/slab selling, grading tiers |
| `scripts/inspection_desk.gd` | Draggable loupe, zone detection, 4-metric reveal, tiltable light |
| `scripts/auction.gd` | 15s countdown, Hype Chat, Whale/SnipeBot/BargainHunter AI, Gavel Slam |
| `scripts/main.gd` | Screen glue: wires Economy + Desk + Auction together |

The Godot scripts mirror the web game's **core loop** one-to-one
(same weights, prices, bidder caps, and rules), so the Godot version
is a real starting point for the full game, not an empty shell. The
web build is the fully playable game; the Godot scene is the same
systems wired into a runnable project shell (UI layout is minimal —
the desk, economy, and auction logic are complete). **The 7-chapter
story arc and the slab redesign are web-only for now** — the Godot
shell has not been updated with them yet.

## Layout

```
slab-house-tycoon/
  index.html            playable HTML5 canvas game (self-contained)
  harness.cjs           headless test harness (node harness.cjs)
  project.godot         Godot 4.3 project
  main.tscn             Godot main scene
  scripts/              Godot GDScript systems (see table above)
  README.md             this file
```
