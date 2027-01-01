/* Aether Surge: phone-first RTS prototype. Original setting, units, and rules. */
(function (root) {
  'use strict';
  const W = 1600, H = 1100;
  const UNITS = {
    worker: { name: 'Digger', hp: 42, speed: 82, range: 24, damage: 4, rate: 1.0, cost: 0, radius: 10, color: '#78e1bc' },
    scout: { name: 'Skimmer', hp: 68, speed: 94, range: 105, damage: 10, rate: 0.72, cost: 55, radius: 12, color: '#73c9ff' },
    guard: { name: 'Bulwark', hp: 145, speed: 52, range: 112, damage: 18, rate: 1.0, cost: 90, radius: 15, color: '#ffbc63' }
  };
  const BUILDINGS = {
    base: { name: 'Command Core', hp: 650, radius: 34, color: '#ffd76b' },
    relay: { name: 'Aether Relay', hp: 180, radius: 20, color: '#8de5ff', cost: 80 },
    turret: { name: 'Pulse Turret', hp: 260, radius: 20, color: '#ff8585', cost: 105 }
  };
  const DIFFICULTIES = ['Cadet', 'Veteran', 'Elite'];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  const make = (kind, x, y, team, id) => {
    const d = UNITS[kind] || BUILDINGS[kind];
    return { id, kind, x, y, team, hp: d.hp, maxHp: d.hp, cooldown: 0, order: null, radius: d.radius, dead: false };
  };
  function create(seed = 1) {
    const s = { time: 0, resources: 230, harvested: 0, kills: 0, nextId: 1, units: [], buildings: [], crystals: [], selected: [], camera: { x: W / 2, y: H / 2 }, state: 'playing', message: 'Deploy workers to the crystal field.', difficulty: 1, wave: 0 };
    let r = seed >>> 0 || 1;
    const rand = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 14; i++) s.crystals.push({ x: 570 + rand() * 360, y: 420 + rand() * 280, amount: 80, max: 80 });
    s.buildings.push(Object.assign(make('base', 260, 550, 'player', s.nextId++), { name: 'Command Core' }));
    for (let i = 0; i < 3; i++) s.units.push(make('worker', 330 + i * 28, 530 + (i % 2) * 30, 'player', s.nextId++));
    s.buildings.push(Object.assign(make('base', 1330, 550, 'enemy', s.nextId++), { name: 'Raider Core' }));
    s.units.push(make('guard', 1260, 520, 'enemy', s.nextId++), make('scout', 1260, 590, 'enemy', s.nextId++));
    s.units.filter(e=>e.team==='enemy').forEach(e=>{e.order={type:'defend',target:s.buildings.find(b=>b.team==='enemy').id};});
    return s;
  }
  function entity(s, id) { return [...s.units, ...s.buildings].find(e => e.id === id && !e.dead); }
  function move(e, x, y, dt, speed) {
    const dx = x - e.x, dy = y - e.y, d = Math.hypot(dx, dy);
    if (d <= Math.max(3, speed * dt)) { e.x = x; e.y = y; return true; }
    e.x += dx / d * speed * dt; e.y += dy / d * speed * dt; return false;
  }
  function occupied(s,x,y,r=30){return s.buildings.some(b=>!b.dead&&Math.hypot(b.x-x,b.y-y)<b.radius+r)||s.units.some(u=>!u.dead&&Math.hypot(u.x-x,u.y-y)<u.radius+r);}
  function command(s, ids, target) {
    if (s.state !== 'playing') return false;
    const picked = ids.map(id => entity(s, id)).filter(e => e && e.team === 'player');
    if (!picked.length) return false;
    const targetEntity = target && target.id ? entity(s, target.id) : null;
    if (!target || (!targetEntity && (!Number.isFinite(target.x) || !Number.isFinite(target.y)))) return false;
    for (let i = 0; i < picked.length; i++) {
      const e = picked[i];
      if (targetEntity && targetEntity.team !== e.team) e.order = { type: 'attack', target: targetEntity.id };
      else if (e.kind === 'worker' && target && Number.isInteger(target.crystal)) e.order = { type: 'gather', target: target.crystal, phase: 'out' };
      else { const tx=clamp(Number(target.x)||e.x,28,W-28),ty=clamp(Number(target.y)||e.y,28,H-28);let x=clamp(tx+(i%3-1)*42,28,W-28),y=clamp(ty+(Math.floor(i/3)-1)*42,28,H-28);if(occupied(s,x,y,e.radius+12)){x=clamp(tx+(i+1)*48,28,W-28);y=clamp(ty-(i+1)*28,28,H-28);}e.order={type:'move',x,y};}
    }
    s.selected = picked.map(e => e.id); return true;
  }
  function train(s, kind) {
    const d = UNITS[kind]; if (!d || kind === 'worker' || s.state !== 'playing' || s.resources < d.cost) return false;
    const base = s.buildings.find(e => e.team === 'player' && e.kind === 'base' && !e.dead); if (!base) return false;
    s.resources -= d.cost;
    const lane=kind==='guard'?46:-40;
    const startY=clamp(base.y+lane+(s.trainOffset||0),35,H-35);s.trainOffset=((s.trainOffset||0)+42)%126;
    s.units.push(Object.assign(make(kind, base.x + 52, startY, 'player', s.nextId++), { order: { type: 'defend', target: base.id } }));
    return true;
  }
  function build(s, kind, x, y) {
    const d = BUILDINGS[kind];
    if (!d || kind === 'base' || s.state !== 'playing' || s.resources < d.cost || !Number.isFinite(x) || !Number.isFinite(y) || x < 30 || y < 30 || x > W - 30 || y > H - 30) return false;
    if (s.buildings.some(b => !b.dead && Math.hypot(b.x - x, b.y - y) < 62)) return false;
    if (s.units.some(u => !u.dead && Math.hypot(u.x - x, u.y - y) < 34)) return false;
    s.resources -= d.cost; s.buildings.push(Object.assign(make(kind, x, y, 'player', s.nextId++),{construct:0})); return true;
  }
  function tick(s, dt) {
    if (s.state !== 'playing') return s;
    dt = clamp(dt, 0, 0.05); s.time += dt;
    const all = [...s.units, ...s.buildings].filter(e => !e.dead);
    for (const e of all) e.cooldown = Math.max(0, e.cooldown - dt);
    for(const b of s.buildings)if(b.construct!==undefined&&!b.dead)b.construct=Math.min(1,b.construct+dt/3);
    const nextWave=s.wave===0?22:52;
    if(s.wave<2&&s.time>=nextWave){s.wave++;const base=s.buildings.find(e=>e.team==='enemy'&&e.kind==='base'&&!e.dead);if(base){const hp=s.difficulty===2?1.25:1;const guard=make('guard',base.x-54,base.y-28,'enemy',s.nextId++),scout=make('scout',base.x-55,base.y+34,'enemy',s.nextId++);guard.hp*=hp;guard.maxHp=guard.hp;scout.hp*=hp;scout.maxHp=scout.hp;s.units.push(guard,scout);if(s.wave===2&&s.difficulty>0)s.units.push(make('guard',base.x-90,base.y+4,'enemy',s.nextId++));}s.message=s.wave===1?'Enemy patrol detected. Defend the Command Core.':'Second enemy wave advancing.';}
    for (const e of [...s.units]) {
      if (e.dead) continue;
      let target = e.order?.target ? entity(s, e.order.target) : null;
      if (e.team === 'enemy' && !target && (!e.order || e.order.type === 'defend')) {
        const home=s.buildings.find(b=>b.team==='enemy'&&b.kind==='base'&&!b.dead);
        const player=s.units.filter(u=>u.team==='player'&&!u.dead).sort((a,b)=>dist2(e,a)-dist2(e,b))[0];
        if(player&&(!home||dist2(e,home)<220**2))e.order={type:'attack',target:player.id};
        else if(home)e.order={type:'defend',target:home.id};
      }
      if(e.order?.type==='attack'&&(!target||target.team===e.team)){e.order=null;target=null;}
      if(e.kind==='worker'&&e.order?.type==='gather'){
        const c=s.crystals[e.order.target];if(!c||c.amount<=0){e.order=null;continue;}
        const dest=e.order.phase==='out'?c:s.buildings.find(b=>b.team===e.team&&b.kind==='base'&&!b.dead);if(!dest)continue;
        if(move(e,dest.x,dest.y,dt,UNITS.worker.speed)){if(e.order.phase==='out'){e.cargo=Math.min(10,c.amount);c.amount-=e.cargo;e.order.phase='home';}else{s.resources+=e.cargo||0;s.harvested+=e.cargo||0;e.cargo=0;e.order.phase='out';}}continue;
      }
      if(e.order?.type==='attack'&&target){
        if(e.kind==='worker')e.order={type:'move',x:clamp(target.x+(e.x<target.x?-38:38),28,W-28),y:clamp(target.y+(e.y<target.y?-38:38),28,H-28)};
        else{const dfn=UNITS[e.kind];if(dist2(e,target)>(dfn.range*.88)**2){const d=Math.hypot(target.x-e.x,target.y-e.y)||1;let x=target.x-(target.x-e.x)/d*dfn.range*.76,y=target.y-(target.y-e.y)/d*dfn.range*.76;if(occupied(s,x,y,e.radius+8)){x=target.x+(target.y-e.y)/d*dfn.range*.8;y=target.y-(target.x-e.x)/d*dfn.range*.8;}move(e,x,y,dt,dfn.speed);}else if(e.cooldown<=0){target.hp-=dfn.damage;e.cooldown=dfn.rate;if(target.hp<=0)target.dead=true;}}
      }else if(e.order?.type==='move'){
        if(occupied(s,e.order.x,e.order.y,e.radius+8)){const t=e.order,dx=t.x-e.x,dy=t.y-e.y,d=Math.hypot(dx,dy)||1;e.order.x=clamp(t.x+dy/d*38,28,W-28);e.order.y=clamp(t.y-dx/d*38,28,H-28);}
        if(move(e,e.order.x,e.order.y,dt,UNITS[e.kind].speed))e.order=null;
      }else if(e.order?.type==='defend'&&target){
        const threat=s.units.filter(u=>u.team!==e.team&&!u.dead&&dist2(u,target)<280**2).sort((a,b)=>dist2(e,a)-dist2(e,b))[0];if(threat)e.order={type:'attack',target:threat.id};
      }
    }
    for(const t of s.buildings.filter(b=>b.kind==='turret'&&!b.dead&&(b.construct||1)>=1)){
      const target=s.units.filter(u=>u.team!==t.team&&!u.dead&&dist2(t,u)<180**2).sort((a,b)=>dist2(t,a)-dist2(t,b))[0];
      if(target&&t.cooldown<=0){target.hp-=14;t.cooldown=.8;if(target.hp<=0)target.dead=true;}
    }
    for(const u of s.units)if(u.dead&&u.team==='enemy'&&!u.counted){u.counted=true;s.kills++;}
    s.units=s.units.filter(e=>!e.dead||e.team==='player');s.buildings=s.buildings.filter(e=>!e.dead||e.team==='player');
    const own=s.buildings.find(b=>b.team==='player'&&b.kind==='base'&&!b.dead),foe=s.buildings.find(b=>b.team==='enemy'&&b.kind==='base'&&!b.dead);
    if(!own){s.state='lost';s.message='Command Core lost. The field is overrun.';}else if(!foe){s.state='won';s.message='Raider Core destroyed. Sector secured.';}
    return s;
  }
  function select(s, x, y, radius = 38) {
    const candidates = s.units.filter(e => e.team === 'player' && !e.dead).concat(s.buildings.filter(e => e.team === 'player' && !e.dead));
    const hit = candidates.filter(e => Math.hypot(e.x - x, e.y - y) <= Math.max(radius, e.radius + 8));
    s.selected = hit.map(e => e.id); return s.selected;
  }
  function setDifficulty(s, level) { const n=Number(level);if(!Number.isInteger(n)||n<0||n>=DIFFICULTIES.length)return false;s.difficulty=n;return true; }
  function configure(s, options={}){if(options.difficulty!==undefined&&!setDifficulty(s,options.difficulty))return false;if(options.name!==undefined){const n=String(options.name).trim().slice(0,24);if(!n)return false;s.playerName=n;}return true;}
  function digest(s){return JSON.stringify({time:+s.time.toFixed(2),resources:s.resources,kills:s.kills,wave:s.wave,state:s.state,units:s.units.map(e=>[e.id,e.kind,e.team,Math.round(e.x),Math.round(e.y),Math.round(e.hp),e.order&&e.order.type]),buildings:s.buildings.map(e=>[e.id,e.kind,e.team,Math.round(e.hp),Math.round(e.construct||1)]),crystals:s.crystals.map(c=>c.amount)});}
  function statistics(s){return {time:s.time,resources:s.resources,harvested:s.harvested,kills:s.kills,wave:s.wave,health:s.buildings.find(b=>b.team==='player'&&b.kind==='base')?.hp||0,state:s.state};}
  const api = { W, H, UNITS, BUILDINGS, DIFFICULTIES, create, tick, command, train, build, select, entity, setDifficulty, configure, digest, statistics };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AS_SKIRMISH = api;
})(typeof window !== 'undefined' ? window : globalThis);
