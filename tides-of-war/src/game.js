import * as THREE from 'three';
import { WAVES, oceanHeight } from './ocean.js';
import { wrapPi, pointOfSail, NO_GO_RAD } from './sailing.js';
import { floatPose } from './buoyancy.js';
import { stepBall, cull, hitTest } from './ballistics.js';
import { shipStats } from './shiptypes.js';
import { Waves, waveFleet, fleetLabel, toughness, spawnPoints, REPAIR, POINTS } from './waves.js';
import { aiDecide } from './ai.js';
import { stepMotion, fireVolley, bearing, HULL, PLAYER_STATS, PLAYER_DMG, ENEMY_DMG, nextChain, CRATE } from './physics.js';

const $ = (id) => document.getElementById(id);
const TOUCH = matchMedia('(hover: none)').matches || navigator.maxTouchPoints > 0;
const clamp = THREE.MathUtils.clamp;

// ---------------------------------------------------------------- saved settings & best run
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked: not saved */ } },
};
const prefs = Object.assign({ sound: true, shake: true, buzz: true, taught: false }, store.get('tides-prefs', {}));
const savePrefs = () => store.set('tides-prefs', prefs);
const buzz = (p) => { if (prefs.buzz && navigator.vibrate) try { navigator.vibrate(p); } catch { /* not supported */ } };

// ---------------------------------------------------------------- renderer
const canvas = $('c');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch (e) { window.bootFail?.('This browser could not start 3D graphics (WebGL). Try Chrome, or turn on hardware acceleration.'); throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, TOUCH ? 1.75 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
const FOG = new THREE.Color(0xc9d2cf);
const FOG_NEAR = 130, FOG_FAR = 540;
scene.fog = new THREE.Fog(FOG, FOG_NEAR, FOG_FAR);
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.5, 2000);
camera.position.set(0, 14, -30);

// Golden hour: a low warm sun, cool sky fill from above, sea-bounce from below.
const sun = new THREE.Vector3(0.62, 0.36, 0.52).normalize();
scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x1d4a5e, 0.85));
const sunLight = new THREE.DirectionalLight(0xffdcae, 1.75);
sunLight.position.copy(sun).multiplyScalar(100);
scene.add(sunLight);

// ---------------------------------------------------------------- sky dome
const sky = (() => {
  const g = new THREE.SphereGeometry(900, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x3a7dc2) }, hor: { value: new THREE.Color(0xf6e0bc) }, fog: { value: FOG }, sun: { value: sun } },
    vertexShader: 'varying vec3 v; void main(){ v=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
    fragmentShader: `varying vec3 v; uniform vec3 top,hor,fog,sun; void main(){
      float y=v.y; vec3 c=mix(hor,top,pow(smoothstep(0.0,0.42,y),0.7));
      c=mix(fog,c,smoothstep(-0.04,0.06,y));
      float d=max(dot(normalize(v),normalize(sun)),0.0);
      c+=vec3(1.0,0.8,0.55)*pow(d,8.0)*0.22 + vec3(1.0,0.93,0.78)*pow(d,900.0)*2.5;
      gl_FragColor=vec4(c,1.0);}`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh);
  return mesh;
})();

