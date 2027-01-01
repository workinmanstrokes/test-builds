// Rules checks for the fishing RPG (node tests/rpg.mjs). Exits non-zero on the first failure.
import * as R from '../src/rpg.js';
let n = 0; const ok = (c, m) => { n++; if (!c) { console.error('FAIL', m); process.exit(1); } };
let seed = 3; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const s = R.newSave();
ok(R.boatStats(s).hp === 60 && R.boatStats(s).cap === 10, 'starting boat');
// every region has fish, a legend, a port and pirates that exist
for (const r of R.REGION_ORDER) {
  ok(R.fishIn(r).length >= 4 && R.FISH[R.legendOf(r)].legend, `fish in ${r}`);
  ok(R.REGIONS[r].pirates.every((p) => R.FOES[p]), `foes in ${r}`);
}
for (const ch of R.STORY) { if (ch.boss) ok(R.FOES[ch.boss].boss, `boss ${ch.boss}`); if (ch.reward.chart) ok(R.REGIONS[ch.reward.chart], 'chart'); }
// catching leans rare with better tackle
const count = (rare) => { let k = 0; for (let i = 0; i < 4000; i++) if (R.rollFish('shallows', rare, rng) === 'seabass') k++; return k; };
ok(count(0.65) > count(0) * 1.25, 'tackle makes rare fish likelier');
ok(R.FISH.sardine.kg[0] <= R.rollWeight('sardine', rng) && R.rollWeight('sardine', rng) <= R.FISH.sardine.kg[1], 'weights in range');
// market: selling pays, demand drops, the wanted fish pays more, prices recover
s.hold = [{ id: 'grouper', kg: 8 }, { id: 'grouper', kg: 8 }];
const p1 = R.sellPrice(s, 'shallows', s.hold[0]);
const got = R.sell(s, 'shallows', 0);
ok(got === p1 && s.gold === 25 + p1 && s.hold.length === 1, 'sell pays');
ok(R.sellPrice(s, 'shallows', s.hold[0]) < p1, 'demand drops');
s.wanted.shallows = 'grouper'; ok(R.sellPrice(s, 'shallows', s.hold[0]) > p1, 'wanted pays more');
R.refreshMarket(s, 'shallows', () => 0); ok(R.demandOf(s, 'shallows', 'grouper') === 1, 'prices recover');
ok(R.sellPrice(s, 'reach', { id: 'mackerel', kg: 1 }) > R.sellPrice(s, 'shallows', { id: 'mackerel', kg: 1 }) || s.wanted.shallows === 'mackerel', 'far fish fetch more');
// refits: cost, port limits, hull upgrade heals the new planks
s.gold = 10000;
ok(R.canUpgrade(s, 'hull', 'shallows') === 'ok' && R.buyUpgrade(s, 'hull', 'shallows'), 'buy hull 1');
ok(R.boatStats(s).hp === 90 && s.hp === 90, 'new hull is sound');
ok(R.canUpgrade(s, 'hull', 'shallows') === 'port', 'better gear sold further out');
ok(R.buyUpgrade(s, 'hull', 'reach') && R.buyUpgrade(s, 'hull', 'northgale') && R.canUpgrade(s, 'hull', 'deep') === 'max', 'max hull');
s.hp = 100; const before = s.gold; R.repair(s); ok(s.hp === 180 && before - s.gold === Math.ceil(80 * R.REPAIR_PER_HP), 'repair');
s.gold = 5; s.hp = 100; R.repair(s); ok(s.gold >= 0 && s.hp === 104, 'repair only what you can afford');
// levels
const lv = R.newSave(); const ups = R.addXp(lv, R.xpFor(1) + R.xpFor(2) + 5);
ok(ups === 2 && lv.level === 3 && lv.sp === 2 && lv.xp === 5, 'level ups');
// contracts
const c = R.newSave(); R.fillContracts(c, rng); ok(c.contracts.length === 3, '3 contracts');
const d = { id: 1, kind: 'deliver', fish: 'herring', n: 2, gold: 30, xp: 10 }; c.contracts = [d];
c.hold = [{ id: 'herring', kg: 0.5 }, { id: 'herring', kg: 0.2 }, { id: 'herring', kg: 0.3 }, { id: 'sardine', kg: 0.1 }];
ok(R.contractReady(c, d) && R.turnIn(c, d) !== false, 'hand in');
ok(c.hold.length === 2 && c.hold.some((h) => h.kg === 0.5) && c.gold === 55, 'keeps the biggest fish, pays');
const k = { id: 2, kind: 'sink', region: 'reach', n: 2, got: 0, gold: 100, xp: 10 }; c.contracts = [k];
R.recordSink(c, 'shallows', 'sloop'); ok(k.got === 0, 'wrong sea does not count');
R.recordSink(c, 'reach', 'sloop'); R.recordSink(c, 'reach', 'brig'); ok(R.contractReady(c, k), 'sink contract');
// the story, start to finish
const st = R.newSave(); st.gold = 199; ok(!R.chapterReady(st), 'debt not yet');
st.gold = 250; const r1 = R.completeChapter(st); ok(r1 && st.gold === 50 && st.charts.includes('reach') && st.chapter === 1, 'chapter 1');
R.recordSink(st, 'shallows', 'sloop'); ok(st.prog === 0, 'chapter 2 counts the reach only');
for (let i = 0; i < 3; i++) R.recordSink(st, 'reach', 'sloop');
ok(R.chapterReady(st) && R.completeChapter(st) && st.charts.includes('northgale') && st.gold === 300, 'chapter 2');
ok(R.bossFor(st, 'northgale') === 'harrow' && !R.bossFor(st, 'reach'), 'Harrow hunts the Banks');
R.recordSink(st, 'northgale', 'harrow'); ok(R.bossFor(st, 'northgale') === null && R.objectiveLine(st).includes('Return'), 'Harrow sunk');
R.completeChapter(st); ok(st.charts.includes('deep') && R.bossFor(st, 'deep') === 'rook', 'chapter 3');
R.recordSink(st, 'deep', 'rook'); R.completeChapter(st); ok(st.won && st.chapter === 4 && !R.STORY[st.chapter], 'the isles are free');
// shipwreck and save migration
const w = R.newSave(); w.gold = 100; w.hold = [{ id: 'cod', kg: 4 }]; const loss = R.shipwreck(w);
ok(loss.lost === 1 && w.gold === 90 && w.hold.length === 0 && w.hp === 30, 'shipwreck');
const old = JSON.parse(JSON.stringify(R.newSave())); delete old.stats.legends; delete old.up.guns;
ok(R.migrate(old).stats.legends === 0 && old.up.guns === 0, 'migrate fills gaps');
ok(R.migrate({ v: 0 }) === null, 'unknown save refused');
console.log(`rpg: ${n} checks passed`);
