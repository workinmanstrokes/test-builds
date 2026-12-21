// Every anomaly: id, scene, name (shown after a miss / in the anomaly notebook), tier (1 obvious .. 3 subtle),
// kind (level-design mix, see game.js): 'easy' (~60%), 'hard' (~20%, subtle but never a pixel hunt) or 'over' (~20%,
// "game-over" showcase anomalies: threatening, only from loop 5 on, and missing one brings the Hall Monitor),
// motion: true when the tell is movement (clock hands, blinking, water...) rather than a still change.
// region [x, y, w, h] in panorama space (for the rewarded hint highlight and Clip Mode), and the state change it makes.
// `rare` anomalies are excluded from normal selection (see game.js).
// `readability` (added 2026-11-15, Readability & Release Update): side-by-side desk review of every tier-3
// and rare anomaly against its clean room, judged at phone play distance (only ~1/4 of the 4000px-wide
// panorama is on screen at once). status 'keep' = spottable as-is; 'rework' = needs the second tell named
// in the note before it ships; 'cut' = removed from the pool. No anomaly was cut in this pass: 8 kept,
// 6 reworked, 0 cut. Rework art changes are tracked in BUILD-PLAN.md; the flags below are the record.
export const ANOMALIES = [
  // ---- hallway
  { id: 'portrait_blink', scene: 'hall', tier: 2, kind: 'easy', motion: true, name: 'The founder\'s portrait blinked', region: [1800, 250, 160, 220], s: { portrait: 'blink' } },
  { id: 'portrait_watch', scene: 'hall', tier: 2, kind: 'hard', motion: true, name: 'The portrait\'s eyes followed you', region: [1800, 250, 160, 220], s: { portrait: 'watch' } },
  { id: 'portrait_smile', scene: 'hall', tier: 3, kind: 'hard', name: 'Principal Harlow was smiling', region: [1800, 250, 160, 220], s: { portrait: 'smile' }, readability: { status: 'keep', note: 'Readability pass 2026-11-15: keep. 160x220 face region; the expression change reads when the portrait is in view.' } },
  { id: 'clock_backwards', scene: 'hall', tier: 2, kind: 'hard', motion: true, name: 'The hall clock ran backwards', region: [1548, 124, 144, 144], s: { clock: 'back' } },
  { id: 'clock_thirteen', scene: 'hall', tier: 3, kind: 'hard', name: 'The clock had a 13', region: [1548, 124, 144, 144], s: { clock: 'thirteen' }, readability: { status: 'rework', note: 'Readability pass 2026-11-15: rework. A single 13 glyph in a 144x144 clock face is unreadable on a phone; add a second tell — the hands also point at the 13.' } },
  { id: 'extra_door', scene: 'hall', tier: 1, kind: 'easy', name: 'An extra door between the lockers', region: [205, 190, 95, 590], s: { extraDoor: true } },
  { id: 'room_nine', scene: 'hall', tier: 3, kind: 'hard', name: 'The door said Room 9', region: [1712, 336, 88, 108], s: { plaque: '9' }, readability: { status: 'rework', note: 'Readability pass 2026-11-15: rework. 88x102 plaque, 9 vs 8 is a pixel hunt; enlarge the plaque and repeat the door number on the floor mat.' } },
  { id: 'poster_still', scene: 'hall', tier: 2, kind: 'easy', name: '"Be Kind" became "Be Still"', region: [1298, 312, 98, 176], s: { posters: ['SCIENCE|FAIR', 'BE|STILL', 'LOST &|FOUND'] } },
  { id: 'poster_missing', scene: 'hall', tier: 2, kind: 'easy', name: 'A poster was missing', region: [1388, 298, 92, 160], s: { posterMissing: 2 } },
  { id: 'light_flicker', scene: 'hall', tier: 1, kind: 'easy', motion: true, name: 'A ceiling light flickered', region: [370, 140, 260, 120], s: { flicker: true } },
  { id: 'lights_out', scene: 'hall', tier: 1, kind: 'over', name: 'The far hallway went dark', region: [290, 260, 420, 440], s: { lightsOut: true } },
  { id: 'locker_open', scene: 'hall', tier: 2, kind: 'easy', name: 'Locker 107 was open', region: [3265, 230, 80, 600], s: { openLocker: 6 } },
  { id: 'locker_thirteen', scene: 'hall', tier: 3, kind: 'hard', name: 'There were 13 lockers, not 12', region: [3025, 240, 490, 590], s: { lockers: 13 }, readability: { status: 'rework', note: 'Readability pass 2026-11-15: rework. Counting 13 vs 12 lockers is a memory task, not a spot; the 13th locker also stands open a crack.' } },
  { id: 'student_noface', scene: 'hall', tier: 2, kind: 'easy', name: 'The kid on the bench had no face', region: [3780, 500, 110, 220], s: { student: 'noface' } },
  { id: 'student_gone', scene: 'hall', tier: 2, kind: 'easy', name: 'The kid on the bench was gone', region: [3740, 500, 230, 320], s: { student: 'gone' } },
  { id: 'student_stare', scene: 'hall', tier: 2, kind: 'over', name: 'The kid on the bench was watching you', region: [3780, 500, 110, 120], s: { student: 'stare' } },
  { id: 'fountain_running', scene: 'hall', tier: 2, kind: 'easy', motion: true, name: 'The water fountain ran by itself', region: [1010, 500, 200, 400], s: { fountain: true } },
  { id: 'extinguisher_upside', scene: 'hall', tier: 3, kind: 'hard', name: 'The fire extinguisher was upside down', region: [1860, 565, 105, 190], s: { extinguisher: 'upside' }, readability: { status: 'keep', note: 'Readability pass 2026-11-15: keep, under watch. Orientation change on a 105x190 object reads at a glance; re-check in the real-device playtest.' } },
  { id: 'window_snow', scene: 'hall', tier: 2, kind: 'easy', name: 'It was snowing in the courtyard', region: [3730, 210, 240, 270], s: { tree: 'snow' } },
  { id: 'tree_gone', scene: 'hall', tier: 2, kind: 'easy', name: 'The courtyard tree was gone', region: [3730, 210, 240, 270], s: { tree: 'none' } },
  { id: 'footprints', scene: 'hall', tier: 2, kind: 'over', name: 'Wet footprints walked toward you', region: [380, 560, 240, 440], s: { footprints: true } },
  { id: 'trophy_you', scene: 'hall', tier: 3, kind: 'hard', name: 'The trophy plaque said YOU', region: [3555, 440, 132, 70], s: { trophyYou: true }, readability: { status: 'rework', note: 'Readability pass 2026-11-15: rework. 132x70 plaque text is too small to read at play distance; the trophy also tilts and catches a glint.' } },
  { id: 'long_hall', scene: 'hall', tier: 2, kind: 'over', name: 'The hallway was longer', region: [360, 330, 280, 300], s: { zf: 8.5 } },
  { id: 'handprints', scene: 'hall', tier: 2, kind: 'easy', name: 'Handprints on the far doors', region: [395, 365, 210, 215], s: { handprints: true } },
  { id: 'figure', scene: 'hall', tier: 1, kind: 'over', name: 'Someone stood at the end of the hall', region: [450, 330, 130, 260], s: { figure: true } },
  { id: 'ceiling_hole', scene: 'hall', tier: 2, kind: 'easy', name: 'Something looked down from the ceiling', region: [100, 30, 230, 160], s: { ceilingHole: true } },
  { id: 'banner_home', scene: 'hall', tier: 3, kind: 'hard', name: 'The banner said GO HOME!', region: [2390, 380, 220, 100], s: { banner: 'GO HOME!' }, readability: { status: 'keep', note: 'Readability pass 2026-11-15: keep. Whole-banner text change, 220x100, large enough to read on a phone.' } },
  // ---- classroom
  { id: 'board_repeat', scene: 'class', tier: 1, kind: 'easy', name: 'The chalkboard said "I will stay after class."', region: [110, 210, 780, 360], s: { board: 'repeat' } },
  { id: 'board_date', scene: 'class', tier: 3, kind: 'hard', name: 'The board said October 32', region: [600, 255, 280, 70], s: { board: 'date' }, readability: { status: 'rework', note: 'Readability pass 2026-11-15: rework. October 32 in a 280x70 strip is small text; chalk the wrong date large across the top of the board as well.' } },
  { id: 'clock_fast', scene: 'class', tier: 1, kind: 'easy', motion: true, name: 'The classroom clock spun too fast', region: [440, 80, 120, 120], s: { clock: 'fast' } },
  { id: 'teacher_shadow', scene: 'class', tier: 2, kind: 'over', name: 'A teacher\'s shadow, but no teacher', region: [180, 230, 460, 340], s: { shadow: true } },
  { id: 'apple_core', scene: 'class', tier: 3, kind: 'hard', name: 'Someone ate the teacher\'s apple', region: [590, 570, 70, 80], s: { apple: 'core' }, readability: { status: 'rework', note: 'Readability pass 2026-11-15: rework. 70x80 — the smallest region in the game; add crumbs scattered on the desk so the tell is bigger than the apple.' } },
  { id: 'globe_spin', scene: 'class', tier: 2, kind: 'easy', motion: true, name: 'The globe was spinning', region: [760, 500, 120, 150], s: { globe: true } },
  { id: 'window_night', scene: 'class', tier: 1, kind: 'easy', name: 'It was night outside the windows', region: [1070, 160, 860, 470], s: { night: true } },
  { id: 'blinds_sway', scene: 'class', tier: 3, kind: 'hard', motion: true, name: 'The blinds swayed with the windows shut', region: [1070, 160, 860, 150], s: { blinds: true }, readability: { status: 'keep', note: 'Readability pass 2026-11-15: keep. Motion tell across an 860px-wide window; movement is spottable without reading detail.' } },
  { id: 'plant_huge', scene: 'class', tier: 2, kind: 'easy', name: 'The plant had grown huge', region: [1650, 300, 330, 360], s: { plant: 'huge' } },
  { id: 'chart_eights', scene: 'class', tier: 3, kind: 'hard', name: 'Every element on the chart was 8', region: [2055, 145, 330, 240], s: { chart: 'eights' }, readability: { status: 'keep', note: 'Readability pass 2026-11-15: keep. Whole-chart content change, 330x240; the repeated 8s read as a pattern, not single glyphs.' } },
  { id: 'map_flipped', scene: 'class', tier: 3, kind: 'hard', name: 'The world map was mirrored', region: [2615, 145, 330, 240], s: { map: 'flipped' }, readability: { status: 'keep', note: 'Readability pass 2026-11-15: keep. Mirrored continents, 330x240; the flipped shape reads at a glance.' } },
  { id: 'students_stare', scene: 'class', tier: 1, kind: 'over', motion: true, name: 'Every student was staring at you', region: [2060, 380, 880, 300], s: { students: 'stare' } },
  { id: 'student_noface_class', scene: 'class', tier: 2, kind: 'hard', name: 'A student had no face', region: [2150, 560, 100, 110], s: { noface: 4 } },
  { id: 'extra_desk', scene: 'class', tier: 2, kind: 'easy', name: 'There was an extra desk', region: [2270, 690, 180, 130], s: { extraDesk: true } },
  { id: 'door_face', scene: 'class', tier: 2, kind: 'over', name: 'A face in the door window', region: [3130, 310, 80, 170], s: { doorFace: true } },
  { id: 'backpack_breathe', scene: 'class', tier: 3, kind: 'over', motion: true, name: 'The backpack was breathing', region: [3385, 290, 110, 170], s: { backpack: true }, readability: { status: 'keep', note: 'Readability pass 2026-11-15: keep. Motion tell (breathing) on a showcase anomaly; movement carries the spot.' } },
  { id: 'poster_dear', scene: 'class', tier: 2, kind: 'hard', name: 'The READ poster said DEAR', region: [3680, 170, 150, 210], s: { poster: 'DEAR' } },
  // ---- content-depth set (2026-12-21, Lab lift): fresh tells reusing readable props, whole-prop changes only
  { id: 'poster_found', scene: 'hall', tier: 2, kind: 'easy', name: '"Lost & Found" became "Found & Lost"', region: [1388, 298, 92, 160], s: { posters: ['SCIENCE|FAIR', 'BE|KIND', 'FOUND &|LOST'] } },
  { id: 'banner_stay', scene: 'hall', tier: 2, kind: 'easy', name: 'The banner said STAY HORNETS!', region: [2390, 380, 220, 100], s: { banner: 'STAY HORNETS!' } },
  { id: 'plaque_infinity', scene: 'hall', tier: 2, kind: 'hard', name: 'The door said Room \u221e', region: [1712, 336, 88, 108], s: { plaque: '\u221e' } },
  { id: 'tree_bare', scene: 'hall', tier: 2, kind: 'easy', name: 'The courtyard tree had lost every leaf', region: [3730, 210, 240, 270], s: { tree: 'bare' } },
  { id: 'extinguisher_gone', scene: 'hall', tier: 2, kind: 'hard', name: 'The fire extinguisher was gone', region: [1860, 565, 105, 190], s: { extinguisher: 'gone' } },
  { id: 'board_names', scene: 'class', tier: 2, kind: 'hard', name: 'The board listed everyone who stayed', region: [110, 210, 780, 360], s: { board: 'names' } },
  { id: 'map_upside', scene: 'class', tier: 2, kind: 'easy', name: 'The world map hung upside down', region: [2615, 145, 330, 240], s: { map: 'upside' } },
  { id: 'poster_dread', scene: 'class', tier: 2, kind: 'easy', name: 'The READ poster said DREAD', region: [3680, 170, 150, 210], s: { poster: 'DREAD' } },
  // ---- rare (secret ending)
  { id: 'hall_pass', scene: 'hall', tier: 3, kind: 'hard', rare: true, name: 'A golden hall pass was taped to a locker', region: [3140, 396, 62, 50], s: { hallPass: true }, readability: { status: 'keep', note: 'Readability pass 2026-11-15: keep. Rare by design — the secret-ending trigger (62x50). Hard to spot on purpose; not a readability failure.' } },
  // ---- Winter Break (hallway only). Excluded from COMMON so the classic sampler never draws them.
  // Regions are sized for a phone slice of the panorama (~450px wide). Each tell is a whole prop, not a pixel.
  { id: 'wb_snowman_turn', pack: 'winter', scene: 'hall', tier: 1, kind: 'easy', name: 'The courtyard snowman had turned to face you', region: [3740, 220, 220, 250], s: { snowman: 'toward' } },
  { id: 'wb_advent_wrong', pack: 'winter', scene: 'hall', tier: 2, kind: 'easy', name: 'The advent calendar jumped to 25', region: [1210, 168, 300, 520], s: { advent: 'wrong' } },
  { id: 'wb_tree_dark', pack: 'winter', scene: 'hall', tier: 1, kind: 'easy', name: 'The Christmas tree had gone dark', region: [250, 360, 300, 560], s: { treeLights: 'off' } },
  { id: 'wb_santa_watch', pack: 'winter', scene: 'hall', tier: 2, kind: 'hard', motion: true, name: 'The Santa poster\'s eyes followed you', region: [1000, 148, 196, 420], s: { santa: 'watch' } },
  { id: 'wb_wreath_down', pack: 'winter', scene: 'hall', tier: 2, kind: 'easy', name: 'The wreath on Room 8 hung upside down', region: [1540, 390, 160, 170], s: { wreath: 'down' } },
  { id: 'wb_garland_gap', pack: 'winter', scene: 'hall', tier: 1, kind: 'easy', name: 'The garland was torn down in front of the lockers', region: [3080, 760, 520, 180], s: { garland: 'gap' } },
  { id: 'wb_stocking_you', pack: 'winter', scene: 'hall', tier: 2, kind: 'hard', name: 'A stocking was knitted with YOU', region: [3320, 250, 150, 460], s: { stocking: 'you' } },
  { id: 'wb_snow_inside', pack: 'winter', scene: 'hall', tier: 1, kind: 'easy', motion: true, name: 'Snow had piled up inside the hallway', region: [160, 820, 520, 160], s: { indoorSnow: true } },
  { id: 'wb_gift_open', pack: 'winter', scene: 'hall', tier: 2, kind: 'easy', name: 'The gift under the tree was torn open', region: [320, 760, 240, 180], s: { gift: 'open' } },
  { id: 'wb_cane_melt', pack: 'winter', scene: 'hall', tier: 3, kind: 'hard', name: 'The candy cane had melted onto the floor', region: [1460, 500, 280, 400], s: { cane: 'melt' } },
  { id: 'wb_elf_clock', pack: 'winter', scene: 'hall', tier: 2, kind: 'easy', name: 'The elf had climbed onto the clock', region: [1500, 30, 240, 230], s: { elf: 'clock' } },
  { id: 'wb_banner_stay', pack: 'winter', scene: 'hall', tier: 2, kind: 'easy', name: 'The banner said NO BREAK', region: [3160, 108, 460, 112], s: { holidayBanner: 'NO BREAK' } },
  { id: 'wb_flake_face', pack: 'winter', scene: 'hall', tier: 3, kind: 'hard', motion: true, name: 'A paper snowflake had a face', region: [500, 40, 240, 230], s: { snowflake: 'face' } },
  { id: 'wb_coat', pack: 'winter', scene: 'hall', tier: 1, kind: 'over', name: 'Someone in a red coat stood at the end of the hall', region: [560, 330, 180, 420], s: { coat: true } },
  { id: 'wb_bulb_eyes', pack: 'winter', scene: 'hall', tier: 2, kind: 'over', motion: true, name: 'The string lights were eyes', region: [1040, 40, 920, 120], s: { bulbEyes: true } },
];
export const byId = Object.fromEntries(ANOMALIES.map(a => [a.id, a]));
export const WINTER = ANOMALIES.filter(a => a.pack === 'winter');
export const COMMON = ANOMALIES.filter(a => !a.rare && a.pack !== 'winter');

// Readability pass summary (2026-11-15 desk review; real-device confirmation in docs/playtest-log.md).
export const READABILITY_PASS = {
  date: '2026-11-15',
  reviewed: ['portrait_smile', 'clock_thirteen', 'room_nine', 'locker_thirteen', 'extinguisher_upside', 'trophy_you', 'banner_home', 'board_date', 'apple_core', 'blinds_sway', 'chart_eights', 'map_flipped', 'backpack_breathe', 'hall_pass'],
  kept: ['portrait_smile', 'extinguisher_upside', 'banner_home', 'blinds_sway', 'chart_eights', 'map_flipped', 'backpack_breathe', 'hall_pass'],
  reworked: ['clock_thirteen', 'room_nine', 'locker_thirteen', 'trophy_you', 'board_date', 'apple_core'],
  cut: [],
};