// ---------------------------------------------------------------- ocean
const uDir = WAVES.map((w) => new THREE.Vector4(w.dx, w.dz, w.amp, w.len));
const oceanUniforms = {
  uTime: { value: 0 }, uDir: { value: uDir }, uSpeed: { value: WAVES.map((w) => w.speed) },
  uCam: { value: new THREE.Vector3() }, uSun: { value: sun },
  uDeep: { value: new THREE.Color(0x0a2c46) }, uShallow: { value: new THREE.Color(0x24899c) },
  uSky: { value: new THREE.Color(0xd3dcd2) }, uFog: { value: FOG },
  uFogNear: { value: FOG_NEAR }, uFogFar: { value: FOG_FAR },
};
const ocean = (() => {
  const seg = TOUCH ? 190 : 240;
  const geo = new THREE.PlaneGeometry(1600, 1600, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: oceanUniforms,
    vertexShader: `
      uniform float uTime; uniform vec4 uDir[4]; uniform float uSpeed[4]; uniform float uFogNear, uFogFar;
      varying vec3 vW; varying float vFog;
      float H(vec2 p){ float y=0.0; for(int i=0;i<4;i++){ float k=6.2831853/uDir[i].w;
        float ph=k*(uDir[i].x*p.x+uDir[i].y*p.y)-uSpeed[i]*k*uTime; y+=uDir[i].z*cos(ph);} return y; }
      void main(){ vec3 p=(modelMatrix*vec4(position,1.0)).xyz; p.y=H(p.xz); vW=p;
        vec4 mv=viewMatrix*vec4(p,1.0); vFog=smoothstep(uFogNear,uFogFar,-mv.z);
        gl_Position=projectionMatrix*mv; }`,
    // Height, slope and foam are evaluated per pixel, so crests stay smooth however coarse the mesh.
    fragmentShader: `
      uniform float uTime; uniform vec4 uDir[4]; uniform float uSpeed[4];
      uniform vec3 uCam,uSun,uDeep,uShallow,uSky,uFog;
      varying vec3 vW; varying float vFog;
      void main(){
        float y=0.0, gx=0.0, gz=0.0;
        for(int i=0;i<4;i++){ float k=6.2831853/uDir[i].w; float ph=k*(uDir[i].x*vW.x+uDir[i].y*vW.z)-uSpeed[i]*k*uTime;
          y+=uDir[i].z*cos(ph); float a=-uDir[i].z*k*sin(ph); gx+=a*uDir[i].x; gz+=a*uDir[i].y; }
        float near=1.0-smoothstep(12.0,110.0,length(uCam-vW));
        vec2 q=vW.xz; float t=uTime;
        gx+=near*0.55*(0.05*cos(q.x*2.9+q.y*1.3-t*2.6)+0.035*cos(q.x*-1.7+q.y*4.1-t*3.4)+0.02*cos(q.x*6.3-q.y*2.2-t*4.4));
        gz+=near*0.55*(0.05*cos(q.y*3.1-q.x*0.9-t*2.2)+0.035*cos(q.y*-2.3+q.x*3.7-t*3.0)+0.02*cos(q.y*5.9+q.x*2.6-t*4.8));
        vec3 N=normalize(vec3(-gx,1.0,-gz)); vec3 V=normalize(uCam-vW); vec3 L=normalize(uSun);
        float fres=pow(1.0-max(dot(N,V),0.0),4.0);
        vec3 col=mix(uDeep,uShallow,clamp(y*0.42+0.45,0.0,1.0));
        col*=0.72+0.4*max(dot(N,L),0.0);
        col+=uShallow*0.35*pow(max(dot(-L,V),0.0)*clamp(y*0.6+0.5,0.0,1.0),2.0);        // light through the crests
        col=mix(col,uSky,0.05+fres*0.55);
        vec3 Hh=normalize(L+V); col+=vec3(1.0,0.86,0.6)*pow(max(dot(N,Hh),0.0),160.0)*1.4*(0.35+0.65*near);
        float foam=smoothstep(0.85,1.25,y+0.25*sin(q.x*0.9+t)*sin(q.y*0.7-t*0.8));
        col=mix(col,vec3(0.92,0.96,0.98),foam*0.45);
        col=mix(col,uFog,vFog); gl_FragColor=vec4(col,1.0); }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
})();

// ---------------------------------------------------------------- ship mesh
const FLAG_PLAYER = 0xe8c37a, FLAG_ENEMY = 0xd94a40;
function makeShip(st, isPlayer) {
  const g = new THREE.Group();
  const L = HULL.len, B = HULL.beam, H = 1.5;
  const hullMat = new THREE.MeshStandardMaterial({ color: st.hull, roughness: 0.78, flatShading: true, emissive: 0x000000 });
  const bandMat = new THREE.MeshStandardMaterial({ color: isPlayer ? 0xc9a25a : 0x8e2b26, roughness: 0.6, flatShading: true });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x7a5530, roughness: 0.9, flatShading: true });
  const sailMat = new THREE.MeshStandardMaterial({ color: st.sail, emissive: st.sail, emissiveIntensity: 0.3, roughness: 0.95, side: THREE.DoubleSide, flatShading: true });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  add(new THREE.BoxGeometry(B, H, L * 0.78), hullMat, 0, -0.2, 0);
  add(new THREE.BoxGeometry(B * 1.02, 0.28, L * 0.74), bandMat, 0, 0.18, 0);             // gun deck stripe
  const bow = add(new THREE.ConeGeometry(B * 0.5, L * 0.5, 4), hullMat, 0, -0.2, L * 0.46);
  bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.scale.y = H / (B * 0.5);
  add(new THREE.BoxGeometry(B * 0.86, 0.25, L * 0.7), deckMat, 0, 0.55, 0);
  add(new THREE.BoxGeometry(B * 0.92, 0.9, L * 0.2), hullMat, 0, 0.95, -L * 0.31);        // stern castle
  add(new THREE.BoxGeometry(B * 0.96, 0.12, L * 0.22), bandMat, 0, 1.42, -L * 0.31);
  const sprit = add(new THREE.CylinderGeometry(0.06, 0.09, 3.2, 5), deckMat, 0, 0.9, L * 0.66);
  sprit.rotation.x = Math.PI / 2 - 0.35;
  const sails = [];
  for (const [mz, h] of [[L * 0.22, 5.4], [-L * 0.12, 4.8]]) {
    add(new THREE.CylinderGeometry(0.1, 0.13, h, 6), deckMat, 0, h / 2 + 0.2, mz);
    add(new THREE.CylinderGeometry(0.05, 0.05, B * 1.35, 4), deckMat, 0, h * 0.86, mz).rotation.z = Math.PI / 2;   // yard
    const sg = new THREE.PlaneGeometry(B * 1.25, 3.0, 6, 3);
    sg.translate(0, -1.5, 0);                                  // hang from the yard so reefing shortens it upward
    const sail = new THREE.Mesh(sg, sailMat.clone());
    sail.position.set(0, h * 0.86, mz); g.add(sail);
    sail.userData.base = Float32Array.from(sg.attributes.position.array);
    sails.push(sail);
  }
  const flagGeo = new THREE.PlaneGeometry(1.3, 0.55, 6, 1); flagGeo.translate(-0.65, 0, 0);
  const flag = add(flagGeo, new THREE.MeshBasicMaterial({ color: isPlayer ? FLAG_PLAYER : FLAG_ENEMY, side: THREE.DoubleSide }), 0, 5.75, L * 0.22);
  flag.rotation.y = Math.PI / 2;
  flag.userData.base = Float32Array.from(flagGeo.attributes.position.array);
  g.scale.setScalar(st.scale);
  return { group: g, hullMat, sails, flag };
}

// Sails belly with the wind and shorten as they are reefed; the flag streams.
function animateRig(s, t) {
  const trim = s.trim, fill = 0.25 + 0.75 * trim;
  for (const sail of s.vis.sails) {
    const p = sail.geometry.attributes.position, b = sail.userData.base;
    for (let i = 0; i < p.count; i++) {
      const x = b[i * 3], y = b[i * 3 + 1];
      const yy = y * fill;
      p.setY(i, yy);
      p.setZ(i, Math.cos(x / HULL.beam) * (0.15 + 0.5 * trim) * (1 + 0.06 * Math.sin(t * 3 + yy)) * (0.4 + 0.6 * Math.min(1, -yy / 1.2)));
    }
    p.needsUpdate = true;
  }
  const f = s.vis.flag, p = f.geometry.attributes.position, b = f.userData.base;
  for (let i = 0; i < p.count; i++) { const x = b[i * 3]; p.setZ(i, Math.sin(x * 3.2 + t * 7) * 0.12 * (-x)); }
  p.needsUpdate = true;
  // Flag points down-wind in world space.
  f.rotation.y = wrapPi(state.wind.fromRad - s.heading) - Math.PI / 2;
}

// ---------------------------------------------------------------- ship state
class Ship {
  constructor(isPlayer, type, x, z, heading, tough = 1) {
    this.isPlayer = isPlayer;
    this.type = isPlayer ? 'player' : type;
    this.stats = isPlayer ? PLAYER_STATS : shipStats(type);
    this.vis = makeShip(this.stats, isPlayer);
    scene.add(this.vis.group);
    this.pos = { x, z }; this.heading = heading; this.vel = { x: 0, z: 0 };
    this.trim = 1; this.maxhp = this.stats.hp * tough; this.hp = this.maxhp;
    this.reloadPort = 0; this.reloadStbd = 0; this.alive = true; this.sinkT = 0; this.flashT = 0; this.y = 0; this.fireT = 0;
  }
  get speed() { return Math.hypot(this.vel.x, this.vel.z); }
}

// ---------------------------------------------------------------- state
const state = { mode: 'title', t: 0, wind: { fromRad: Math.PI * 0.6, speed: 3.4 }, slowT: 0, shake: 0, menuA: 0 };
let player, enemies = [], projectiles = [], puffs = [], crates = [];
let waves = new Waves(), score = 0, chain = 0, lastSinkT = -99;
const run = { shots: 0, hits: 0, sunk: 0, bestChain: 1 };

function removeShip(s) {
  scene.remove(s.vis.group);
  s.vis.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  if (s.tag) { s.tag.remove(); s.tag = null; }
  if (s.arrow) { s.arrow.remove(); s.arrow = null; }
}

function clearWorld() {
  for (const s of [player, ...enemies]) if (s) removeShip(s);
  projectiles.forEach((p) => scene.remove(p.mesh)); projectiles = [];
  puffs.forEach((p) => { scene.remove(p.sp); p.sp.material.dispose(); }); puffs = [];
  crates.forEach((c) => scene.remove(c.mesh)); crates = [];
  enemies = [];
}

function newGame() {
  clearWorld();
  player = new Ship(true, 'player', 0, -40, 0);
  waves = new Waves(); score = 0; chain = 0; lastSinkT = -99; state.t = 0; state.slowT = 0;
  Object.assign(run, { shots: 0, hits: 0, sunk: 0, bestChain: 1 });
  for (const k in keys) keys[k] = false;
  waves.timer = 3;                        // a breath to get your bearings before the first fleet
  tips.reset();
  lagHp = 100;
  state.mode = 'play';
}

function titleScene() {
  clearWorld();
  player = new Ship(true, 'player', 0, 0, 0.6);
  player.trim = 0.7;
  // A frigate on the horizon gives the title shot some depth.
  const e = new Ship(false, 'frigate', -70, 95, -2.2); e.trim = 0.8; enemies.push(e);
  state.mode = 'title';
}

function stepWaves(dt) {
  const ev = waves.step(dt, enemies.filter((e) => e.alive).length);
  if (ev === 'spawn') {
    const fleet = waveFleet(waves.n), at = spawnPoints(fleet.length, { ...player.pos, heading: player.heading });
    fleet.forEach((type, i) => enemies.push(new Ship(false, type, at[i].x, at[i].z, at[i].heading, toughness(waves.n))));
    banner(`WAVE ${waves.n}`, fleetLabel(fleet) + ' on the horizon', 3.2);
    sfx.bell(2);
    if (waves.n === 1) tips.show('steer', 0.5);
  } else if (ev === 'cleared') {
    const before = player.hp;
    player.hp = Math.min(player.maxhp, player.hp + REPAIR);
    const fixed = Math.round((player.hp - before) / player.maxhp * 100);
    banner(`WAVE ${waves.n} CLEARED`, fixed > 0 ? `Carpenters patch the hull +${fixed}%` : 'The hull is sound', 3);
    flash('rgba(232,195,122,.55)');
    sfx.sting(); buzz([20, 40, 20]);
    if (!prefs.taught) { prefs.taught = true; savePrefs(); }
  }
  for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].sinkT > 7) { removeShip(enemies[i]); enemies.splice(i, 1); }
}

// Shoulder ships apart so a fleet never stacks into one hull.
function separate() {
  const all = [player, ...enemies].filter((s) => s.alive);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j], dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
    const d = Math.hypot(dx, dz) || 0.01, need = 3.6 * (a.stats.scale + b.stats.scale);
    if (d >= need) continue;
    const k = (need - d) / 2 / d;
    a.pos.x -= dx * k; a.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k;
  }
}

// ---------------------------------------------------------------- audio (synthesised, no files)
const sfx = (() => {
  let ctx = null, master = null, bus = null, amb = null;
  const noise = (len) => { const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  const env = (g, t, peak, dur, attack = 0.005) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); };
  const vary = () => 1 + (Math.random() * 2 - 1) * 0.08;
  function burst(type, freq, q, peak, dur, dest = bus) {
    const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noise(dur + 0.05);
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq * vary(); f.Q.value = q;
    const g = ctx.createGain(); env(g, t, peak, dur); s.connect(f); f.connect(g); g.connect(dest); s.start(t); s.stop(t + dur + 0.05);
  }
  function tone(freq, peak, dur, type = 'sine', at = 0, to = null) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
    o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.8);
    env(g, t, peak, dur); o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
  }
  function ambient() {
    // Sea bed: low-passed noise that swells on a slow cycle, plus a thin wind hiss.
    const s = ctx.createBufferSource(); s.buffer = noise(4); s.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
    const swell = ctx.createGain(); swell.gain.value = 0.06;
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.11; lg.gain.value = 0.035; lfo.connect(lg); lg.connect(swell.gain); lfo.start();
    s.connect(lp); lp.connect(swell); swell.connect(amb); s.start();
    const w = ctx.createBufferSource(); w.buffer = noise(3); w.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 1800; hp.Q.value = 0.4;
    const wg = ctx.createGain(); wg.gain.value = 0.012; w.connect(hp); hp.connect(wg); wg.connect(amb); w.start();
  }
  return {
    unlock() {
      if (!ctx) {
        try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
        master = ctx.createGain(); master.connect(ctx.destination);
        bus = ctx.createGain(); bus.gain.value = 0.9; bus.connect(master);
        amb = ctx.createGain(); amb.gain.value = 1; amb.connect(master);
        ambient();
      }
      master.gain.value = prefs.sound ? 1 : 0;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    mute(on) { if (master) master.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.05); },
    duck(on) { if (amb) amb.gain.setTargetAtTime(on ? 0.35 : 1, ctx.currentTime, 0.1); },
    suspend() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },
    resume() { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    ok() { return !!ctx && prefs.sound; },
    boom(vol = 0.5) {
      if (!ctx) return; burst('lowpass', 480, 0.7, vol, 0.55);
      tone(90 * vary(), vol * 0.8, 0.35, 'sine', 0, 40);
    },
    splash() { if (ctx) burst('bandpass', 900, 0.8, 0.08, 0.3); },
    crunch(vol = 0.3) { if (!ctx) return; burst('lowpass', 1300, 1.2, vol, 0.22); tone(140 * vary(), vol * 0.7, 0.16, 'triangle', 0, 70); },
    blip() { if (ctx) tone(880 * vary(), 0.16, 0.12, 'sine', 0, 1320); },
    click() { if (ctx) burst('highpass', 2500, 0.7, 0.08, 0.03); },
    sting() { if (!ctx) return; [523, 659, 784].forEach((f, i) => tone(f, 0.11, 0.42, 'triangle', i * 0.12)); },
    bell(strikes) {
      if (!ctx) return;
      for (let i = 0; i < strikes; i++) for (const [r, v, len] of [[1, 0.12, 1.8], [2.76, 0.06, 1.1], [5.4, 0.03, 0.5]]) tone(620 * r, v, len, 'sine', i * 0.38);
    },
  };
})();

// ---------------------------------------------------------------- VFX
const puffTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
const MAX_PUFFS = TOUCH ? 220 : 360;
function puff(x, y, z, col, n, spd, grow, opts = {}) {
  for (let i = 0; i < n && puffs.length < MAX_PUFFS; i++) {
    const mat = new THREE.SpriteMaterial({ map: puffTex, color: col, transparent: true, depthWrite: false, blending: opts.add ? THREE.AdditiveBlending : THREE.NormalBlending });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, y, z); sp.scale.setScalar(opts.size || 0.6);
    scene.add(sp);
    puffs.push({ sp, life: 1, alpha: opts.alpha ?? 1, fade: opts.fade || 0.9, vel: { x: (Math.random() - 0.5) * spd + (opts.vx || 0), y: Math.random() * spd * 0.7 + (opts.rise ?? 0.3), z: (Math.random() - 0.5) * spd + (opts.vz || 0) }, grow });
  }
}
function stepPuffs(dt) {
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i]; p.life -= dt * p.fade;
    p.sp.position.x += p.vel.x * dt; p.sp.position.y += p.vel.y * dt; p.sp.position.z += p.vel.z * dt;
    p.sp.scale.addScalar(p.grow * dt); p.sp.material.opacity = Math.max(0, p.life) * p.alpha;
    if (p.life <= 0) { scene.remove(p.sp); p.sp.material.dispose(); puffs.splice(i, 1); }
  }
}

// Gun-arc wedges on the water either side of the player: brighten when a broadside would bear.
const GUN_ARC = 0.45;
const WEDGE_R = 62;
function makeWedge(centre) {
  const geo = new THREE.RingGeometry(6, WEDGE_R, 32, 4, centre - GUN_ARC - 0.02, GUN_ARC * 2 + 0.04);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(0xe8c37a) }, uOpacity: { value: 0.2 }, uCentre: { value: centre }, uArc: { value: GUN_ARC }, uR: { value: WEDGE_R } },
    vertexShader: 'varying vec2 vP; void main(){ vP=vec2(position.x,-position.z); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
    fragmentShader: `varying vec2 vP; uniform vec3 uColor; uniform float uOpacity, uCentre, uArc, uR;
      void main(){ float r=length(vP); float a=atan(vP.y,vP.x)-uCentre; a=atan(sin(a),cos(a));
        float edge=uArc-abs(a); if(edge<0.0) discard;
        float line=1.0-smoothstep(0.0,0.05,edge);
        float rim=1.0-smoothstep(0.0,1.6,uR-r);
        float ticks=(1.0-smoothstep(0.0,0.5,abs(r-uR*0.5)))*0.5;
        float fill=0.3*(1.0-r/uR);
        float fade=smoothstep(6.0,12.0,r);
        gl_FragColor=vec4(uColor, uOpacity*fade*clamp(max(max(line,rim),ticks)+fill,0.0,1.0)); }`,
  });
  const m = new THREE.Mesh(geo, mat); m.renderOrder = 2; return m;
}
const arcs = new THREE.Group();
// Local +X is the sim's 'stbd' side (shown on the screen's left); -X is 'port' (screen right).
const wedge = { stbd: makeWedge(0), port: makeWedge(Math.PI) };
arcs.add(wedge.stbd, wedge.port); arcs.visible = false; scene.add(arcs);

// Timber crates left by sunk ships.
const crateGeo = new THREE.BoxGeometry(1.3, 1.0, 1.3);
const crateMat = new THREE.MeshStandardMaterial({ color: 0xa5773f, roughness: 0.85, flatShading: true, emissive: 0x3a2408 });
const crateBand = new THREE.MeshStandardMaterial({ color: 0xe8c37a, roughness: 0.5, emissive: 0x5a4010 });
function dropCrate(x, z) {
  const mesh = new THREE.Group();
  mesh.add(new THREE.Mesh(crateGeo, crateMat));
  const band = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.18, 1.36), crateBand); mesh.add(band);
  mesh.position.set(x, 0, z); scene.add(mesh);
  crates.push({ mesh, x, z, life: CRATE.life, spin: Math.random() * 6 });
}
function stepCrates(dt) {
  for (let i = crates.length - 1; i >= 0; i--) {
    const c = crates[i]; c.life -= dt; c.spin += dt;
    c.mesh.position.y = oceanHeight(c.x, c.z, state.t) + 0.35;
    c.mesh.rotation.set(Math.sin(c.spin * 1.3) * 0.2, c.spin * 0.6, Math.cos(c.spin) * 0.2);
    c.mesh.visible = c.life > 5 || Math.floor(c.life * 6) % 2 === 0;
    const near = player.alive && Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < CRATE.radius * player.stats.scale;
    if (near) {
      const before = player.hp; player.hp = Math.min(player.maxhp, player.hp + CRATE.heal);
      floatText(`+${Math.round(player.hp - before)} HULL`, c.x, 2.5, c.z, 'heal');
      puff(c.x, 1, c.z, 0xf3dca2, 10, 2.2, 1.2, { add: true, fade: 1.6 });
      sfx.blip(); buzz(15);
    }
    if (near || c.life <= 0) { scene.remove(c.mesh); crates.splice(i, 1); }
  }
}

// ---------------------------------------------------------------- physics & combat
function stepShip(s, rudder, trim, dt) {
  const g = s.vis.group;
  if (!s.alive) {
    s.sinkT += dt; g.position.y -= dt * 1.2; g.rotation.z += dt * 0.35 * (s.sinkSide || 1); g.rotateX(dt * 0.08);
    if ((s.fireT -= dt) <= 0 && s.sinkT < 5) {
      s.fireT = 0.12;
      puff(s.pos.x + (Math.random() - 0.5) * 3, g.position.y + 2, s.pos.z + (Math.random() - 0.5) * 3, 0xff8a3d, 1, 0.6, 2.2, { add: true, fade: 1.4, rise: 1.4 });
      puff(s.pos.x, g.position.y + 3, s.pos.z, 0x3b3b3e, 1, 0.8, 3.5, { rise: 2, fade: 0.55, size: 1.2 });
    }
    return;
  }
  stepMotion(s, rudder, trim, state.wind, dt);
  const fp = floatPose(s.pos.x, s.pos.z, state.t, HULL.len, HULL.beam, s.heading);
  s.y = fp.y;
  g.position.set(s.pos.x, fp.y, s.pos.z);
  g.rotation.set(0, 0, 0); g.rotateY(s.heading); g.rotateX(fp.pitchRad); g.rotateZ(-fp.rollRad);
  if (s.flashT > 0) { s.flashT -= dt; s.vis.hullMat.emissive.setRGB(Math.max(0, s.flashT) * 3, Math.max(0, s.flashT) * 0.9, 0); }
  // bow spray and wake
  const sp = s.speed;
  if (sp > 1.6 && Math.random() < 0.25 + sp * 0.05) {
    const bx = Math.sin(s.heading), bz = Math.cos(s.heading);
    puff(s.pos.x - bx * 3.4 * s.stats.scale, fp.y + 0.15, s.pos.z - bz * 3.4 * s.stats.scale, 0xeef6ff, 1, 0.5, 1.8, { rise: 0.05, fade: 0.6, alpha: 0.45 });
    if (Math.random() < 0.35) puff(s.pos.x + bx * 4.2 * s.stats.scale, fp.y + 0.2, s.pos.z + bz * 4.2 * s.stats.scale, 0xffffff, 1, 1.4, 1.4, { fade: 1.6, alpha: 0.7 });
  }
}

const ballGeo = new THREE.SphereGeometry(0.22, 8, 6), ballMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.4 });
function fire(s, side) {
  if (!s.alive) return false;
  const foes = (s.isPlayer ? enemies : [player]).filter((t) => t.alive).map((t) => t.pos);
  const v = fireVolley(s, side, foes);
  if (!v) return false;
  for (const b of v.balls) {
    const mesh = new THREE.Mesh(ballGeo, ballMat);
    mesh.position.set(b.pos.x, b.pos.y, b.pos.z); scene.add(mesh);
    projectiles.push({ b, mesh, team: s.isPlayer ? 'player' : 'enemy' });
  }
  const o = v.origin, rx = Math.cos(s.heading) * (side === 'stbd' ? 1 : -1), rz = -Math.sin(s.heading) * (side === 'stbd' ? 1 : -1);
  puff(o.x, s.y + 1.4, o.z, 0xffc070, 4, 1, 1.4, { add: true, fade: 3.2, vx: rx * 6, vz: rz * 6, size: 1.1 });     // muzzle flash
  puff(o.x, s.y + 1.5, o.z, 0xd8d4cc, 8, 1.6, 3.4, { vx: rx * 3, vz: rz * 3, fade: 0.6 });                      // powder smoke
  if (s.isPlayer) {
    run.shots += v.balls.length;
    sfx.boom(0.55); kick(0.35); buzz(18);
  } else {
    const d = Math.hypot(s.pos.x - player.pos.x, s.pos.z - player.pos.z);
    sfx.boom(clamp(0.45 - d / 260, 0.08, 0.38));
  }
  return true;
}

function stepProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i]; stepBall(p.b, dt);
    p.mesh.position.set(p.b.pos.x, p.b.pos.y, p.b.pos.z);
    const pool = p.team === 'player' ? enemies : [player];
    const ships = pool.filter((t) => t && t.alive).map((t) => ({ id: t, x: t.pos.x, z: t.pos.z, y: t.y + 1, radius: 3.2 * t.stats.scale }));
    const hit = hitTest(p.b, ships);
    if (hit) {
      damage(hit, p.team === 'player' ? PLAYER_DMG : ENEMY_DMG, p.b.pos);
      scene.remove(p.mesh); projectiles.splice(i, 1); continue;
    }
    const sea = oceanHeight(p.b.pos.x, p.b.pos.z, state.t);
    if (cull(p.b, sea)) {
      puff(p.b.pos.x, sea + 0.2, p.b.pos.z, 0xeaf6ff, 5, 1.3, 2.2, { rise: 2.2, fade: 1.2 });
      if (p.team === 'player' && Math.random() < 0.5) sfx.splash();
      scene.remove(p.mesh); projectiles.splice(i, 1);
    }
  }
}

function damage(s, amt, at) {
  s.hp -= amt; s.flashT = 0.16;
  puff(at.x, at.y, at.z, 0xffb24d, 4, 1.8, 2, { add: true, fade: 2 });
  puff(at.x, at.y, at.z, 0x6b4a2a, 4, 3, 0.6, { fade: 1.4, rise: 1.5 });                                   // splinters
  if (s.isPlayer) {
    sfx.crunch(0.34); kick(0.6); buzz(35);
    hurt();
    if (player.hp / player.maxhp < 0.3) tips.show('crates', 0);
  } else {
    run.hits++;
    sfx.crunch(0.16);
  }
  if (s.hp <= 0 && s.alive) sink(s);
}

function sink(s) {
  s.alive = false; s.sinkSide = Math.random() < 0.5 ? -1 : 1;
  puff(s.pos.x, s.y + 1.5, s.pos.z, 0xff7a2a, 16, 2.6, 3.2, { add: true, fade: 1.2 });
  puff(s.pos.x, s.y + 2, s.pos.z, 0x444444, 14, 1.6, 4.2, { fade: 0.5 });
  sfx.boom(0.75);
  if (s.isPlayer) { kick(1.2); buzz([60, 40, 120]); state.slowT = 0.6; return; }
  chain = nextChain(chain, state.t - lastSinkT); lastSinkT = state.t;
  run.bestChain = Math.max(run.bestChain, chain); run.sunk++;
  const pts = POINTS[s.type] * chain;
  score += pts;
  floatText(`+${pts}${chain > 1 ? `  ×${chain}` : ''}`, s.pos.x, 7, s.pos.z, 'big');
  state.slowT = 0.35; kick(0.5); buzz([25, 30, 25]);
  if (Math.random() < CRATE.chance) dropCrate(s.pos.x, s.pos.z);
}

// ---------------------------------------------------------------- input
const keys = {};
addEventListener('keydown', (e) => {
  if (e.repeat && (e.code === 'KeyP' || e.code === 'Escape')) return;
  keys[e.code] = true;
  if (['KeyQ', 'KeyE', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && state.mode === 'play') e.preventDefault();
  if (e.code === 'Enter' && state.mode === 'play') waves.skip();
  if ((e.code === 'KeyP' || e.code === 'Escape') && (state.mode === 'play' || state.mode === 'pause')) togglePause();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// Hold-to-act buttons: pointer capture keeps a press alive while the thumb slides.
function hold(id, code) {
  const el = $(id);
  const down = (e) => { e.preventDefault(); sfx.unlock(); keys[code] = true; el.classList.add('down'); try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } };
  const up = (e) => { e.preventDefault(); keys[code] = false; el.classList.remove('down'); };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
hold('tL', 'KeyA'); hold('tR', 'KeyD'); hold('sUp', 'KeyW'); hold('sDn', 'KeyS'); hold('tQ', 'KeyQ'); hold('tE', 'KeyE');

// Seen from the stern, world +X (the sim's 'stbd') is on the LEFT of the screen.
// The sim is self-consistent, so left/right is translated once here, in the HUD and the minimap.
const LEFT = 'stbd', RIGHT = 'port';
let qWas = false, eWas = false;
function controlPlayer(dt) {
  let rudder = 0;
  if (keys.KeyA || keys.ArrowLeft) rudder += 1;
  if (keys.KeyD || keys.ArrowRight) rudder -= 1;
  if (keys.KeyW || keys.ArrowUp) player.trim = Math.min(1, player.trim + dt * 0.8);
  if (keys.KeyS || keys.ArrowDown) player.trim = Math.max(0, player.trim - dt * 0.8);
  stepShip(player, rudder, player.trim, dt);
  if (keys.KeyQ && !qWas) { if (!fire(player, LEFT)) sfx.click(); }
  if (keys.KeyE && !eWas) { if (!fire(player, RIGHT)) sfx.click(); }
  qWas = !!keys.KeyQ; eWas = !!keys.KeyE;
}

function controlEnemies(dt) {
  for (const e of enemies) {
    if (!e.alive) { stepShip(e, 0, 0, dt); continue; }
    const d = aiDecide({ x: e.pos.x, z: e.pos.z, heading: e.heading, reloadPort: e.reloadPort, reloadStbd: e.reloadStbd }, player.pos, state.wind);
    stepShip(e, d.rudder, d.trim, dt);
    if (d.fireSide && player.alive) fire(e, d.fireSide);
  }
}

// ---------------------------------------------------------------- HUD
const el = {
  hud: $('hud'), hpFill: $('hpFill'), hpLag: $('hpLag'), hpTxt: $('hpTxt'), sailFill: $('sailFill'), sailTxt: $('sailTxt'),
  pos: $('pos'), kn: $('kn'), remain: $('remain'), waveNo: $('waveNo'), score: $('score'), chain: $('chain'),
  banner: $('banner'), next: $('next'), toast: $('toast'), tags: $('tags'), fireL: $('tQ'), fireR: $('tE'),
};
let bannerT = 0, lagHp = 100;
function banner(title, sub, secs) {
  el.banner.querySelector('b').textContent = title; el.banner.querySelector('span').textContent = sub;
  el.banner.classList.remove('show', 'out'); void el.banner.offsetWidth; el.banner.classList.add('show'); bannerT = secs;
}
el.next.addEventListener('click', () => { sfx.click(); waves.skip(); });
function flash(color) {
  const f = $('flash'); f.style.transition = 'none'; f.style.background = color; f.style.opacity = '1';
  requestAnimationFrame(() => { f.style.transition = 'opacity .35s cubic-bezier(.22,1,.36,1)'; f.style.opacity = '0'; });
}
function hurt() {
  const h = $('hurt'); h.style.transition = 'none'; h.style.opacity = '1';
  requestAnimationFrame(() => { h.style.transition = 'opacity .6s ease-out'; h.style.opacity = '0'; });
}
const toScreen = new THREE.Vector3();
function project(x, y, z) {
  toScreen.set(x, y, z).project(camera);
  return { x: (toScreen.x * 0.5 + 0.5) * innerWidth, y: (-toScreen.y * 0.5 + 0.5) * innerHeight, behind: toScreen.z > 1, nx: toScreen.x, ny: toScreen.y };
}
function floatText(text, x, y, z, cls) {
  const p = project(x, y, z); if (p.behind) return;
  const d = document.createElement('div'); d.className = 'float ' + (cls || ''); d.textContent = text;
  d.style.left = p.x + 'px'; d.style.top = p.y + 'px';
  el.tags.appendChild(d); setTimeout(() => d.remove(), 1000);
}

// One-time coaching for a first voyage, shown in context rather than in a wall of text.
const tips = (() => {
  const seen = new Set(); let t = 0, pending = null;
  const text = {
    steer: TOUCH ? 'Hold <b>◀ ▶</b> to steer. Keep out of the red wind zone on the compass.' : 'Steer with <b>A / D</b>. Keep out of the red wind zone on the compass.',
    bear: TOUCH ? 'An enemy is in your gun arc. Tap the <b>glowing cannon</b>.' : 'An enemy is in your gun arc. Fire with <b>Q</b> (left) or <b>E</b> (right).',
    crates: 'Hull is low. Sail through <b>floating crates</b> to patch it, or clear the wave.',
    irons: 'You\u2019re <b>in irons</b>: pointed into the wind. Turn across it to pick up speed.',
  };
  return {
    reset() { seen.clear(); t = 0; pending = null; el.toast.classList.remove('on'); },
    show(k, delay) { if (seen.has(k) || (prefs.taught && k !== 'crates')) return; seen.add(k); pending = { k, delay }; },
    step(dt) {
      if (pending && (pending.delay -= dt) <= 0) { el.toast.innerHTML = text[pending.k]; el.toast.classList.add('on'); t = 4.5; pending = null; }
      if (t > 0 && (t -= dt) <= 0) el.toast.classList.remove('on');
    },
  };
})();

const POINTS_OF_SAIL = [[NO_GO_RAD, 'IN IRONS'], [Math.PI * 0.36, 'CLOSE HAULED'], [Math.PI * 0.62, 'BEAM REACH'], [Math.PI * 0.86, 'BROAD REACH'], [9, 'RUNNING']];
const cmp = document.querySelector('#compass canvas').getContext('2d');
const mm = document.querySelector('#minimap canvas').getContext('2d');
let hudClock = 0, ironsT = 0;
function hud(dt) {
  const hpPct = Math.max(0, player.hp / player.maxhp * 100);
  el.hpFill.style.width = hpPct + '%'; el.hpFill.classList.toggle('low', hpPct < 30);
  lagHp = hpPct > lagHp ? hpPct : lagHp; el.hpLag.style.width = lagHp + '%'; lagHp = Math.max(hpPct, lagHp - dt * 25);
  el.hpTxt.textContent = Math.ceil(hpPct) + '%';
  el.sailFill.style.width = player.trim * 100 + '%';
  el.sailTxt.textContent = player.trim > 0.97 ? 'FULL' : player.trim < 0.03 ? 'FURLED' : Math.round(player.trim * 100) + '%';
  const foes = enemies.filter((e) => e.alive);
  const live = foes.length;
  el.remain.textContent = waves.phase === 'fight' ? live + (live === 1 ? ' ship left' : ' ships left') : (waves.n ? 'Sea is clear' : 'Make ready');
  el.waveNo.textContent = 'WAVE ' + Math.max(1, waves.n + (waves.phase === 'breather' && waves.n === 0 ? 1 : 0));
  el.score.textContent = score.toLocaleString() + ' pts';
  const chainLive = chain > 1 && state.t - lastSinkT < 10;
  el.chain.classList.toggle('on', chainLive); if (chainLive) el.chain.textContent = `BOUNTY ×${chain}`;
  const resting = waves.phase === 'breather' && player.alive;
  el.next.classList.toggle('show', resting && waves.timer > 0.5);
  if (resting) el.next.firstElementChild.textContent = `${waves.n ? 'Next wave' : 'First wave'} in ${Math.ceil(waves.timer)}`;

  // fire buttons: reload ring + glow when that side bears on an enemy
  const foePos = foes.map((e) => e.pos);
  const bearL = player.reloadStbd <= 0 && !!bearing(player, LEFT, foePos);
  const bearR = player.reloadPort <= 0 && !!bearing(player, RIGHT, foePos);
  for (const [b, rl, on] of [[el.fireL, player.reloadStbd, bearL], [el.fireR, player.reloadPort, bearR]]) {
    b.style.setProperty('--p', (1 - rl / player.stats.reload).toFixed(3));
    b.classList.toggle('ready', rl <= 0); b.classList.toggle('bear', on);
  }
  if ((bearL || bearR) && waves.n === 1) tips.show('bear', 0);
  arcs.visible = true;
  arcs.position.set(player.pos.x, 1.45, player.pos.z); arcs.rotation.y = player.heading;
  const pulse = 0.75 + 0.25 * Math.sin(state.t * 8);
  const wset = (w, bear, rl) => {
    w.material.uniforms.uOpacity.value = bear ? pulse : rl <= 0 ? 0.3 : 0.1;
    w.material.uniforms.uColor.value.setHex(bear ? 0xff8a3d : 0xe8c37a);
  };
  wset(wedge.stbd, bearL, player.reloadStbd); wset(wedge.port, bearR, player.reloadPort);

  // point of sail + speed
  const pos = pointOfSail(player.heading, state.wind.fromRad);
  const label = POINTS_OF_SAIL.find(([lim]) => pos <= lim)[1];
  el.pos.textContent = label; el.pos.classList.toggle('bad', pos <= NO_GO_RAD);
  el.kn.textContent = (player.speed * 1.94).toFixed(1) + ' kn';
  if (pos <= NO_GO_RAD && player.speed < 1.2) { if ((ironsT += dt) > 2.5) tips.show('irons', 0); } else ironsT = 0;

  if ((hudClock += dt) < 1 / 30) return;    // the canvases redraw at 30 fps
  hudClock = 0;
  drawCompass(pos);
  drawMinimap(foes);
}

function drawCompass() {
  const S = 128, C = S / 2; cmp.clearRect(0, 0, S, S); cmp.save(); cmp.translate(C, C);
  const rel = wrapPi(state.wind.fromRad - player.heading);
  // The compass is bow-up and mirrored like the camera: the sim's +X side is drawn on the left.
  const ang = -rel;
  cmp.lineWidth = 3;
  cmp.strokeStyle = 'rgba(232,195,122,.35)'; cmp.beginPath(); cmp.arc(0, 0, 54, 0, 7); cmp.stroke();
  cmp.strokeStyle = 'rgba(224,88,79,.85)'; cmp.lineWidth = 7;                       // no-go zone
  cmp.beginPath(); cmp.arc(0, 0, 54, ang - Math.PI / 2 - NO_GO_RAD, ang - Math.PI / 2 + NO_GO_RAD); cmp.stroke();
  cmp.save(); cmp.rotate(ang);                                                       // wind arrow, blowing toward the centre
  cmp.fillStyle = '#9fd3ff'; cmp.beginPath(); cmp.moveTo(0, -30); cmp.lineTo(9, -50); cmp.lineTo(0, -44); cmp.lineTo(-9, -50); cmp.fill();
  cmp.restore();
  cmp.fillStyle = '#f3ead4'; cmp.beginPath(); cmp.moveTo(0, -20); cmp.quadraticCurveTo(9, -4, 6, 18); cmp.lineTo(-6, 18); cmp.quadraticCurveTo(-9, -4, 0, -20); cmp.fill();
  cmp.restore();
}

function drawMinimap(foes) {
  const S = 208, C = S / 2, R = C - 6, range = 170, k = R / range;
  const h = player.heading, sh = Math.sin(h), ch = Math.cos(h);
  // Bow-up: forward is up, and the sim's +X (screen-left) side is drawn on the left.
  const map = (x, z) => { const dx = x - player.pos.x, dz = z - player.pos.z; const f = dx * sh + dz * ch, r = dx * ch - dz * sh; return [C - r * k, C - f * k]; };
  mm.clearRect(0, 0, S, S);
  mm.fillStyle = 'rgba(8,32,52,.85)'; mm.beginPath(); mm.arc(C, C, R, 0, 7); mm.fill();
  mm.save(); mm.beginPath(); mm.arc(C, C, R, 0, 7); mm.clip();
  mm.strokeStyle = 'rgba(232,195,122,.13)'; mm.lineWidth = 1.5;
  for (const r of [60, 120]) { mm.beginPath(); mm.arc(C, C, r * k, 0, 7); mm.stroke(); }
  mm.strokeStyle = 'rgba(224,88,79,.55)'; mm.lineWidth = 3; mm.beginPath();                // edge of the chart
  [[-300, -300], [300, -300], [300, 300], [-300, 300]].forEach(([x, z], i) => { const [a, b] = map(x, z); if (i) mm.lineTo(a, b); else mm.moveTo(a, b); }); mm.closePath(); mm.stroke();
  for (const c of crates) { const [x, y] = map(c.x, c.z); mm.fillStyle = '#e8c37a'; mm.fillRect(x - 3.5, y - 3.5, 7, 7); }
  mm.restore();
  for (const e of foes) {
    let [x, y] = map(e.pos.x, e.pos.z); const dx = x - C, dy = y - C, d = Math.hypot(dx, dy);
    if (d > R - 5) { x = C + dx / d * (R - 5); y = C + dy / d * (R - 5); }
    mm.fillStyle = '#e0584f'; mm.beginPath(); mm.arc(x, y, e.type === 'galleon' ? 6.5 : e.type === 'frigate' ? 5.5 : 4.5, 0, 7); mm.fill();
  }
  mm.fillStyle = '#7fe0a8'; mm.beginPath(); mm.moveTo(C, C - 11); mm.lineTo(C + 7, C + 8); mm.lineTo(C, C + 4); mm.lineTo(C - 7, C + 8); mm.fill();
}

// Health bars over enemy ships, and arrows at the screen edge for ships out of view.
function worldTags() {
  const m = 26;
  for (const e of enemies) {
    if (!e.alive) { if (e.tag) e.tag.style.display = 'none'; if (e.arrow) e.arrow.style.display = 'none'; continue; }
    if (!e.tag) { e.tag = document.createElement('div'); e.tag.className = 'hpTag'; e.tag.innerHTML = '<i></i>'; el.tags.appendChild(e.tag); }
    if (!e.arrow) { e.arrow = document.createElement('div'); e.arrow.className = 'edgeArrow'; el.tags.appendChild(e.arrow); }
    const p = project(e.pos.x, e.y + 7 * e.stats.scale, e.pos.z);
    const on = !p.behind && Math.abs(p.nx) < 1 && Math.abs(p.ny) < 1;
    if (on) {
      e.tag.style.display = ''; e.tag.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
      e.tag.firstChild.style.width = Math.max(0, e.hp / e.maxhp * 100) + '%';
      e.arrow.style.display = 'none';
    } else {
      e.tag.style.display = 'none'; e.arrow.style.display = '';
      let nx = p.nx, ny = p.ny; if (p.behind) { nx = -nx; ny = -ny; }
      const a = Math.atan2(nx, ny), s = Math.max(Math.abs(nx), Math.abs(ny)) || 1;
      const x = clamp((nx / s * 0.5 + 0.5) * innerWidth, m, innerWidth - m), y = clamp((-ny / s * 0.5 + 0.5) * innerHeight, m + 40, innerHeight - m);
      e.arrow.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${a}rad)`;
    }
  }
}

