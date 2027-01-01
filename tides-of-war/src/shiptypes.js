// Age-of-sail ship archetypes. Pure data — shared by the game shell and tests.
// speed / scale are multipliers on the base hull; reload in seconds; volley = cannonballs/broadside.
export const SHIP_TYPES = {
  sloop: { hp: 35, speed: 1.35, scale: 0.80, reload: 1.8, volley: 3, range: 70, hull: 0x7a5a2a, sail: 0xf2e2c2 },
  frigate: { hp: 60, speed: 1.00, scale: 1.00, reload: 2.6, volley: 5, range: 60, hull: 0x3a1f2a, sail: 0xe6c9c0 },
  galleon: { hp: 110, speed: 0.72, scale: 1.30, reload: 3.4, volley: 7, range: 55, hull: 0x24303a, sail: 0xc9cfe6 },
};

export function shipStats(name) {
  return SHIP_TYPES[name] || SHIP_TYPES.frigate;
}
