// Values are safe starting ranges for the Tina2S phone app's built-in slicer.
// Cura profiles/settings do NOT carry over; enter these in the Tina2S app directly.
const s = (body) => `<svg viewBox="0 0 120 80" xmlns="http://www.w3.org/2000/svg" role="img"><rect width="120" height="80" rx="8" fill="#eaf1f8"/><g stroke="#d6e2ee" stroke-width=".5">${[20,40,60,80,100].map(x=>`<path d="M${x} 0V66"/>`).join('')}${[16,32,48].map(y=>`<path d="M0 ${y}H120"/>`).join('')}</g><rect x="8" y="66" width="104" height="7" rx="2" fill="#5b6b7c"/><rect x="8" y="66" width="104" height="2" rx="1" fill="#8fa1b3"/>${body.replaceAll('#4a90d9','#2f80d1').replaceAll('#d94a4a','#e5484d')}</svg>`;
export const SYMPTOMS = [
 { id:'stringing', name:'Stringing', desc:'Thin hairs or webs between parts.',
   svg:s('<rect x="20" y="30" width="18" height="36" fill="#4a90d9"/><rect x="82" y="30" width="18" height="36" fill="#4a90d9"/><path d="M38 36 Q60 46 82 38 M38 46 Q60 56 82 48 M38 56 Q60 62 82 58" stroke="#d94a4a" fill="none"/>'),
   causes:[
    {cause:'Nozzle too hot', fix:'Lower nozzle temp in 5 °C steps.', setting:'Nozzle temp', range:'190–205 °C (PLA)'},
    {cause:'Retraction too short/slow', fix:'Increase retraction length a little.', setting:'Retraction', range:'1.0–3.0 mm at 25–40 mm/s (direct drive)'},
    {cause:'Wet filament', fix:'Dry filament (e.g. 45–50 °C for 4–6 h) and store sealed.', setting:null, range:null},
    {cause:'Slow travel moves', fix:'Raise travel speed if the app allows.', setting:'Speed', range:'Travel 60–100 mm/s'}]},
 { id:'elephant-foot', name:'Elephant foot', desc:'Bottom layers bulge out wider than the rest.',
   svg:s('<path d="M40 20 H80 V58 L88 66 H32 L40 58 Z" fill="#4a90d9"/><path d="M32 66 L40 58 M88 66 L80 58" stroke="#d94a4a" stroke-width="2"/>'),
   causes:[
    {cause:'Nozzle too close on first layer', fix:'Raise the first-layer offset slightly.', setting:'First-layer offset', range:'+0.02 to +0.08 mm from current'},
    {cause:'Bed too hot (if heated bed upgrade)', fix:'Lower bed temp 5 °C.', setting:'Bed temp', range:'45–55 °C (PLA)'},
    {cause:'First layer too slow/thick', fix:'Use a normal first-layer speed.', setting:'Speed', range:'First layer 15–25 mm/s'}]},
 { id:'fused-first-layer', name:'Fused / squished first layer', desc:'First layer is see-through thin, rough, or ridged; nozzle scrapes.',
   svg:s('<rect x="20" y="60" width="80" height="6" fill="#4a90d9"/><path d="M22 60 l6 -4 l6 4 l6 -4 l6 4 l6 -4 l6 4 l6 -4 l6 4 l6 -4 l6 4 l6 -4 l6 4" stroke="#d94a4a" fill="none"/><path d="M56 30 h8 l-4 26 z" fill="#555"/>'),
   causes:[
    {cause:'Nozzle too close to bed', fix:'Re-level using paper, then raise offset.', setting:'First-layer offset', range:'+0.05 to +0.10 mm'},
    {cause:'Bed not level', fix:'Run the Tina2S auto/assisted leveling again with a clean nozzle.', setting:null, range:null},
    {cause:'Over-extrusion on first layer', fix:'Lower first-layer flow if available.', setting:'Flow', range:'95–100 %'}]},
 { id:'warping', name:'Warping', desc:'Corners lift and curl off the bed.',
   svg:s('<path d="M24 50 Q30 62 40 62 H80 Q90 62 96 50 V30 H24 Z" fill="#4a90d9"/><path d="M20 54 l6 4 M100 54 l-6 4" stroke="#d94a4a" stroke-width="2"/>'),
   causes:[
    {cause:'Poor first-layer grip', fix:'Clean bed with isopropyl alcohol; lower offset slightly.', setting:'First-layer offset', range:'-0.02 to -0.05 mm'},
    {cause:'Drafts / cold room', fix:'Shield the printer from fans and windows.', setting:null, range:null},
    {cause:'No brim', fix:'Add a brim if the app allows.', setting:'Brim', range:'3–8 mm'},
    {cause:'Fan too strong early', fix:'Keep part fan off for the first 2–3 layers.', setting:'Fan', range:'0 % for layers 1–3'}]},
 { id:'under-extrusion', name:'Under-extrusion', desc:'Gaps, thin walls, missing lines.',
   svg:s('<g fill="#4a90d9"><rect x="20" y="58" width="80" height="6"/><rect x="20" y="50" width="30" height="6"/><rect x="60" y="50" width="40" height="6"/><rect x="20" y="42" width="15" height="6"/><rect x="45" y="42" width="20" height="6"/><rect x="80" y="42" width="20" height="6"/></g>'),
   causes:[
    {cause:'Partial nozzle clog', fix:'Cold pull or clean nozzle; check filament path.', setting:null, range:null},
    {cause:'Printing too fast', fix:'Lower print speed.', setting:'Speed', range:'30–45 mm/s'},
    {cause:'Nozzle too cold', fix:'Raise nozzle temp 5 °C.', setting:'Nozzle temp', range:'195–210 °C (PLA)'},
    {cause:'Tangled/binding spool', fix:'Check spool turns freely.', setting:null, range:null}]},
 { id:'layer-shift', name:'Layer shift', desc:'Layers suddenly offset sideways.',
   svg:s('<rect x="30" y="46" width="40" height="20" fill="#4a90d9"/><rect x="46" y="22" width="40" height="24" fill="#4a90d9"/><path d="M70 46 h-24" stroke="#d94a4a" stroke-width="2"/>'),
   causes:[
    {cause:'Speed/acceleration too high', fix:'Lower print and travel speed.', setting:'Speed', range:'Print 30–40, travel 60–80 mm/s'},
    {cause:'Nozzle hitting curled parts', fix:'Fix warping first; enable z-hop if available.', setting:'Z-hop', range:'0.2–0.4 mm'},
    {cause:'Loose belt or obstruction', fix:'Check belts and that nothing blocks the bed/head.', setting:null, range:null}]},
 { id:'bed-adhesion', name:'Poor bed adhesion', desc:'Print detaches or first layer won\'t stick.',
   svg:s('<rect x="34" y="34" width="52" height="24" fill="#4a90d9" transform="rotate(-8 60 46)"/><path d="M30 62 h60" stroke="#d94a4a" stroke-dasharray="4 3"/>'),
   causes:[
    {cause:'Nozzle too far from bed', fix:'Lower first-layer offset.', setting:'First-layer offset', range:'-0.03 to -0.08 mm'},
    {cause:'Dirty bed', fix:'Wash/wipe bed with isopropyl alcohol; avoid touching it.', setting:null, range:null},
    {cause:'First layer too fast', fix:'Slow first layer.', setting:'Speed', range:'15–20 mm/s'},
    {cause:'Nozzle too cold on first layer', fix:'Raise first-layer temp 5 °C.', setting:'Nozzle temp', range:'200–210 °C (PLA)'}]}
];
export const getSymptom = (id) => SYMPTOMS.find(x => x.id === id);