// ---------------------------------------------------------------- camera
const camTarget = new THREE.Vector3(), camLook = new THREE.Vector3();
function fitCamera() {
  const a = innerWidth / innerHeight;
  camera.aspect = a;
  // Keep at least ~78 degrees across so broadsides stay in view; portrait gets a taller view.
  const vf = 2 * Math.atan(Math.tan((78 * Math.PI) / 360) / a) * 180 / Math.PI;
  camera.fov = clamp(vf, 50, 88);
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
function kick(a) { if (prefs.shake) state.shake = Math.min(1.4, state.shake + a); }
function updateCamera(dt, realDt) {
  const portrait = innerHeight > innerWidth;
  if (state.mode === 'title') {
    state.menuA += realDt * 0.08;                                  // slow orbit, ~4.6 degrees a second
    const r = portrait ? 30 : 24, a = state.menuA + 2.3;
    camera.position.set(player.pos.x + Math.sin(a) * r, portrait ? 10 : 7.5, player.pos.z + Math.cos(a) * r);
    // Frame the ship on the right third in landscape (the title sits on the left), and in the
    // upper half in portrait (the title sits at the bottom).
    const dx = player.pos.x - camera.position.x, dz = player.pos.z - camera.position.z, d = Math.hypot(dx, dz);
    const rx = -dz / d, rz = dx / d;                               // camera-right on the water plane
    const side = portrait ? 0 : -7.5;
    camLook.set(player.pos.x + rx * side - (portrait ? dx * 0.3 : 0), portrait ? 0.5 : 3.6, player.pos.z + rz * side - (portrait ? dz * 0.3 : 0));
    camera.lookAt(camLook);
    return;
  }
  const back = portrait ? 27 : 29, up = portrait ? 21 : 12.5, ahead = portrait ? 13 : 9;
  camTarget.set(player.pos.x - Math.sin(player.heading) * back, player.vis.group.position.y + up, player.pos.z - Math.cos(player.heading) * back);
  camera.position.lerp(camTarget, 1 - Math.pow(0.002, dt));
  camLook.set(player.pos.x + Math.sin(player.heading) * ahead, 2, player.pos.z + Math.cos(player.heading) * ahead);
  camera.lookAt(camLook);
  if (state.shake > 0.01) {
    const s = state.shake * state.shake * 0.6;
    camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; camera.position.z += (Math.random() - 0.5) * s;
    state.shake *= Math.pow(0.02, realDt);
  }
}

// ---------------------------------------------------------------- screens
const screens = { title: $('title'), how: $('howScreen'), set: $('setScreen'), end: $('endScreen') };
function show(name) { for (const k in screens) screens[k].classList.toggle('on', k === name); }
function bestLine() {
  const b = store.get('tides-best', { wave: 0, score: 0 });
  $('best').textContent = b.score ? `Best voyage: ${b.score.toLocaleString()} pts · ${b.wave} ${b.wave === 1 ? 'wave' : 'waves'}` : '';
}
function syncPrefs() {
  document.querySelectorAll('[data-pref]').forEach((b) => { const on = !!prefs[b.dataset.pref]; b.setAttribute('aria-pressed', on); b.querySelector('i').textContent = on ? 'ON' : 'OFF'; });
}
function openSettings(paused) {
  $('setTitle').textContent = paused ? 'PAUSED' : 'SETTINGS';
  $('pauseRow').classList.toggle('hidden', !paused); $('setRow').classList.toggle('hidden', paused);
  syncPrefs(); show('set');
}
document.querySelectorAll('[data-pref]').forEach((b) => b.addEventListener('click', () => {
  const k = b.dataset.pref; prefs[k] = !prefs[k]; savePrefs(); syncPrefs();
  if (k === 'sound') { sfx.unlock(); sfx.mute(!prefs.sound); }
  sfx.click(); if (k === 'buzz') buzz(20);
}));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { sfx.click(); show('title'); }));
$('howBtn').addEventListener('click', () => { sfx.unlock(); sfx.click(); show('how'); });
$('setBtn').addEventListener('click', () => { sfx.unlock(); sfx.click(); openSettings(false); });

