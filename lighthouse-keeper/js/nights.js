// Each night gets foggier and busier. Storms narrow the beam.
const M = (trawler, skiff, ferry, sail) => ({ trawler, skiff, ferry, sail });
export const NIGHTS = [
  { name: 'First Light', sub: 'A calm evening to learn the lamp', boats: 6, interval: 3.8, speed: 32, fog: 0.05, storm: 0, wind: 0, beam: 15, drain: 0.8, need: 3, rocks: 1, mix: M(1, 0, 0, 0), tutorial: true },
  { name: 'Evening Tide', sub: 'More boats are coming home', boats: 9, interval: 3.0, speed: 36, fog: 0.16, storm: 0, wind: 0, beam: 14, drain: 1.0, need: 5, rocks: 2, mix: M(0.6, 0.4, 0, 0) },
  { name: 'Sea Mist', sub: 'The first fog rolls in', boats: 10, interval: 2.7, speed: 37, fog: 0.34, storm: 0, wind: 2, beam: 13.5, drain: 1.3, need: 6, rocks: 2, mix: M(0.5, 0.3, 0.2, 0), intro: 'ferry' },
  { name: 'Squall', sub: 'A storm narrows the beam', boats: 11, interval: 2.5, speed: 38, fog: 0.24, storm: 0.55, wind: 10, beam: 10.5, drain: 1.35, need: 6, rocks: 3, mix: M(0.45, 0.3, 0, 0.25), intro: 'storm' },
  { name: 'Fishing Fleet', sub: 'The whole fleet at once', boats: 16, interval: 1.7, speed: 39, fog: 0.28, storm: 0, wind: 4, beam: 12.5, drain: 1.75, need: 10, rocks: 3, mix: M(0.3, 0.6, 0, 0.1), groups: true },
  { name: 'Thick Fog', sub: 'Find them by lamplight', boats: 14, interval: 2.0, speed: 38, fog: 0.58, storm: 0, wind: 3, beam: 12.5, drain: 1.85, need: 8, rocks: 3, mix: M(0.4, 0.25, 0.15, 0.2) },
  { name: 'Gale', sub: 'The wind pushes boats sideways', boats: 15, interval: 1.8, speed: 41, fog: 0.32, storm: 0.8, wind: 18, beam: 9.5, drain: 2.2, need: 9, rocks: 4, mix: M(0.4, 0.2, 0.15, 0.25) },
  { name: 'Dense Bank', sub: 'A wall of fog from the north', boats: 18, interval: 1.55, speed: 40, fog: 0.7, storm: 0, wind: 5, beam: 12, drain: 2.4, need: 11, rocks: 4, mix: M(0.4, 0.3, 0.15, 0.15) },
  { name: 'The Long Night', sub: 'Two dozen boats before dawn', boats: 24, interval: 1.3, speed: 41, fog: 0.48, storm: 0.3, wind: 8, beam: 11, drain: 2.9, need: 15, rocks: 4, mix: M(0.35, 0.35, 0.15, 0.15), groups: true },
  { name: 'Tempest', sub: 'Lightning, rain and a thin beam', boats: 20, interval: 1.35, speed: 43, fog: 0.45, storm: 1, wind: 24, beam: 8.5, drain: 2.95, need: 12, rocks: 5, mix: M(0.4, 0.25, 0.15, 0.2) },
  { name: 'Pea Soup', sub: 'You can barely see the bow', boats: 20, interval: 1.4, speed: 41, fog: 0.86, storm: 0, wind: 4, beam: 11.5, drain: 3.0, need: 12, rocks: 4, mix: M(0.4, 0.3, 0.15, 0.15) },
  { name: 'The Great Storm', sub: 'Bring every last one home', boats: 28, interval: 1.15, speed: 44, fog: 0.7, storm: 1, wind: 28, beam: 8.5, drain: 3.5, need: 17, rocks: 5, mix: M(0.35, 0.3, 0.15, 0.2), groups: true },
];
export function endlessCfg() {
  return { name: 'Endless Watch', sub: 'Keep the lamp lit as long as you can', endless: true, boats: Infinity, interval: 2.6, speed: 36, fog: 0.2, storm: 0, wind: 3, beam: 13, drain: 1.6, need: 0, rocks: 4, mix: M(0.4, 0.3, 0.15, 0.15), groups: true };
}
export function demoCfg() {
  return { name: 'Demo', demo: true, boats: Infinity, interval: 2.4, speed: 30, fog: 0.3, storm: 0, wind: 3, beam: 13, drain: 0, need: 0, rocks: 3, mix: M(0.4, 0.3, 0.15, 0.15) };
}