// --- Tester-update spec layer (VEX review): visual matching, verification, honest test status ---
// tested:false means NOT yet run beside a real Tina2S in airplane mode. Do not flip a flag
// until a dated entry exists in docs/TESTING.md for that fault.
export const VERSION = '0.2.0';
const EXTRA = {
 'stringing':{look:'Look for fine hairs, cobwebs or whiskers stretched between two towers or across a gap — the solid walls themselves look fine.',
  good:'A two-tower test print comes out with clean gaps: no hairs between the towers, walls smooth.',
  next:'If hairs remain after temp and retraction changes, dry the filament and re-test; wet PLA strings at any setting.'},
 'elephant-foot':{look:'Look at the very bottom edge: the first millimetre flares outward like a skirt, while the walls above are straight.',
  good:'Bottom edge is flush with the walls above it and the part sits flat with square corners.',
  next:'If the flare remains, raise the offset a little more and check the bed is not overheating the first layers.'},
 'fused-first-layer':{look:'Look for a first layer you can almost see through, with rough ridges and scrape marks where the nozzle dragged.',
  good:'First layer is an even, opaque sheet of side-by-side lines with no ridges, gaps or scraping sounds.',
  next:'If it is still thin or ridged, re-level with a clean nozzle, then re-check the offset before changing flow.'},
 'warping':{look:'Look at the corners: one or more lift and curl up off the bed while the middle stays stuck down.',
  good:'All corners stay flat on the bed for the whole print and the base is flat when removed.',
  next:'If corners still lift, add a brim, block drafts, and only then lower the first-layer offset slightly.'},
 'under-extrusion':{look:'Look for gaps between lines, see-through thin walls, or whole missing stripes in otherwise solid areas.',
  good:'Walls and top surfaces are solid with no gaps, and lines touch each other everywhere.',
  next:'If gaps remain at slower speed and higher temp, treat it as a partial clog: cold pull, then inspect the filament path.'},
 'layer-shift':{look:'Look for a sudden sideways step part-way up: everything above one layer is offset from everything below it.',
  good:'Walls run straight from base to top with no step, at the slower speed.',
  next:'If it shifts again at the same height, check for a curled edge the nozzle hits, a loose belt, or something blocking travel.'},
 'bed-adhesion':{look:'Look for the print loose, dragged around, or a first layer that beads up and will not stick in lines.',
  good:'First layer lines stick as flat ribbons, and the finished part needs a firm push to release.',
  next:'If it still will not stick after cleaning and offset changes, slow the first layer and raise first-layer temp 5 °C.'}
};
for (const s of SYMPTOMS) Object.assign(s, EXTRA[s.id], {tested:false});
export const REFERENCE = [
 {k:'Filament assumed', v:'PLA (all temperature ranges in this app are PLA ranges)'},
 {k:'Slicer assumed', v:'The Tina2S phone app built-in slicer — Cura profiles/settings do not carry over'},
 {k:'Nozzle temp (PLA)', v:'190–210 °C depending on fault; change in 5 °C steps'},
 {k:'Bed temp (PLA, heated-bed upgrade only)', v:'45–55 °C'},
 {k:'Retraction (direct drive)', v:'1.0–3.0 mm at 25–40 mm/s'},
 {k:'Print speed', v:'30–45 mm/s; first layer 15–25 mm/s; travel 60–100 mm/s'},
 {k:'First-layer offset changes', v:'Move in 0.02–0.05 mm steps; re-level with paper / assisted levelling with a clean nozzle first'},
 {k:'Routine checks', v:'Clean bed with isopropyl alcohol, keep filament dry and sealed, check spool turns freely, check belts and travel path are unobstructed'}
];
export const CHECKLIST = [
 'Bed clean (isopropyl alcohol) and untouched since cleaning',
 'Bed levelled / assisted levelling run with a clean nozzle',
 'Filament dry, spool turns freely, no tangles',
 'Correct PLA profile in the Tina2S app (not a Cura profile)',
 'Nozzle and first-layer temps set for this filament',
 'Brim added if the part has sharp corners or a small footprint',
 'Printer shielded from drafts, fans and open windows',
 'Nothing blocking bed or head travel'
];
export const searchSymptoms = (q) => {
 const t = String(q||'').trim().toLowerCase();
 if (!t) return SYMPTOMS;
 return SYMPTOMS.filter(s => [s.name, s.desc, s.look, ...s.causes.flatMap(c=>[c.cause,c.fix,c.setting||''])]
   .join(' ').toLowerCase().includes(t));
};