function fadeThen(fn) {
  const f = $('fade'); f.classList.remove('off');
  setTimeout(() => { fn(); requestAnimationFrame(() => f.classList.add('off')); }, 320);
}
function startVoyage() {
  sfx.unlock(); sfx.click(); sfx.duck(false);
  fadeThen(() => { show(null); newGame(); el.hud.classList.add('on'); el.hud.setAttribute('aria-hidden', 'false'); fitCamera(); snapCamera(); });
}
function toTitle() {
  sfx.click(); sfx.duck(false);
  fadeThen(() => { el.hud.classList.remove('on'); el.hud.setAttribute('aria-hidden', 'true'); el.banner.classList.remove('show'); titleScene(); bestLine(); show('title'); });
}
$('play').addEventListener('click', startVoyage);
$('again').addEventListener('click', startVoyage);
$('toTitle').addEventListener('click', toTitle);
$('quit').addEventListener('click', toTitle);
$('restart').addEventListener('click', startVoyage);
$('resume').addEventListener('click', () => togglePause(false));
$('pauseBtn').addEventListener('click', () => togglePause(true));
function togglePause(force) {
  const to = force ?? state.mode !== 'pause';
  if (to && state.mode === 'play') { state.mode = 'pause'; sfx.duck(true); openSettings(true); for (const k in keys) keys[k] = false; }
  else if (!to && state.mode === 'pause') { state.mode = 'play'; sfx.click(); sfx.duck(false); sfx.resume(); show(null); prev = performance.now(); }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (state.mode === 'play') togglePause(true); sfx.suspend(); }
  else if (state.mode !== 'pause') sfx.resume();
});

