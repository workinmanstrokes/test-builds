/* Campaign, weapons, troops and upgrades. All places and units are fictional. */
(function (g) {
  'use strict';
  var MR = g.MR;

  /* res -1 = unlimited reserve */
  MR.WEAPONS = {
    pistol: { name: 'Service Revolver', dmg: 24, rate: 0.34, mag: 6, res: -1, reload: 1.3, range: 250, spread: 0.04, pellets: 1, move: 1, unlock: 0, note: 'Sidearm. Never runs dry.' },
    rifle: { name: 'Bolt Rifle', dmg: 58, rate: 0.72, mag: 8, res: 48, reload: 1.6, range: 430, spread: 0.018, pellets: 1, move: 1, unlock: 0, note: 'Accurate at long range. One or two hits to drop a rifleman.' },
    shotgun: { name: 'Trench Gun', dmg: 17, rate: 0.75, mag: 6, res: 36, reload: 1.9, range: 200, spread: 0.16, pellets: 7, move: 1, unlock: 2, note: 'Seven pellets. Clears a fire bay in one shot.' },
    smg: { name: 'Storm Carbine', dmg: 18, rate: 0.105, mag: 32, res: 128, reload: 2.0, range: 270, spread: 0.075, pellets: 1, move: 1, unlock: 4, note: 'Fast fire for close trench work.' },
    sharp: { name: 'Marksman Rifle', dmg: 115, rate: 1.05, mag: 5, res: 35, reload: 2.1, range: 540, spread: 0.006, pellets: 1, move: 0.96, unlock: 6, pierce: 1, note: 'One shot, one man. Its hard-nosed rounds go through steel shields.' },
    lmg: { name: 'Light Machine Gun', dmg: 26, rate: 0.13, mag: 47, res: 141, reload: 3.1, range: 390, spread: 0.055, pellets: 1, move: 0.84, unlock: 8, note: 'Heavy and slow to load, but it holds a line alone.' }
  };

  MR.KINDS = {
    player: { hp: 100, speed: 132, sight: 430 },
    pal: { name: 'Rifleman', hp: 85, speed: 128, sight: 340, range: 320, dmg: 21, rate: 1.5, spread: 0.075, react: 0.5 },
    lg: { name: 'Section gunner', hp: 95, speed: 120, sight: 360, range: 340, dmg: 11, rate: 0.13, burst: 7, pause: 1.6, spread: 0.09, react: 0.6 },
    ally: { name: 'Old Bess', hp: 620, speed: 0, drive: 36, r: 32, armour: 1, sight: 400, range: 300, dmg: 9, rate: 0.14, burst: 8, pause: 2.2, spread: 0.11, react: 0.8, turn: 1.6 },
    medic: { name: 'Stretcher-bearer', hp: 85, speed: 134, sight: 260, range: 200, dmg: 14, rate: 1.4, spread: 0.1, react: 0.7 },
    r: { name: 'Rifleman', hp: 62, speed: 92, sight: 330, range: 310, dmg: 14, rate: 1.6, spread: 0.07, react: 0.65 },
    a: { name: 'Raider', hp: 72, speed: 126, sight: 310, range: 190, dmg: 6, rate: 0.14, burst: 6, pause: 1.5, spread: 0.13, react: 0.45, melee: 20 },
    g: { name: 'Bomber', hp: 62, speed: 96, sight: 300, range: 230, dmg: 10, rate: 1.9, spread: 0.09, react: 0.7, bombs: 1 },
    m: { name: 'Machine gunner', hp: 95, speed: 0, sight: 380, range: 350, dmg: 6, rate: 0.12, burst: 10, pause: 2.4, spread: 0.095, react: 1, turn: 1.7 },
    s: { name: 'Sniper', hp: 48, speed: 0, sight: 520, range: 520, dmg: 34, rate: 3.4, spread: 0.008, react: 1.7, turn: 3 },
    o: { name: 'Officer', hp: 190, speed: 104, sight: 350, range: 260, dmg: 12, rate: 0.55, spread: 0.06, react: 0.45, bombs: 1 },
    h: { name: 'Shieldman', hp: 80, speed: 70, sight: 310, range: 190, dmg: 11, rate: 1.0, spread: 0.08, react: 0.6, rush: 110, turn: 2.6 },
    f: { name: 'Burner', hp: 105, speed: 80, sight: 300, range: 118, flame: 4.2, spread: 0, react: 0.7, rush: 84, turn: 3.2 },
    t: { name: 'Mortar crew', hp: 75, speed: 0, sight: 260, range: 170, dmg: 8, rate: 1.3, spread: 0.1, react: 1, mortar: 1, turn: 3 },
    x: { name: 'Stormtrooper', hp: 78, speed: 124, sight: 330, range: 215, dmg: 7, rate: 0.11, burst: 5, pause: 1.3, spread: 0.11, react: 0.4, bombs: 1, rush: 150, turn: 6 },
    p: { name: 'Artillery observer', hp: 55, speed: 0, sight: 600, range: 240, dmg: 12, rate: 0.9, spread: 0.08, react: 0.9, calls: 7, turn: 3 },
    k: { name: 'Landship', hp: 480, speed: 0, drive: 27, r: 32, armour: 1, sight: 420, range: 310, dmg: 6, rate: 0.13, burst: 9, pause: 2.6, spread: 0.11, react: 1, turn: 1.3 }
  };
  /* Field guide, shown once a kind has been met */
  MR.GUIDE = [
    ['r', 'Patient, and accurate if you stand still. Drops to one or two rifle hits.'],
    ['a', 'Runs straight at you with a carbine and a knife. Back away and fire.'],
    ['g', 'Throws bombs into your trench. Watch for the red ring and move.'],
    ['m', 'Cannot turn quickly. Come in from the side.'],
    ['s', 'The red line means he has you. Break it before it settles.'],
    ['h', 'His plate stops rounds from the front. Flank him, bomb him, or use the Marksman Rifle.'],
    ['f', 'Deadly inside twelve yards. Shoot early: the tank on his back goes up with him.'],
    ['t', 'Drops shells wherever you were last seen. Keep moving until you reach him.'],
    ['x', 'Sprints in close, lobs stick bombs, then fires from the hip. Stop him before he reaches your bay.'],
    ['p', 'Calls shells onto anything he can see. Break his line of sight, or drop him first.'],
    ['o', 'Tough, and worth two supplies. The men around him shoot better for it.'],
    ['k', 'Rifles do nothing. Five bombs, or two charges planted on the hull.']
  ];

  MR.UPGRADES = [
    { id: 'coat', name: 'Greatcoat', max: 3, note: '+15 health per level' },
    { id: 'drill', name: 'Loading drill', max: 3, note: '10% faster reloads per level' },
    { id: 'web', name: 'Webbing', max: 3, note: '+25% spare ammunition per level' },
    { id: 'bombs', name: 'Bomb bag', max: 3, note: '+1 grenade carried per level' },
    { id: 'mask', name: 'Box respirator', max: 3, note: '+40% clean air in gas per level' },
    { id: 'squad', name: 'Section strength', max: 3, note: '+1 rifleman at the start per level' },
    { id: 'grit', name: 'Field dressings', max: 2, note: 'Recover further and faster when out of the fight' },
    { id: 'blade', name: 'Bayonet drill', max: 2, note: '+25 bayonet damage per level' }
  ];
  MR.upgradeCost = function (level) { return level + 1; };

  MR.DIFF = [
    { name: 'Recruit', dmg: 0.6, spread: 1.4, hp: 0.85, lead: 0.45, note: 'Lighter hits, shakier enemy aim' },
    { name: 'Regular', dmg: 1, spread: 1, hp: 1, lead: 0.75, note: 'The intended challenge' },
    { name: 'Veteran', dmg: 1.2, spread: 0.92, hp: 1.1, lead: 0.85, note: 'Every open yard costs you' }
  ];

  MR.SHOP = [
    { id: 'ammo', name: 'Ammunition', cost: 1, note: 'Fill all pouches' },
    { id: 'bombs', name: 'Grenades', cost: 1, note: 'Fill the bomb bag' },
    { id: 'aid', name: 'Field dressing', cost: 2, note: 'Restore 70 health and a fresh mask filter' },
    { id: 'rum', name: 'Rum ration', cost: 1, note: '+25 morale' },
    { id: 'men', name: 'Reinforcements', cost: 3, note: 'Two riflemen join you' },
    { id: 'gunner', name: 'Section gunner', cost: 3, note: 'A light machine gunner joins you' }
  ];

  var W = 26;
  function base(b, front, support, cx) {
    var F = b.line(front, 1, W - 2, {}), S = b.line(support, 1, W - 2, { phase: 3 });
    var a = b.comm(cx[0], F.ys[cx[0]], S.ys[cx[0]] + 1), z = b.comm(cx[1], F.ys[cx[1]], S.ys[cx[1]] + 1);
    return { F: F, S: S, A: a, Z: z };
  }

  MR.MISSIONS = [
    {
      id: 'standto', line: 20, name: 'Stand-To', date: '4 March 1917', w: W, h: 44, seed: 1101, par: 170, morale: 60, supplies: 3,
      env: { time: 'dawn', weather: 'mist' }, pin: [30, 87],
      brief: 'You join the 9th Fenmoor Rifles in the line below Marrow Ridge. The wire was heard twanging all night. Draw your kit, carry bombs up to the front trench, and be on the fire step before they come.',
      hint: 'Left thumb moves. Hold FIRE to shoot at the nearest enemy, or drag it to aim yourself.',
      build: function (b) {
        var h = base(b, 20, 31, [5, 17]);
        b.ramps(h.F, [3, 12, 20], -1); b.ramps(h.S, [9], -1); b.parapet(h.F, -1, 0.95);
        b.wire(14, 1, 24, [7, 18]); b.wire(15, 3, 22, [7, 12, 18]);
        b.waste(3, 12, { craters: 22, water: 3, trees: 7 }); b.waste(16, 18, { craters: 5 });
        b.start = [12, h.S.ys[12]];
        var d = b.depot(h.S, 20); b.depot(h.F, 9);
        b.pal('pal', 8, h.F.ys[8]); b.pal('pal', 15, h.F.ys[15]); b.pal('pal', 11, h.F.ys[11]);
        b.pick('ammo', 14, h.F.ys[14]); b.pick('aid', 3, h.F.ys[3]);
        b.obj({ type: 'depot', text: 'Reach the supply depot and press USE', at: d, say: ['Sgt. Orrin: "Depot is along the trench to your right. Draw what you need."'] });
        b.obj({ type: 'collect', text: 'Collect the bomb crates', items: [[4, h.S.ys[4]], h.A[6], h.Z[7]], say: ['Sgt. Orrin: "Three crates of bombs, scattered by last night\'s shelling. Bring them up."'] });
        b.obj({ type: 'defend', text: 'Hold the front trench', at: [12, h.F.ys[12]], r: 6, time: 75, say: ['Sgt. Orrin: "Whistles! Here they come. Stay low, the parapet will save you."', 'Fire from inside the trench. Most rounds from open ground pass over your head.'],
          waves: [{ at: 1, k: 'rrr', x: 7, y: 3 }, { at: 16, k: 'rrr', x: 18, y: 3 }, { at: 34, k: 'rrar', x: 12, y: 3 }, { at: 54, k: 'arra', x: 7, y: 3 }] });
      }
    },
    {
      id: 'overtop', line: 46, name: 'Over the Top', date: '19 March 1917', w: W, h: 60, seed: 2207, par: 160, morale: 62, supplies: 3,
      env: { time: 'day', weather: 'rain' }, pin: [64, 81], vet: { dmg: 1.05, spread: 1, hp: 1.05, lead: 0.75 },
      brief: 'The battalion goes over at first light. Use the shell holes, take the forward sap, then clear the enemy front trench. Rain has filled the low ground and it will slow you badly.',
      hint: 'Craters give partial cover. Barbed wire slows and cuts you: find a gap, or stand by it and hold USE.',
      build: function (b) {
        var h = base(b, 46, 53, [6, 18]);
        b.ramps(h.F, [4, 11, 19], -1); b.parapet(h.F, -1, 0.8);
        var sap = b.line(32, 6, 19, { phase: 2 });
        b.ramps(sap, [8, 16], 1); b.ramps(sap, [7, 13, 18], -1); b.parapet(sap, 1, 0.7);
        var E = b.line(15, 1, 24, { phase: 1 }), R = b.line(7, 1, 24, {});
        b.comm(8, E.y - 7, E.ys[8]); b.comm(19, R.ys[19], E.ys[19]);
        b.ramps(E, [4, 12, 20], 1); b.ramps(E, [13], -1); b.parapet(E, 1, 0.8);
        b.wire(42, 1, 24, [4, 11, 19]); b.wire(37, 3, 23, [9, 17]); b.wire(22, 1, 24, [5, 13, 20]); b.wire(23, 2, 22, [5, 13, 20]);
        b.waste(36, 44, { craters: 22, water: 4, trees: 4 }); b.waste(20, 30, { craters: 26, water: 6, trees: 6 });
        b.start = [12, h.F.ys[12]]; b.depot(h.F, 8); b.depot(sap, 11); b.depot(E, 9);
        b.pal('pal', 10, h.F.ys[10]); b.pal('pal', 14, h.F.ys[14]); b.pal('pal', 16, h.F.ys[16]); b.pal('medic', 8, h.F.ys[8]);
        b.garrison(sap, 'rrrr', 7, 18);
        b.garrison(E, 'rrgrrr', 3, 22); b.garrison(R, 'rar', 4, 20);
        b.pick('ammo', 9, sap.ys[9]); b.pick('aid', 17, sap.ys[17]); b.pick('aid', 6, sap.ys[6]); b.pick('supply', 15, E.ys[15]); b.pick('bombs', 4, E.ys[4]);
        b.obj({ type: 'capture', text: 'Capture the forward sap', at: [12, sap.ys[12]], r: 4, time: 10, waves: [{ at: 14, k: 'rr', x: 12, y: 20 }], say: ['Capt. Hale: "Over the top! Keep moving, crater to crater."'], shell: 1 });
        b.obj({ type: 'capture', text: 'Take the enemy front trench', at: [6, E.ys[6]], r: 3.5, time: 10, shell: 1, waves: [{ at: 22, k: 'rr', x: 5, y: 3 }], say: ['Capt. Hale: "Good work. Next stop, their front line. Bomb the bays before you jump in."'] });
        b.obj({ type: 'capture', text: 'Clear the eastern bays', at: [20, E.ys[20]], r: 3.5, time: 14, waves: [{ at: 7, k: 'rr', x: 19, y: 7 }], say: ['Capt. Hale: "Work east along the trench. Corner by corner."'] });
      }
    },
    {
      id: 'listening', line: 44, name: 'The Listening Post', date: '2 April 1917', w: W, h: 56, seed: 3313, par: 170, morale: 58, supplies: 3,
      env: { time: 'night', weather: 'clear' }, pin: [22, 74], vet: { dmg: 1.05, spread: 1, hp: 1.05, lead: 0.75 },
      brief: 'A night raid. Their signallers keep dispatches in the forward trench and a machine gun covers the approach. Bring back three dispatch cases and leave that gun silent.',
      hint: 'Enemies see poorly at night until you fire or a flare goes up. The Trench Gun is now in the armoury.',
      build: function (b) {
        var h = base(b, 44, 50, [7, 17]);
        b.ramps(h.F, [3, 12, 21], -1); b.parapet(h.F, -1, 0.7);
        var E = b.line(22, 1, 24, { phase: 4 }), R = b.line(12, 1, 24, { phase: 2 });
        b.comm(4, R.ys[4], E.ys[4]); b.comm(13, R.ys[13], E.ys[13]); b.comm(21, R.ys[21], E.ys[21]);
        b.ramps(E, [3, 10, 17, 22], 1); b.ramps(R, [9], 1); b.ramps(E, [8], -1); b.parapet(E, 1, 0.75);
        b.wire(30, 1, 24, [3, 9, 20]); b.wire(31, 4, 24, [9, 20]); b.wire(39, 2, 20, [6, 14]);
        b.waste(32, 42, { craters: 22, water: 6, trees: 8 }); b.waste(27, 29, { craters: 6 });
        b.start = [12, h.F.ys[12]]; b.depot(h.F, 9); b.depot(R, 16);
        b.pal('pal', 11, h.F.ys[11]); b.pal('pal', 14, h.F.ys[14]); b.pal('pal', 9, h.F.ys[9]);
        b.garrison(E, 'rrar', 3, 23); b.garrison(R, 'rr', 4, 22);
        b.room(11, 18, 3, 2); b.foe('m', 14, E.ys[14], 'gun');
        b.pick('ammo', 6, E.ys[6]); b.pick('aid', 20, R.ys[20]); b.pick('aid', 12, E.ys[12]); b.pick('supply', 7, R.ys[7]);
        b.obj({ type: 'kill', tag: 'gun', text: 'Silence the machine gun', flare: 1, say: ['Cpl. Teague: "Freeze when a flare goes up. Come at that gun from the flank."'] });
        b.obj({ type: 'collect', text: 'Find the dispatch cases', items: [[3, E.ys[3]], [21, R.ys[21]], [10, R.ys[10]]], flare: 1, say: ['Cpl. Teague: "Now the dispatches. Quick, before their supports wake."'], waves: [{ at: 28, k: 'rr', x: 12, y: 2 }] });
        b.obj({ type: 'reach', text: 'Return to our lines', at: [12, h.F.ys[12]], r: 3, flare: 1, say: ['Cpl. Teague: "That\'s the lot. Home, sharpish!"'], waves: [{ at: 2, k: 'rar', x: 12, y: 4 }] });
      }
    },
    {
      id: 'harvest', line: 49, name: 'Iron Harvest', date: '17 April 1917', w: W, h: 62, seed: 4421, par: 270, morale: 60, supplies: 4,
      env: { time: 'day', weather: 'overcast' }, pin: [60, 66],
      brief: 'Three field guns behind Quarry Trench have our range to the yard. Break through under their fire, set a charge on each gun, and hold the quarry road until the engineers come up.',
      hint: 'Watch for red circles: that is where the next shell lands. Set charges by holding USE beside a gun, then run.',
      build: function (b) {
        var h = base(b, 49, 56, [5, 19]);
        b.ramps(h.F, [4, 12, 20], -1); b.parapet(h.F, -1, 0.8);
        var E = b.line(27, 1, 24, { phase: 2 });
        b.ramps(E, [3, 11, 21], 1); b.ramps(E, [6, 15, 22], -1); b.parapet(E, 1, 0.85);
        b.wire(33, 1, 24, [4, 12, 21]); b.wire(34, 1, 24, [4, 12, 21]); b.wire(44, 2, 24, [5, 13, 20]);
        b.ruin(3, 37, 6, 5); b.ruin(16, 38, 6, 5);
        b.waste(35, 47, { craters: 28, water: 7, trees: 8, bags: 7 }); b.waste(15, 24, { craters: 12, trees: 6, bags: 6 }); b.waste(4, 9, { craters: 10, trees: 6 });
        b.start = [12, h.F.ys[12]]; b.depot(h.F, 9); b.depot(E, 13);
        b.pal('pal', 10, h.F.ys[10]); b.pal('pal', 14, h.F.ys[14]); b.pal('pal', 6, h.F.ys[6]); b.pal('medic', 16, h.F.ys[16]);
        b.garrison(E, 'rgrmrar', 3, 23);
        var t = [b.target('gun', 5, 13), b.target('gun', 13, 11), b.target('gun', 20, 13)];
        b.bags(3, 15, 7); b.bags(11, 13, 15); b.bags(18, 15, 22);
        [[5, 11], [13, 9], [20, 11]].forEach(function (p) { b.foe('r', p[0] - 1, p[1]); b.foe('r', p[0] + 1, p[1]); });
        b.foe('s', 9, 7);
        b.pick('ammo', 7, E.ys[7]); b.pick('aid', 18, E.ys[18]); b.pick('bombs', 21, E.ys[21]); b.pick('supply', 11, 20);
        b.obj({ type: 'capture', text: 'Break into Quarry Trench', at: [11, E.ys[11]], r: 4, time: 12, shell: 2, waves: [{ at: 18, k: 'rra', x: 12, y: 4 }], say: ['Capt. Hale: "Their guns are ranged on the open ground. Do not stand still."'] });
        b.obj({ type: 'destroy', text: 'Destroy the field guns', targets: t, shell: 1, say: ['Capt. Hale: "Charges on all three. Four seconds on the fuse."'], waves: [{ at: 30, k: 'rar', x: 12, y: 2 }] });
        b.obj({ type: 'defend', text: 'Hold the quarry road', at: [13, 14], r: 5, time: 50, say: ['Capt. Hale: "Counter-attack from the north. Hold here!"'], waves: [{ at: 1, k: 'rrr', x: 6, y: 2 }, { at: 15, k: 'arr', x: 19, y: 2 }, { at: 31, k: 'rrga', x: 12, y: 2 }] });
      }
    },
    {
      id: 'greenfog', line: 45, name: 'Green Fog', date: '8 May 1917', w: W, h: 58, seed: 5531, par: 180, morale: 50, supplies: 4,
      env: { time: 'dusk', weather: 'mist', wind: [4, 7] }, pin: [36, 58], vet: { dmg: 1.05, spread: 1, hp: 1.05, lead: 0.78 },
      brief: 'Gas came down on the forward company at dusk. Four wounded men are still lying out there. Treat them, get them on their feet, then wreck the cylinder dump that did it.',
      hint: 'Your respirator lasts a few seconds in gas. Watch the mask gauge and step out to breathe.',
      build: function (b) {
        var h = base(b, 45, 52, [6, 18]);
        b.ramps(h.F, [3, 12, 20], -1); b.parapet(h.F, -1, 0.7);
        var E = b.line(19, 1, 24, { phase: 5 }), R = b.line(9, 1, 24, { phase: 1 });
        b.comm(6, R.ys[6], E.ys[6]); b.comm(18, R.ys[18], E.ys[18]);
        b.ramps(E, [3, 12, 21], 1); b.ramps(R, [12], 1); b.ramps(E, [11], -1); b.parapet(E, 1, 0.75);
        b.ruin(9, 31, 7, 6);
        b.wire(26, 1, 24, [4, 13, 21]); b.wire(40, 2, 23, [4, 12, 20]);
        b.waste(28, 43, { craters: 34, water: 7, trees: 12, bags: 6 }); b.waste(13, 17, { craters: 6 });
        b.start = [12, h.F.ys[12]]; b.depot(h.F, 9); b.depot(E, 14);
        b.pal('pal', 10, h.F.ys[10]); b.pal('pal', 15, h.F.ys[15]); b.pal('medic', 13, h.F.ys[13]);
        b.garrison(E, 'rsrgrarsr', 3, 23); b.garrison(R, 'rargr', 4, 21);
        b.foe('r', 5, 29); b.foe('r', 20, 29); b.foe('r', 11, 28); b.foe('a', 14, 28);
        b.room(8, 6, 3, 6); b.room(16, 6, 3, 6);
        var t = [b.target('gas', 9, 6), b.target('gas', 17, 6)];
        b.pick('ammo', 12, 34); b.pick('aid', 7, E.ys[7]); b.pick('mask', 19, 36); b.pick('supply', 16, E.ys[16]); b.pick('bombs', 21, R.ys[21]);
        b.obj({ type: 'rescue', text: 'Treat the wounded', items: [[6, 37], [18, 38], [12, 33], [20, 32]], gas: 1, say: ['Bearer Quill: "They\'re out past the wire. Masks on, and watch the wind."'] });
        b.obj({ type: 'capture', text: 'Take the gas trench', at: [12, E.ys[12]], r: 4, time: 14, gas: 1, waves: [{ at: 16, k: 'rar', x: 12, y: 3 }], say: ['Bearer Quill: "They can walk, and they want to fight. Go on, finish it."'] });
        b.obj({ type: 'destroy', text: 'Blow up the cylinder dumps', targets: t, waves: [{ at: 6, k: 'arr', x: 12, y: 3 }], say: ['Sgt. Orrin: "Charges on the cylinders. Then get well clear of the cloud."'] });
      }
    },
    {
      id: 'undermine', line: 41, name: 'The Undermine', date: '7 June 1917', w: W, h: 52, seed: 6011, par: 170, morale: 56, supplies: 4,
      env: { time: 'under', weather: 'none' }, pin: [15, 47], vet: { dmg: 1.05, spread: 1, hp: 1, lead: 0.78 },
      brief: 'Our listeners hear picks under the front line: they are digging a mine beneath us. Go down through the Fenmoor gallery, break into their workings, and wreck both chambers before they can fire it. Then get out.',
      hint: 'No sky, no shells, and nowhere to flank. Shieldmen hold the galleries: a grenade goes over the plate.',
      build: function (b) {
        b.fill(MR.T.ROCK);
        b.room(9, 43, 8, 5); b.room(12, 34, 2, 9); b.room(3, 32, 20, 2); b.room(3, 24, 2, 8); b.room(21, 24, 2, 8); b.room(12, 28, 2, 4); b.room(10, 26, 6, 3);
        b.room(2, 18, 8, 6); b.room(16, 18, 8, 6); b.room(10, 20, 6, 2); b.room(12, 11, 2, 9); b.room(8, 4, 10, 7); b.room(4, 7, 4, 2); b.room(4, 9, 2, 9); b.room(18, 7, 4, 2); b.room(20, 9, 2, 9);
        b.start = [12, 45]; b.depotAt(15, 47); b.depotAt(12, 25);
        [[9, 43], [16, 43], [12, 37], [5, 32], [20, 32], [3, 27], [22, 27], [10, 26], [15, 26], [2, 20], [9, 18], [16, 18], [23, 21], [12, 14], [8, 6], [17, 4], [4, 12], [21, 12]].forEach(function (p) { b.decor('lamp', p[0], p[1]); });
        [[10, 43], [9, 46], [8, 33], [17, 32], [2, 22], [23, 19], [9, 5], [16, 9]].forEach(function (p) { b.decor('crate', p[0], p[1]); });
        var t = [b.target('dump', 5, 18), b.target('dump', 20, 18)];
        b.pal('pal', 11, 44); b.pal('pal', 14, 44); b.pal('medic', 13, 46);
        b.foe('r', 5, 33); b.foe('r', 20, 33); b.foe('a', 12, 32); b.foe('h', 3, 27); b.foe('h', 21, 27); b.foe('r', 11, 27); b.foe('a', 14, 26);
        b.foe('r', 4, 21); b.foe('a', 7, 20); b.foe('g', 8, 22); b.foe('r', 21, 21); b.foe('r', 18, 20); b.foe('g', 17, 22); b.foe('r', 12, 20);
        b.foe('o', 12, 6, 'miner'); b.foe('a', 10, 8); b.foe('r', 15, 6); b.foe('h', 12, 11);
        b.pick('aid', 13, 28); b.pick('bombs', 4, 32); b.pick('ammo', 22, 32); b.pick('bombs', 3, 19); b.pick('aid', 22, 22); b.pick('supply', 10, 21); b.pick('ammo', 16, 5); b.pick('rum', 9, 10); b.pick('aid', 13, 21);
        b.obj({ type: 'destroy', text: 'Wreck the two mine chambers', targets: t, say: ['Sapper Voss: "Quiet, now. Their gallery is through that wall, left and right."'], waves: [{ at: 40, k: 'rar', x: 12, y: 8 }] });
        b.obj({ type: 'kill', tag: 'miner', text: 'Stop the mining officer', say: ['Sapper Voss: "Their officer has the exploder box, north end. Do not let him wind it."'], waves: [{ at: 14, k: 'r', x: 12, y: 6 }] });
        b.obj({ type: 'reach', text: 'Get out before it blows', at: [12, 45], r: 2.4, limit: 60, say: ['Sapper Voss: "He lit it! Out! Everyone out!"'], waves: [{ at: 3, k: 'aa', x: 5, y: 8 }] });
      }
    },
    {
      id: 'embers', line: 51, name: 'Embers at Osier Mill', date: '22 August 1917', w: W, h: 64, seed: 6323, par: 240, morale: 58, supplies: 5,
      env: { time: 'dusk', weather: 'embers' }, pin: [44, 41],
      brief: 'Osier Mill has burned for two days and three of our signallers are still in its cellars. Mortars in the churchyard have the street ranged, and they have brought burners forward. Go house to house.',
      hint: 'Burners are lethal up close and explode when they fall. Mortars aim at where you were: keep moving.',
      build: function (b) {
        var h = base(b, 51, 58, [6, 18]);
        b.ramps(h.F, [3, 12, 20], -1); b.parapet(h.F, -1, 0.75);
        b.ruin(2, 38, 7, 6); b.ruin(17, 38, 7, 6); b.ruin(2, 28, 7, 7); b.ruin(16, 27, 8, 7); b.ruin(3, 16, 6, 7); b.ruin(17, 16, 7, 7); b.ruin(9, 6, 8, 6);
        b.wire(46, 2, 23, [5, 12, 20]); b.bags(10, 36, 11); b.bags(14, 36, 15); b.bags(10, 25, 11); b.bags(14, 25, 15); b.bags(11, 14, 14);
        b.waste(44, 49, { craters: 12, water: 2, trees: 3 }); b.waste(22, 43, { craters: 12, bags: 6, trees: 2 }); b.waste(3, 15, { craters: 9, trees: 5, bags: 3 });
        [[4, 40], [20, 41], [6, 31], [21, 30], [14, 33], [5, 19], [20, 18], [10, 21], [13, 8], [16, 45]].forEach(function (p) { if (!MR.SOLID[b.m.get(p[0], p[1])]) b.decor('fire', p[0], p[1]); });
        b.start = [12, h.F.ys[12]]; b.depot(h.F, 8); b.depotAt(9, 34); b.m.set(9, 34, MR.T.PROP);
        b.pal('pal', 10, h.F.ys[10]); b.pal('pal', 14, h.F.ys[14]); b.pal('lg', 16, h.F.ys[16]); b.pal('medic', 13, h.F.ys[13]);
        b.foe('r', 5, 41); b.foe('r', 19, 40); b.foe('a', 12, 38); b.foe('r', 10, 35); b.foe('g', 15, 34); b.foe('f', 12, 30); b.foe('r', 5, 30); b.foe('r', 19, 29); b.foe('r', 14, 26);
        b.foe('t', 6, 13, 'mortar'); b.foe('t', 19, 13, 'mortar'); b.foe('h', 12, 22); b.foe('f', 12, 17); b.foe('r', 6, 20); b.foe('r', 19, 20); b.foe('a', 9, 14); b.foe('r', 16, 13); b.foe('s', 13, 5);
        b.pick('ammo', 4, 42); b.pick('bombs', 21, 39); b.pick('aid', 7, 32); b.pick('ammo', 18, 31); b.pick('aid', 18, 19); b.pick('supply', 5, 21); b.pick('bombs', 12, 10);
        b.obj({ type: 'capture', text: 'Take the crossroads', at: [12, 31], r: 3.6, time: 12, waves: [{ at: 18, k: 'rar', x: 12, y: 14 }], say: ['Cpl. Teague: "Keep off the street. Go through the houses."'] });
        b.obj({ type: 'kill', tag: 'mortar', text: 'Silence the mortars', say: ['Cpl. Teague: "Two tubes in the churchyard, left and right. Do not stop moving."'], waves: [{ at: 20, k: 'rf', x: 12, y: 5 }] });
        b.obj({ type: 'rescue', text: 'Bring up the signallers', items: [[5, 24], [20, 24], [13, 12]], say: ['Bearer Quill: "Knocking, under the floors! Three of them. Come on."'], waves: [{ at: 14, k: 'rar', x: 6, y: 3 }] });
        b.obj({ type: 'defend', text: 'Hold the mill', at: [13, 15], r: 5, time: 50, say: ['Cpl. Teague: "They want it back. Get behind something that is not on fire."'], waves: [{ at: 1, k: 'rrr', x: 6, y: 3 }, { at: 15, k: 'fhr', x: 19, y: 3 }, { at: 32, k: 'rraf', x: 12, y: 3 }] });
      }
    },
    {
      id: 'relieved', line: 20, name: 'Hold Until Relieved', date: '11 December 1917', w: W, h: 48, seed: 6607, par: 215, morale: 55, supplies: 6,
      env: { time: 'day', weather: 'snow' }, pin: [78, 37],
      brief: 'Snow on the ridge and the relief is late. Their whole regiment is not. Hold the front as long as you can, fall back to the redoubt when ordered, and make them pay for the ground.',
      hint: 'Broken sandbags can be rebuilt with USE for one supply. Call reinforcements at the depot between waves.',
      build: function (b) {
        var h = base(b, 20, 33, [5, 18]);
        b.ramps(h.F, [3, 12, 21], -1); b.ramps(h.F, [9], 1); b.ramps(h.S, [4, 12, 20], -1); b.parapet(h.F, -1, 0.95); b.parapet(h.S, -1, 0.95);
        b.wire(14, 1, 24, [6, 19]); b.wire(15, 1, 24, [6, 19]); b.wire(27, 2, 23, [10, 16]);
        b.waste(3, 12, { craters: 20, trees: 10, bags: 3 }); b.waste(25, 31, { craters: 9, trees: 3 });
        b.start = [12, h.F.ys[12]]; b.depot(h.F, 8); b.depot(h.S, 14);
        b.pal('pal', 7, h.F.ys[7]); b.pal('pal', 10, h.F.ys[10]); b.pal('pal', 15, h.F.ys[15]); b.pal('pal', 18, h.F.ys[18]); b.pal('medic', 13, h.F.ys[13]);
        b.pick('ammo', 11, h.F.ys[11]); b.pick('bombs', 16, h.F.ys[16]); b.pick('ammo', 15, h.S.ys[15]); b.pick('aid', 9, h.S.ys[9]); b.pick('bombs', 20, h.S.ys[20]); b.pick('rum', 6, h.S.ys[6]);
        b.obj({ type: 'defend', text: 'Hold the front trench', at: [12, h.F.ys[12]], r: 6, time: 80, shell: 1, say: ['Capt. Hale: "Eighty seconds, that is all I ask of you."'],
          waves: [{ at: 1, k: 'rrr', x: 6, y: 2 }, { at: 14, k: 'rrgr', x: 19, y: 2 }, { at: 31, k: 'aarr', x: 12, y: 2 }, { at: 48, k: 'rrrg', x: 6, y: 2 }, { at: 63, k: 'aara', x: 19, y: 2 }] });
        b.obj({ type: 'reach', text: 'Fall back to the redoubt', at: [12, h.S.ys[12]], r: 3, say: ['Capt. Hale: "Fall back! Down the communication trenches!"'] });
        b.obj({ type: 'defend', text: 'Hold the redoubt until relieved', at: [12, h.S.ys[12]], r: 6, time: 95, shell: 1, say: ['Capt. Hale: "No further than this. The relief is on the road."'],
          waves: [{ at: 6, k: 'rrrg', x: 6, y: 2 }, { at: 24, k: 'aarr', x: 19, y: 2 }, { at: 42, k: 'rrgrr', x: 12, y: 2 }, { at: 60, k: 'ahag', x: 6, y: 2 }, { at: 76, k: 'orrr', x: 18, y: 2 }] });
      }
    },
    {
      id: 'storm', line: 22, name: 'The Storm Breaks', date: '12 February 1918', w: W, h: 50, seed: 6871, par: 210, morale: 56, supplies: 5,
      env: { time: 'night', weather: 'snow' }, pin: [84, 26],
      brief: 'Prisoners talk of new assault companies: picked men with carbines and sacks of stick bombs who do not stop at the wire. Tonight they come for the bombing post out in the sap. Hold the line, take the post back, and keep it until first light.',
      hint: 'Stormtroopers throw bombs from close range. Watch for red rings in the trench and move out of them, then catch them as they close.',
      build: function (b) {
        var h = base(b, 22, 35, [6, 18]);
        b.ramps(h.F, [3, 10, 20], -1); b.ramps(h.S, [5, 13, 20], -1); b.parapet(h.F, -1, 0.9); b.parapet(h.S, -1, 0.8);
        var sap = b.line(13, 8, 17, { phase: 1 }); b.comm(12, sap.ys[12], h.F.ys[12]); b.ramps(sap, [9, 16], -1); b.parapet(sap, -1, 0.85);
        b.wire(18, 1, 24, [5, 12, 19]); b.wire(7, 1, 24, [4, 13, 21]);
        b.waste(2, 11, { craters: 18, trees: 6, bags: 4 }); b.waste(15, 20, { craters: 10, water: 2 }); b.waste(26, 32, { craters: 6 });
        b.start = [12, h.F.ys[12]]; b.depot(h.F, 8); b.depot(h.S, 15);
        b.pal('pal', 7, h.F.ys[7]); b.pal('pal', 16, h.F.ys[16]); b.pal('medic', 18, h.F.ys[18]);
        b.garrison(sap, 'xxrx', 9, 16); b.foe('r', 5, 9); b.foe('s', 20, 4);
        b.pick('bombs', 5, h.F.ys[5]); b.pick('ammo', 13, h.F.ys[13]); b.pick('aid', 20, h.F.ys[20]); b.pick('ammo', 10, h.S.ys[10]); b.pick('rum', 16, sap.ys[16]);
        b.obj({ type: 'defend', text: 'Hold the front trench', at: [12, h.F.ys[12]], r: 6, time: 55, flare: 1, say: ['Sgt. Orrin: "Hear that? No whistles. They are already at the wire."', 'Stormtroopers throw bombs before they shoot. Move out of the red rings.'],
          waves: [{ at: 1, k: 'rrx', x: 7, y: 3 }, { at: 14, k: 'xxr', x: 18, y: 3 }, { at: 28, k: 'xgx', x: 12, y: 3 }, { at: 40, k: 'rxxr', x: 6, y: 3 }, { at: 50, k: 'xx', x: 19, y: 3 }] });
        b.obj({ type: 'capture', text: 'Retake the bombing post', at: [12, sap.ys[12]], r: 4, time: 10, say: ['Capt. Hale: "They are in the sap. Up the trench and bomb them out."'], waves: [{ at: 12, k: 'xr', x: 19, y: 3 }] });
        b.obj({ type: 'defend', text: 'Hold the post until first light', at: [12, sap.ys[12]], r: 5, time: 50, flare: 1, say: ['Capt. Hale: "Dawn is at six. Keep them out of that sap until then."'],
          waves: [{ at: 4, k: 'xxr', x: 6, y: 2 }, { at: 16, k: 'xxg', x: 19, y: 2 }, { at: 28, k: 'rxx', x: 6, y: 2 }, { at: 38, k: 'oxxxr', x: 12, y: 2 }] });
      }
    },
    {
      id: 'oldbess', line: 63, name: 'Old Bess', date: '21 March 1918', w: W, h: 76, seed: 7129, par: 260, morale: 60, supplies: 5,
      env: { time: 'dawn', weather: 'rain' }, pin: [56, 28],
      brief: 'The landship they call Old Bess is slow, blind and louder than God, and she is the only thing that will flatten that wire. Walk her across. She stops when you leave her, and she burns if bombers get close.',
      hint: 'Stay near Old Bess to keep her moving. If she is hurt, stand beside her on open ground and hold USE to repair.',
      build: function (b) {
        var h = base(b, 63, 69, [5, 19]);
        b.ramps(h.F, [3, 11, 20], -1); b.parapet(h.F, -1, 0.75);
        var E = b.line(39, 1, 24, { phase: 1 }), R = b.line(20, 1, 24, { phase: 4 });
        b.ramps(E, [3, 10, 17, 22], 1); b.ramps(E, [5, 14, 20], -1); b.ramps(R, [4, 12, 21], 1); b.ramps(R, [8, 16], -1); b.parapet(E, 1, 0.8); b.parapet(R, 1, 0.7);
        b.wire(56, 1, 24, [4]); b.wire(47, 1, 24, [21]); b.wire(48, 1, 24, [21]); b.wire(27, 1, 24, [3]); b.wire(28, 1, 24, [3]);
        b.waste(50, 61, { craters: 24, water: 7, trees: 7, bags: 4 }); b.waste(29, 37, { craters: 12, water: 3, trees: 6 }); b.waste(5, 17, { craters: 14, trees: 8, bags: 4 });
        b.start = [12, h.F.ys[12]]; b.depot(h.F, 8); b.depot(E, 11); b.depot(R, 10);
        b.pal('ally', 14, 59, 'bess'); for (var y = 58; y < 61; y++) for (var x = 13; x < 16; x++) b.m.set(x, y, MR.T.MUD);
        b.pal('pal', 10, h.F.ys[10]); b.pal('pal', 16, h.F.ys[16]); b.pal('lg', 13, h.F.ys[13]); b.pal('medic', 7, h.F.ys[7]);
        b.foe('r', 7, 53); b.foe('g', 19, 52); b.foe('r', 10, 50);
        b.garrison(E, 'rgmrhrgr', 3, 22); b.garrison(R, 'rrgmrhr', 3, 22); b.foe('t', 18, 13); b.foe('o', 13, 9, 'chief'); b.foe('r', 11, 11); b.foe('a', 15, 11);
        b.pick('bombs', 6, E.ys[6]); b.pick('ammo', 16, E.ys[16]); b.pick('aid', 19, E.ys[19]); b.pick('aid', 6, R.ys[6]); b.pick('ammo', 18, R.ys[18]); b.pick('supply', 21, 33);
        b.obj({ type: 'escort', text: 'Walk Old Bess to the wire', way: [[14, 52], [13, 45]], say: ['Driver Pym: "She goes when you go. Keep the bombers off her and she will do the rest."'], waves: [{ at: 10, k: 'gr', x: 20, y: 44 }] });
        b.obj({ type: 'capture', text: 'Clear the outwork trench', at: [12, E.ys[12]], r: 4, time: 12, waves: [{ at: 16, k: 'rar', x: 12, y: 24 }], say: ['Capt. Hale: "She has opened the wire. In you go!"'] });
        b.obj({ type: 'escort', text: 'Bring Old Bess up the hill', way: [[13, 34], [13, 25]], say: ['Driver Pym: "Up and over. Mind your toes."'], waves: [{ at: 8, k: 'rgr', x: 4, y: 24 }, { at: 24, k: 'ag', x: 21, y: 24 }] });
        b.obj({ type: 'kill', tag: 'chief', text: 'Take their sector commander', say: ['Capt. Hale: "Their commander is behind that last trench. Finish it."'], waves: [{ at: 22, k: 'rr', x: 6, y: 3 }] });
      }
    },
    {
      id: 'ironmist', line: 30, name: 'Iron in the Mist', date: '8 June 1918', w: W, h: 52, seed: 7351, par: 230, morale: 55, supplies: 7,
      env: { time: 'dusk', weather: 'mist' }, pin: [28, 27], vet: { dmg: 1.1, spread: 1, hp: 1, lead: 0.8 },
      brief: 'Engines, all night, on the far side of the mist. They have built landships of their own and today they mean to use them. Bombs are stacked in every bay. You will need them.',
      hint: 'A landship shrugs off rifles. Five bombs will stop one, or run in from the side and hold USE to plant a charge.',
      build: function (b) {
        var h = base(b, 30, 41, [5, 18]);
        b.ramps(h.F, [3, 9, 15, 21], -1); b.ramps(h.S, [4, 12, 20], -1); b.parapet(h.F, -1, 0.9); b.parapet(h.S, -1, 0.7);
        b.wire(22, 1, 24, [5, 12, 20]); b.wire(23, 1, 24, [5, 12, 20]);
        b.waste(4, 20, { craters: 30, trees: 9, water: 5, bags: 5 }); b.waste(33, 39, { craters: 7 });
        b.start = [12, h.F.ys[12]]; b.depot(h.F, 8); b.depot(h.F, 18); b.depot(h.S, 13);
        b.pal('pal', 7, h.F.ys[7]); b.pal('pal', 10, h.F.ys[10]); b.pal('pal', 16, h.F.ys[16]); b.pal('lg', 13, h.F.ys[13]); b.pal('medic', 14, h.F.ys[14]);
        [[4, 'F'], [11, 'F'], [17, 'F'], [22, 'F'], [8, 'S'], [17, 'S']].forEach(function (p) { b.pick('bombs', p[0], h[p[1]].ys[p[0]]); }); b.pick('ammo', 14, h.F.ys[14]); b.pick('aid', 6, h.F.ys[6]); b.pick('aid', 20, h.S.ys[20]); b.pick('ammo', 11, h.S.ys[11]);
        b.obj({ type: 'defend', text: 'Hold the front trench', at: [12, h.F.ys[12]], r: 6, time: 45, say: ['Sgt. Orrin: "Infantry first. Then whatever is making that noise."'], waves: [{ at: 1, k: 'rrr', x: 7, y: 3 }, { at: 16, k: 'rhr', x: 18, y: 3 }, { at: 30, k: 'rag', x: 12, y: 3 }] });
        b.obj({ type: 'kill', tag: 'ship', text: 'Stop the landship', say: ['Sgt. Orrin: "There she is. Bombs! And if bombs run out, a charge on her belly."'], waves: [{ at: 1, k: 'k', tag: 'ship', x: 9, y: 4, way: [[9, 14], [10, 25]] }, { at: 9, k: 'rr', x: 9, y: 3 }, { at: 30, k: 'rar', x: 18, y: 3 }] });
        b.obj({ type: 'kill', tag: 'pair', text: 'Stop the second wave', say: ['Capt. Hale: "Two more, older and lighter. Four bombs apiece. Draw them from the depot."'], waves: [{ at: 3, k: 'k', tag: 'pair', x: 5, y: 4, way: [[5, 14], [6, 24]], hp: 0.8 }, { at: 42, k: 'k', tag: 'pair', x: 20, y: 4, way: [[20, 14], [19, 24]], hp: 0.8 }, { at: 18, k: 'rr', x: 12, y: 3 }, { at: 56, k: 'rr', x: 12, y: 3 }] });
        b.obj({ type: 'reach', text: 'See them off the slope', at: [12, 14], r: 3, say: ['Sgt. Orrin: "They are running. Would you look at that. Go and see them off."'] });
      }
    },
    {
      id: 'eyes', line: 57, name: 'Eyes on the Ridge', date: '8 August 1918', w: W, h: 66, seed: 7541, par: 240, morale: 64, supplies: 5,
      env: { time: 'day', weather: 'clear' }, pin: [34, 21],
      brief: 'The big push has begun and for once we are winning. But their observers still sit in the ruins on the ridge, and every gun behind it answers them. Take the sunken road, then find the spotters and put their eyes out, one by one.',
      hint: 'An observer calls a shell onto whatever he can see. Move from cover to cover so he loses you, and drop him before the next one lands.',
      build: function (b) {
        var h = base(b, 57, 62, [6, 18]);
        b.ramps(h.F, [3, 11, 20], -1); b.parapet(h.F, -1, 0.7);
        var E = b.line(40, 1, 24, { phase: 3 });
        b.ramps(E, [4, 12, 20], 1); b.ramps(E, [7, 16], -1); b.parapet(E, 1, 0.8);
        b.wire(48, 1, 24, [4, 11, 19]); b.wire(33, 1, 24, [6, 14, 21]);
        b.ruin(2, 20, 7, 6); b.ruin(17, 22, 7, 6); b.ruin(9, 9, 8, 6);
        b.waste(44, 54, { craters: 26, water: 4, trees: 6, bags: 6 }); b.waste(27, 36, { craters: 16, trees: 8, bags: 6 }); b.waste(3, 19, { craters: 12, trees: 10, bags: 4 });
        b.start = [12, h.F.ys[12]]; b.depot(h.F, 8); b.depot(E, 11);
        b.pal('pal', 9, h.F.ys[9]); b.pal('pal', 15, h.F.ys[15]); b.pal('pal', 6, h.F.ys[6]); b.pal('lg', 13, h.F.ys[13]); b.pal('medic', 17, h.F.ys[17]);
        b.garrison(E, 'rrgxrhr', 3, 22); b.foe('p', 12, 45); b.foe('r', 7, 44); b.foe('r', 18, 45);
        b.foe('p', 5, 23, 'eye'); b.foe('x', 4, 21); b.foe('r', 7, 24);
        b.foe('p', 20, 25, 'eye'); b.foe('x', 19, 23); b.foe('h', 21, 27);
        b.foe('p', 13, 11, 'eye'); b.foe('x', 11, 13); b.foe('r', 15, 12); b.foe('o', 12, 8); b.foe('s', 21, 6);
        b.pick('ammo', 6, E.ys[6]); b.pick('aid', 17, E.ys[17]); b.pick('bombs', 21, E.ys[21]); b.pick('aid', 12, 30); b.pick('ammo', 3, 17); b.pick('supply', 20, 18);
        b.obj({ type: 'capture', text: 'Take the sunken road', at: [12, E.ys[12]], r: 4, time: 12, say: ['Capt. Hale: "There is an observer in that road. Every minute he lives, the guns get closer."'], waves: [{ at: 14, k: 'rxr', x: 12, y: 30 }] });
        b.obj({ type: 'kill', tag: 'eye', text: 'Silence the three observers', say: ['Capt. Hale: "Three more up in the ruins. Keep to the craters and take them one at a time."'], waves: [{ at: 20, k: 'xr', x: 4, y: 30 }, { at: 45, k: 'xx', x: 20, y: 30 }] });
        b.obj({ type: 'defend', text: 'Hold the ridge', at: [12, 16], r: 6, time: 45, say: ['Sgt. Orrin: "Blind as moles now. They will try to take it back."'],
          waves: [{ at: 3, k: 'xxr', x: 6, y: 2 }, { at: 18, k: 'rhx', x: 19, y: 2 }, { at: 32, k: 'oxxr', x: 12, y: 2 }] });
      }
    },
    {
      id: 'concrete', line: 56, name: 'The Concrete Line', date: '3 September 1918', w: W, h: 68, seed: 7717, par: 220, morale: 62, supplies: 5,
      env: { time: 'dusk', weather: 'storm' }, pin: [46, 17], vet: { dmg: 1.1, spread: 1, hp: 1.05, lead: 0.8 },
      brief: 'Two pillboxes and a command bunker stand between us and the crest. Machine guns cover each other across the slope. Get behind them, blow them in, and take Major Varn\'s command post.',
      hint: 'Pillbox guns only fire through their slits. Go wide and come in by the rear door.',
      build: function (b) {
        var h = base(b, 56, 62, [6, 18]);
        b.ramps(h.F, [3, 12, 20], -1); b.parapet(h.F, -1, 0.8);
        var E = b.line(23, 1, 24, { phase: 3 });
        b.ramps(E, [3, 11, 22], 1); b.ramps(E, [6, 18], -1); b.parapet(E, 1, 0.8);
        b.wire(50, 2, 23, [4, 12, 20]); b.wire(43, 1, 24, [2, 12, 22]); b.wire(44, 1, 24, [2, 12, 22]); b.wire(29, 1, 24, [3, 11, 21]);
        b.bunker(4, 36, 6, 5, [[6, 36], [7, 36]], [[5, 40], [6, 40], [7, 40], [8, 40]]);
        b.bunker(16, 36, 6, 5, [[18, 36], [19, 36]], [[17, 40], [18, 40], [19, 40], [20, 40]]);
        b.foe('m', 6, 39); b.foe('m', 19, 39); b.foe('r', 8, 38); b.foe('r', 17, 38); b.foe('r', 6, 34); b.foe('r', 20, 34); b.foe('a', 12, 33); b.foe('g', 13, 37);
        var t = [b.target('dump', 5, 37), b.target('dump', 20, 37)];
        b.bunker(7, 8, 12, 8, [[12, 15], [13, 15], [7, 11], [7, 12]], [[9, 15], [16, 15]]);
        b.waste(45, 54, { craters: 24, water: 8, trees: 5, bags: 5 }); b.waste(30, 42, { craters: 20, water: 4, trees: 4 }); b.waste(17, 21, { craters: 10, bags: 5 });
        b.start = [12, h.F.ys[12]]; b.depot(h.F, 8); b.depot(E, 13);
        b.pal('pal', 10, h.F.ys[10]); b.pal('pal', 14, h.F.ys[14]); b.pal('pal', 16, h.F.ys[16]); b.pal('medic', 7, h.F.ys[7]);
        b.garrison(E, 'rrgrsarmr', 3, 23);
        b.foe('o', 13, 10, 'major'); b.foe('a', 10, 12); b.foe('a', 16, 12); b.foe('a', 11, 9); b.foe('r', 9, 10); b.foe('g', 16, 10); b.foe('m', 13, 12); b.foe('r', 4, 10); b.foe('r', 21, 11); b.foe('s', 13, 20);
        b.pick('aid', 8, 37); b.pick('ammo', 17, 37); b.pick('ammo', 8, E.ys[8]); b.pick('aid', 20, E.ys[20]); b.pick('bombs', 12, E.ys[12]); b.pick('supply', 5, E.ys[5]);
        b.obj({ type: 'destroy', text: 'Blow in the two pillboxes', targets: t, shell: 1, say: ['Capt. Hale: "Go wide round the flanks. The doors are on the north side."'] });
        b.obj({ type: 'capture', text: 'Take the crest trench', at: [12, E.ys[12]], r: 4, time: 15, shell: 1, waves: [{ at: 14, k: 'rarg', x: 4, y: 18 }], say: ['Capt. Hale: "The slope is blind now. Up to the crest!"'] });
        b.obj({ type: 'kill', tag: 'major', text: 'Defeat Major Varn', say: ['Sgt. Orrin: "Command bunker ahead. South door is covered, try the west."'], waves: [{ at: 14, k: 'rar', x: 3, y: 3 }] });
      }
    },
    {
      id: 'whistle', line: 63, name: 'The Last Whistle', date: '11 November 1918', w: W, h: 76, seed: 8821, par: 330, morale: 65, supplies: 6,
      env: { time: 'dawn', weather: 'overcast' }, pin: [66, 7], vet: { dmg: 1.1, spread: 1, hp: 1.05, lead: 0.8 },
      brief: 'Word is that it ends at eleven o\'clock. Until then the Citadel on Marrow Ridge is still firing on the road the refugees are using. One more time over the top. Silence it, and hold until the whistle.',
      hint: 'Everything you have learned, once more. Spend your supplies: there is no tomorrow to save them for.',
      build: function (b) {
        var h = base(b, 63, 69, [6, 18]);
        b.ramps(h.F, [3, 12, 20], -1); b.parapet(h.F, -1, 0.8);
        var E = b.line(43, 1, 24, { phase: 1 }), R = b.line(33, 1, 24, { phase: 4 });
        b.comm(5, R.ys[5], E.ys[5]); b.comm(18, R.ys[18], E.ys[18]);
        b.ramps(E, [3, 11, 21], 1); b.ramps(E, [12], -1); b.ramps(R, [9, 14], 1); b.ramps(R, [4, 12, 20], -1); b.parapet(E, 1, 0.8); b.parapet(R, 1, 0.5);
        b.wire(58, 2, 23, [4, 12, 20]); b.wire(49, 1, 24, [4, 12, 21]); b.wire(50, 1, 24, [4, 12, 21]); b.wire(27, 1, 24, [5, 12, 20]);
        b.bunker(6, 7, 14, 10, [[12, 16], [13, 16], [6, 11], [6, 12], [19, 11], [19, 12]], [[8, 16], [9, 16], [16, 16], [17, 16]]);
        b.m.set(10, 11, MR.T.WALL); b.m.set(10, 12, MR.T.WALL); b.m.set(15, 11, MR.T.WALL); b.m.set(15, 12, MR.T.WALL);
        var t = [b.target('gun', 4, 22), b.target('gun', 21, 22)];
        b.bags(2, 24, 6); b.bags(19, 24, 23); b.bags(10, 20, 11); b.bags(14, 20, 15);
        b.waste(51, 61, { craters: 28, water: 7, trees: 6, bags: 5 }); b.waste(37, 41, { craters: 7 }); b.waste(18, 31, { craters: 20, trees: 7, bags: 5 }); b.waste(2, 5, { craters: 6 });
        b.start = [12, h.F.ys[12]]; b.depot(h.F, 8); b.depot(E, 14); b.depot(R, 11);
        b.pal('pal', 10, h.F.ys[10]); b.pal('pal', 14, h.F.ys[14]); b.pal('pal', 16, h.F.ys[16]); b.pal('pal', 5, h.F.ys[5]); b.pal('medic', 7, h.F.ys[7]);
        b.garrison(E, 'rrmrgarmr', 3, 23); b.garrison(R, 'rgrahsr', 3, 22);
        b.foe('r', 4, 20); b.foe('r', 6, 21); b.foe('r', 21, 20); b.foe('g', 19, 21); b.foe('s', 12, 19);
        b.foe('m', 9, 14); b.foe('m', 16, 14); b.foe('a', 12, 10); b.foe('f', 13, 13); b.foe('o', 13, 9); b.foe('r', 8, 10);
        b.pick('ammo', 7, E.ys[7]); b.pick('aid', 20, E.ys[20]); b.pick('bombs', 10, E.ys[10]); b.pick('ammo', 16, R.ys[16]); b.pick('aid', 7, R.ys[7]); b.pick('supply', 13, R.ys[13]); b.pick('rum', 22, R.ys[22]); b.pick('ammo', 8, 9); b.pick('aid', 17, 9); b.pick('bombs', 17, 13);
        b.obj({ type: 'capture', text: 'Capture the outer trench', at: [12, E.ys[12]], r: 4, time: 14, shell: 1, waves: [{ at: 20, k: 'rrar', x: 12, y: 29 }], say: ['Capt. Hale: "Last time, Fenmoors. Over we go."'] });
        b.obj({ type: 'destroy', text: 'Silence the road guns', targets: t, shell: 1, say: ['Sgt. Orrin: "Those two guns are on the refugee road. Stop them."'], waves: [{ at: 25, k: 'rar', x: 3, y: 3 }] });
        b.obj({ type: 'capture', text: 'Storm the Citadel', at: [13, 11], r: 3.5, time: 16, say: ['Capt. Hale: "The Citadel. Side doors, east and west. Bombs first!"'], waves: [{ at: 20, k: 'rr', x: 22, y: 3 }] });
        b.obj({ type: 'defend', text: 'Hold until eleven o\'clock', at: [13, 12], r: 5, time: 80, shell: 1, say: ['Capt. Hale: "Eighty seconds to eleven. Nobody else dies for this hill if we can help it."'],
          waves: [{ at: 2, k: 'rrr', x: 3, y: 2 }, { at: 18, k: 'arra', x: 22, y: 2 }, { at: 35, k: 'rrgr', x: 12, y: 27 }, { at: 52, k: 'aarr', x: 3, y: 2 }, { at: 64, k: 'rrra', x: 22, y: 2 }] });
      }
    }
  ];
  /* Endless mode. Not part of the campaign order. */
  MR.STAND = {
    id: 'stand', endless: 1, line: 24, name: 'Last Stand', date: 'No date recorded', w: W, h: 44, seed: 9907, par: 0, morale: 60, supplies: 5,
    env: { time: 'dusk', weather: 'overcast' },
    brief: 'One trench, one section, and no orders to fall back. They come in waves, and each is worse than the last. See how long the Fenmoors can hold.',
    hint: 'Break a wave early for a breather and a supply. Every fifth wave brings an officer, every eighth a landship.',
    build: function (b) {
      var h = base(b, 24, 35, [5, 18]);
      b.ramps(h.F, [3, 12, 21], -1); b.ramps(h.F, [9], 1); b.ramps(h.S, [4, 12, 20], -1); b.parapet(h.F, -1, 0.95); b.parapet(h.S, -1, 0.8);
      b.wire(18, 1, 24, [6, 12, 19]); b.wire(19, 1, 24, [6, 12, 19]);
      b.waste(3, 16, { craters: 26, trees: 8, water: 3, bags: 5 }); b.waste(27, 33, { craters: 7 });
      b.start = [12, h.F.ys[12]]; b.depot(h.F, 8); b.depot(h.F, 17);
      b.pal('pal', 7, h.F.ys[7]); b.pal('pal', 10, h.F.ys[10]); b.pal('pal', 16, h.F.ys[16]); b.pal('medic', 13, h.F.ys[13]);
      b.pick('ammo', 14, h.F.ys[14]); b.pick('bombs', 11, h.F.ys[11]); b.pick('aid', 5, h.F.ys[5]);
      b.obj({ type: 'stand', text: 'Hold the line', at: [12, h.F.ys[12]], r: 6.5, say: ['Sgt. Orrin: "Nobody is coming to relieve us. So we had better be good."'] });
    }
  };
  MR.HONOURS = [
    { id: 'blood', name: 'First over', note: 'Win a mission', test: function (g, s, w) { return w; } },
    { id: 'gold', name: 'By the book', note: 'Earn all three medals in one battle', test: function (g, s, w) { return w && !g.def.endless && g.medals().every(Boolean); } },
    { id: 'all', name: 'Everyone home', note: 'Win with no section losses', test: function (g, s, w) { return w && !g.stats.lost; } },
    { id: 'steel', name: 'Close quarters', note: 'Five bayonet kills in one battle', test: function (g) { return g.stats.blade >= 5; } },
    { id: 'eye', name: 'Steady hand', note: 'Win with 60% accuracy, 20 shots or more', test: function (g, s, w) { return w && g.stats.shots >= 20 && g.stats.hits / g.stats.shots >= 0.6; } },
    { id: 'iron', name: 'Iron breaker', note: 'Stop a landship', test: function (g) { return g.stats.tanks > 0; } },
    { id: 'vet', name: 'Old soldier', note: 'Win a mission on Veteran', test: function (g, s, w) { return w && g.diff === 2; } },
    { id: 'ten', name: 'Rock of Fenmoor', note: 'Break ten waves in Last Stand', test: function (g) { return !!g.def.endless && g.waveN > 10; } },
    { id: 'hundred', name: 'Long service', note: 'Beat 250 enemies in all', test: function (g, s) { return s.d.life.kills >= 250; } },
    { id: 'peace', name: 'Eleven o\'clock', note: 'Finish the campaign', test: function (g, s) { return s.wins() >= MR.MISSIONS.length; } }
  ];
  MR.EPILOGUE = [
    'At eleven a whistle blew, somewhere down the line, and nobody fired again.',
    'For a while the Fenmoors stayed where they were, out of habit. Then Orrin climbed out of the trench by the ladder, slowly, and stood up straight on open ground.',
    'Across the wire a man in grey was doing the same.',
    'Marrow Ridge was never fought over again. In spring the farmers came back, and ploughed around the craters.'
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