function endGame() {
  state.mode = 'over'; el.banner.classList.remove('show'); el.next.classList.remove('show'); el.toast.classList.remove('on');
  const old = store.get('tides-best', { wave: 0, score: 0 }), record = score > old.score;
  if (record) store.set('tides-best', { wave: waves.cleared, score });
  $('stWaves').textContent = waves.cleared; $('stSunk').textContent = run.sunk;
  $('stAcc').textContent = (run.shots ? Math.round(run.hits / run.shots * 100) : 0) + '%';
  $('stScore').textContent = score.toLocaleString();
  $('endTitle').textContent = record && score > 0 ? 'A NEW RECORD' : 'SUNK';
  $('endTitle').classList.toggle('record', record && score > 0);
  $('endNote').textContent = record && score > 0 ? `Your best voyage yet, captain.${run.bestChain > 1 ? ` Best bounty chain ×${run.bestChain}.` : ''}`
    : old.score ? `Best: ${old.score.toLocaleString()} pts over ${old.wave} ${old.wave === 1 ? 'wave' : 'waves'}.` : 'Catch the wind and try again.';
  if (record && score > 0) sfx.sting();
  el.hud.classList.remove('on');
  show('end');
}

// ---------------------------------------------------------------- loop
let prev = performance.now();
function simulate(dt, realDt) {
  state.t += dt;
  state.wind.fromRad += Math.sin(state.t * 0.05) * 0.06 * dt;
  if (state.mode === 'play') {
    controlPlayer(dt); controlEnemies(dt); separate(); stepProjectiles(dt); stepCrates(dt);
    if (player.alive) stepWaves(dt);
    if (bannerT > 0 && (bannerT -= realDt) <= 0) el.banner.classList.replace('show', 'out');
    tips.step(realDt);
    hud(realDt); worldTags();
    if (!player.alive && player.sinkT > 1.8) endGame();
  } else if (state.mode === 'title') {
    stepShip(player, Math.sin(state.t * 0.15) * 0.35, player.trim, dt);
    for (const e of enemies) stepShip(e, Math.sin(state.t * 0.1 + 1) * 0.3, e.trim, dt);
  } else if (state.mode === 'over') {
    controlEnemies(dt); stepProjectiles(dt);
  }
  animateRig(player, state.t); for (const e of enemies) if (e.alive) animateRig(e, state.t);
  stepPuffs(dt);
}
function snapCamera() { for (let i = 0; i < 60; i++) updateCamera(0.05, 0); }
function frame(now) {
  if (window.__freeze) return;        // QA hook: halt the loop for a clean screenshot
  requestAnimationFrame(frame);
  const realDt = Math.min(0.05, (now - prev) / 1000); prev = now;
  if (state.mode === 'pause') { renderer.render(scene, camera); return; }
  let dt = realDt;
  if (state.slowT > 0) { state.slowT -= realDt; dt *= 0.35; }
  simulate(dt, realDt);
  oceanUniforms.uTime.value = state.t;
  sky.position.copy(camera.position);
  updateCamera(dt, realDt);
  oceanUniforms.uCam.value.copy(camera.position);
  renderer.render(scene, camera);
}
function onResize() { fitCamera(); }
addEventListener('resize', onResize);
addEventListener('orientationchange', () => setTimeout(onResize, 250));

fitCamera();
titleScene();
bestLine();
snapCamera();
requestAnimationFrame(frame);
requestAnimationFrame(() => { window.__booted = true; $('fade').classList.add('off'); });
if (location.hash === '#qa') window.__tow = { simulate, keys, state, camera, renderer, fire, startVoyage, togglePause, get player() { return player; }, get enemies() { return enemies; }, get waves() { return waves; }, get score() { return score; }, get balls() { return projectiles; }, scene, sfx };
