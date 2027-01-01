import * as THREE from 'three';
import { WAVES, oceanHeight, setSwell } from './ocean.js';
import { wrapPi, pointOfSail, NO_GO_RAD } from './sailing.js';
import { floatPose } from './buoyancy.js';
import { stepBall, cull, hitTest } from './ballistics.js';
import { aiDecide } from './ai.js';
import { stepMotion, fireVolley, bearing, HULL, BOUNDS } from './physics.js';
import * as R from './rpg.js';
import { newBout, stepBout } from './fishing.js';
import { createSfx } from './audio.js';
import { createPort } from './port.js';

const $ = (id) => document.getElementById(id);
const TOUCH = matchMedia('(hover: none)').matches || navigator.maxTouchPoints > 0;
const clamp = THREE.MathUtils.clamp;
const rnd = (a, b) => a + Math.random() * (b - a);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ---------------------------------------------------------------- saved settings & the voyage
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked: not saved */ } },
};
const SAVE_KEY = 'tides-rpg-save';
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const prefs = Object.assign({ sound: true, music: true, shake: !REDUCED, buzz: true, taught: {} }, store.get('tides-prefs', {}));
if (typeof prefs.taught !== 'object') prefs.taught = {};
const savePrefs = () => store.set('tides-prefs', prefs);
const buzz = (p) => { if (prefs.buzz && navigator.vibrate) try { navigator.vibrate(p); } catch { /* not supported */ } };
let save = R.migrate(store.get(SAVE_KEY, null));
function persist() { if (!save) return; if (player && state.mode === 'sea' && player.alive) save.hp = Math.max(1, player.hp); store.set(SAVE_KEY, save); }
const sfx = createSfx(prefs);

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
scene.fog = new THREE.Fog(FOG, 140, 560);
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.5, 2000);
camera.position.set(0, 14, -30);

// Golden hour: a low warm sun, cool sky fill from above, sea-bounce from below.
const sun = new THREE.Vector3(0.62, 0.36, 0.52).normalize();
const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x1d4a5e, 0.85); scene.add(hemi);
const sunLight = new THREE.DirectionalLight(0xffdcae, 1.75);
sunLight.position.copy(sun).multiplyScalar(100);
scene.add(sunLight);

// ---------------------------------------------------------------- sky dome
const skyU = { top: { value: new THREE.Color(0x3a7dc2) }, hor: { value: new THREE.Color(0xf6e0bc) }, fog: { value: FOG }, sun: { value: sun } };
const sky = (() => {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 v; void main(){ v=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
    fragmentShader: `varying vec3 v; uniform vec3 top,hor,fog,sun; void main(){
      float y=v.y; vec3 c=mix(hor,top,pow(smoothstep(0.0,0.42,y),0.7));
      c=mix(fog,c,smoothstep(-0.04,0.06,y));
      float d=max(dot(normalize(v),normalize(sun)),0.0);
      c+=vec3(1.0,0.8,0.55)*pow(d,8.0)*0.22 + vec3(1.0,0.93,0.78)*pow(d,900.0)*2.5;
      gl_FragColor=vec4(c,1.0);}`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), m); mesh.frustumCulled = false; scene.add(mesh);
  return mesh;
})();

// ---------------------------------------------------------------- ocean
const uDir = WAVES.map((w) => new THREE.Vector4(w.dx, w.dz, w.amp, w.len));
const oceanUniforms = {
  uTime: { value: 0 }, uDir: { value: uDir }, uSpeed: { value: WAVES.map((w) => w.speed) },
  uCam: { value: new THREE.Vector3() }, uSun: { value: sun },
  uDeep: { value: new THREE.Color(0x0a2c46) }, uShallow: { value: new THREE.Color(0x24899c) },
  uSky: { value: new THREE.Color(0xd3dcd2) }, uFog: { value: FOG },
  uFogNear: { value: 140 }, uFogFar: { value: 560 },
  uIsl: { value: Array.from({ length: 16 }, () => new THREE.Vector3(0, 0, -1)) },
};
(() => {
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
      uniform vec3 uCam;
      void main(){ vec3 p=(modelMatrix*vec4(position,1.0)).xyz;
        // Far swells flatten out, so the horizon reads as sea and not as rows of ridges.
        p.y=H(p.xz)*(1.0-0.75*smoothstep(110.0,420.0,length(p.xz-uCam.xz))); vW=p;
        vec4 mv=viewMatrix*vec4(p,1.0); vFog=smoothstep(uFogNear,uFogFar,-mv.z);
        gl_Position=projectionMatrix*mv; }`,
    // Height, slope and foam are evaluated per pixel, so crests stay smooth however coarse the mesh.
    fragmentShader: `
      uniform float uTime; uniform vec4 uDir[4]; uniform float uSpeed[4];
      uniform vec3 uCam,uSun,uDeep,uShallow,uSky,uFog; uniform vec3 uIsl[16];
      varying vec3 vW; varying float vFog;
      void main(){
        float y=0.0, gx=0.0, gz=0.0, dist=length(uCam-vW);
        for(int i=0;i<4;i++){ float k=6.2831853/uDir[i].w; float ph=k*(uDir[i].x*vW.x+uDir[i].y*vW.z)-uSpeed[i]*k*uTime;
          // Short waves go sub-pixel far away and shimmer in bands, so their slope fades with distance.
          float lod=(1.0-0.85*smoothstep(uDir[i].w*7.0,uDir[i].w*30.0,dist))*(1.0-0.7*smoothstep(120.0,460.0,dist));
          y+=uDir[i].z*cos(ph); float a=-uDir[i].z*k*sin(ph)*lod; gx+=a*uDir[i].x; gz+=a*uDir[i].y; }
        float near=1.0-smoothstep(12.0,110.0,dist);
        vec2 q=vW.xz; float t=uTime;
        gx+=near*0.55*(0.05*cos(q.x*2.9+q.y*1.3-t*2.6)+0.035*cos(q.x*-1.7+q.y*4.1-t*3.4)+0.02*cos(q.x*6.3-q.y*2.2-t*4.4));
        gz+=near*0.55*(0.05*cos(q.y*3.1-q.x*0.9-t*2.2)+0.035*cos(q.y*-2.3+q.x*3.7-t*3.0)+0.02*cos(q.y*5.9+q.x*2.6-t*4.8));
        vec3 N=normalize(vec3(-gx,1.0,-gz)); vec3 V=normalize(uCam-vW); vec3 L=normalize(uSun);
        float fres=pow(1.0-max(dot(N,V),0.0),4.0);
        // Far off, a few off-angle ripples break up the regular pattern of the four main swells.
        float far=smoothstep(60.0,260.0,dist);
        gx+=far*0.06*(cos(q.x*0.173+q.y*0.311-t*0.9)+cos(q.x*-0.287+q.y*0.129-t*1.1));
        gz+=far*0.06*(cos(q.y*0.221-q.x*0.097-t*0.8)+cos(q.y*-0.143+q.x*0.263-t*1.2));
        // Water turns clear turquoise over the sand around each island.
        float sh=0.0;
        for(int i=0;i<16;i++){ if(uIsl[i].z<0.0) continue; float d=length(vW.xz-uIsl[i].xy)-uIsl[i].z; sh=max(sh,1.0-smoothstep(0.0,uIsl[i].z*0.55+10.0,d)); }
        vec3 col=mix(uDeep,uShallow,clamp(y*(1.0-far*0.65)*0.42+0.45,0.0,1.0));
        col=mix(col,vec3(0.25,0.72,0.70),sh*0.55);
        col*=0.72+0.4*max(dot(N,L),0.0);
        col+=uShallow*0.35*pow(max(dot(-L,V),0.0)*clamp(y*0.6+0.5,0.0,1.0),2.0);
        col=mix(col,uSky,0.05+fres*0.55+far*0.18);
        // Sun glitter: a narrow, warm path of sparkles rather than big white patches.
        vec3 Hh=normalize(L+V); float spec=pow(max(dot(N,Hh),0.0),260.0);
        float glint=0.55+0.45*sin(q.x*7.3+t*5.1)*sin(q.y*6.1-t*4.3);
        col+=vec3(1.0,0.88,0.66)*spec*(0.55+0.5*glint)*(0.45+0.55*near)*0.95;
        float foam=smoothstep(0.95,1.3,y+0.25*sin(q.x*0.9+t)*sin(q.y*0.7-t*0.8))*(0.6+0.4*sin(q.x*3.1-q.y*2.3+t*1.3))*(1.0-smoothstep(70.0,240.0,dist));   // crest foam only close by
        col=mix(col,vec3(0.92,0.96,0.98),foam*0.38+sh*0.06);
        col=mix(col,uFog,vFog); gl_FragColor=vec4(col,1.0); }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
})();

// Each sea has its own light, water and weather.
function applyTint(id) {
  const G = R.REGIONS[id], t = G.tint;
  FOG.setHex(t.fog); scene.fog.color.setHex(t.fog); scene.fog.near = t.fogNear; scene.fog.far = t.fogFar;
  oceanUniforms.uFogNear.value = t.fogNear; oceanUniforms.uFogFar.value = t.fogFar;
  oceanUniforms.uDeep.value.setHex(t.deep); oceanUniforms.uShallow.value.setHex(t.shallow);
  oceanUniforms.uSky.value.setHex(t.fog).lerp(new THREE.Color(t.hor), 0.35);
  skyU.top.value.setHex(t.sky); skyU.hor.value.setHex(t.hor);
  sunLight.color.setHex(t.sun); hemi.color.setHex(t.sky).lerp(new THREE.Color(0xffffff), 0.55);
  setSwell(G.swell); WAVES.forEach((w, i) => { uDir[i].z = w.amp * G.swell; });
  state.wind.speed = G.wind;
  tintClouds(t);
}

// ---------------------------------------------------------------- materials & little helpers
const mats = new Map();
const M = (c, o = {}) => { const k = c + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, flatShading: true, ...o })); return mats.get(k); };
let seed = 1; const srand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function rough(geo, amt) {
  // Push vertices about a little so rocks and hills look hand-made rather than machined.
  const p = geo.attributes.position, key = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
    if (!key.has(k)) key.set(k, [(srand() - 0.5) * amt, (srand() - 0.5) * amt * 0.6, (srand() - 0.5) * amt]);
    const d = key.get(k); p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  geo.computeVertexNormals(); return geo;
}
const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };

// Flags of the age: the Jolly Roger, Spain's Cross of Burgundy, and your own fisher's pennant.
const FLAGS = {
  jolly: canvasTex(64, 32, (x) => {
    x.fillStyle = '#111'; x.fillRect(0, 0, 64, 32); x.fillStyle = '#eee';
    x.beginPath(); x.arc(32, 13, 6, 0, 7); x.fill(); x.fillRect(28, 16, 8, 5);
    x.fillStyle = '#111'; x.fillRect(29, 11, 2.5, 3); x.fillRect(32.5, 11, 2.5, 3);
    x.strokeStyle = '#eee'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(20, 20); x.lineTo(44, 29); x.moveTo(44, 20); x.lineTo(20, 29); x.stroke();
  }),
  burgundy: canvasTex(64, 32, (x) => {
    x.fillStyle = '#efe8d8'; x.fillRect(0, 0, 64, 32); x.strokeStyle = '#b0242a'; x.lineWidth = 4; x.lineCap = 'round';
    x.beginPath(); x.moveTo(12, 4); x.lineTo(52, 28); x.moveTo(52, 4); x.lineTo(12, 28); x.stroke();
  }),
  kestrel: canvasTex(64, 32, (x) => {
    x.fillStyle = '#1d5a7a'; x.fillRect(0, 0, 64, 32); x.fillStyle = '#e8c37a';
    x.beginPath(); x.moveTo(14, 16); x.quadraticCurveTo(30, 5, 44, 14); x.lineTo(52, 8); x.lineTo(52, 24); x.lineTo(44, 18); x.quadraticCurveTo(30, 27, 14, 16); x.fill();
  }),
};

// ---------------------------------------------------------------- clouds: soft banks on the horizon, tinted per sea
const cloudTex = canvasTex(256, 128, (x, w, h) => {
  for (let i = 0; i < 14; i++) {
    const cx = 30 + srand() * 196, cy = 58 + srand() * 34, r = 18 + srand() * 30;
    const g = x.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.6, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
  }
  x.globalCompositeOperation = 'destination-out';
  const fade = x.createLinearGradient(0, 86, 0, 128); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
  x.fillStyle = fade; x.fillRect(0, 86, w, 42);                          // flat, soft undersides
});
const clouds = new THREE.Group(); scene.add(clouds);
for (let i = 0; i < 18; i++) {
  const m = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false, opacity: 0.55 + srand() * 0.3 });
  const sp = new THREE.Sprite(m), a = (i / 18) * Math.PI * 2 + srand() * 0.3, r = 640 + srand() * 140;
  sp.position.set(Math.sin(a) * r, 38 + srand() * 80, Math.cos(a) * r); sp.scale.set(230 + srand() * 180, 70 + srand() * 50, 1);
  sp.userData.shade = srand(); clouds.add(sp);
}
function tintClouds(t) {
  const lit = new THREE.Color(t.hor).lerp(new THREE.Color(0xffffff), 0.55), shade = new THREE.Color(t.fog).lerp(new THREE.Color(t.sky), 0.35);
  for (const c of clouds.children) c.material.color.copy(lit).lerp(shade, c.userData.shade * 0.6);
}

// ---------------------------------------------------------------- ships
// Sailcloth: seams between the bolts of canvas, reef points, and on the Kestrel an old patch.
function drawSail(x, w, h, patched) {
  x.fillStyle = '#f4ede0'; x.fillRect(0, 0, w, h);
  const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(0,0,0,.14)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.14)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(60,40,20,.28)'; x.lineWidth = 1.5;
  for (let i = 1; i < 7; i++) { x.beginPath(); x.moveTo(i * w / 7, 0); x.lineTo(i * w / 7, h); x.stroke(); }
  x.strokeStyle = 'rgba(60,40,20,.35)'; x.lineWidth = 2;
  for (const f of [0.22, 0.34]) { x.beginPath(); x.moveTo(0, f * h); x.lineTo(w, f * h); x.stroke(); for (let i = 0; i < 10; i++) x.fillRect(w * (i + 0.5) / 10 - 1, f * h + 2, 2, 5); }
  x.strokeStyle = 'rgba(60,40,20,.5)'; x.lineWidth = 4; x.strokeRect(2, 2, w - 4, h - 4);
  if (patched) { x.fillStyle = 'rgba(190,160,110,.9)'; x.fillRect(w * 0.58, h * 0.55, w * 0.18, h * 0.16); x.strokeStyle = 'rgba(60,40,20,.55)'; x.setLineDash([3, 3]); x.lineWidth = 1.5; x.strokeRect(w * 0.58, h * 0.55, w * 0.18, h * 0.16); x.setLineDash([]); }
}
const sailTex = canvasTex(128, 128, (x, w, h) => drawSail(x, w, h, false));
const sailTexPatched = canvasTex(128, 128, (x, w, h) => drawSail(x, w, h, true));

// A real hull shape: stations along the length, each a rounded section, with sheer rising fore and aft,
// a pointed bow and a flat transom. Low-poly and flat-shaded to match the rest of the world.
function hullGeo(L, B) {
  const N = 16, zs = [], U = [[1, 0], [0.98, 0.3], [0.86, 0.6], [0.55, 0.86], [0, 1]];
  for (let i = 0; i <= N; i++) zs.push(-0.42 * L + (i / N) * 1.08 * L);
  const half = (z) => { const s = (z + 0.42 * L) / (1.08 * L); return B / 2 * (s < 0.55 ? 0.8 + 0.2 * Math.sin((s / 0.55) * Math.PI / 2) : Math.max(0.03, Math.cos(((s - 0.55) / 0.45) * Math.PI / 2) ** 0.8)); };
  const top = (z) => { const s = (z + 0.42 * L) / (1.08 * L); return 0.6 + 0.45 * (2 * s - 0.9) ** 2 + (s > 0.85 ? (s - 0.85) * 2.2 : 0); };
  const bot = (z) => { const s = (z + 0.42 * L) / (1.08 * L); return -0.95 + (s > 0.7 ? ((s - 0.7) / 0.3) ** 2 * 1.1 : 0) + (s < 0.06 ? (0.06 - s) * 3 : 0); };
  const pos = [], idx = [], wale = [], widx = [], deck = [], didx = [];
  const ring = U.length * 2 - 1;
  for (const z of zs) {
    const w = half(z), t = top(z), b = bot(z);
    const pts = U.map(([fx, fy]) => [w * fx, t + (b - t) * fy]);
    for (let k = 0; k < U.length; k++) pos.push(-pts[k][0], pts[k][1], z);
    for (let k = U.length - 2; k >= 0; k--) pos.push(pts[k][0], pts[k][1], z);
    const wy0 = t - 0.2, wy1 = t - 0.42;
    wale.push(-w * 1.03, wy0, z, -w * 1.03, wy1, z, w * 1.03, wy0, z, w * 1.03, wy1, z);
    deck.push(-w * 0.94, t - 0.08, z, w * 0.94, t - 0.08, z);
  }
  for (let i = 0; i < N; i++) {
    for (let k = 0; k < ring - 1; k++) { const a = i * ring + k, c = a + ring; idx.push(a, c, a + 1, a + 1, c, c + 1); }
    const a = i * 4, c = a + 4;
    widx.push(a, c, a + 1, a + 1, c, c + 1, a + 2, a + 3, c + 2, a + 3, c + 3, c + 2);
    const d = i * 2, e = d + 2; didx.push(d, d + 1, e, d + 1, e + 1, e);
  }
  // Transom: close the stern.
  for (let k = 1; k < ring - 1; k++) idx.push(0, k + 1, k);
  const mk = (p, ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  const geos = { hull: mk(pos, idx), wale: mk(wale, widx), deck: mk(deck, didx) };
  geos.hull = geos.hull.toNonIndexed(); geos.hull.computeVertexNormals();
  return geos;
}

const MASTS = { 1: [[0.08, 5.6]], 2: [[0.22, 5.4], [-0.14, 4.6]], 3: [[0.3, 5.6], [0.02, 6.0], [-0.26, 4.6]] };
function makeShip(spec) {
  const g = new THREE.Group();
  const L = HULL.len, B = HULL.beam, H = 1.5;
  const hullMat = new THREE.MeshStandardMaterial({ color: spec.hull, roughness: 0.78, flatShading: true, emissive: 0x000000, side: THREE.DoubleSide });
  const bandMat = M(spec.band, { side: THREE.DoubleSide }), deckMat = M(0x7a5530, { roughness: 0.9, side: THREE.DoubleSide });
  const sailMat = new THREE.MeshStandardMaterial({ map: spec.player ? sailTexPatched : sailTex, color: spec.sail, emissive: spec.sail, emissiveIntensity: 0.22, emissiveMap: spec.player ? sailTexPatched : sailTex, roughness: 0.95, side: THREE.DoubleSide, flatShading: true });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const lh = hullGeo(L, B);
  add(lh.hull, hullMat, 0, 0, 0); add(lh.wale, bandMat, 0, 0, 0); add(lh.deck, deckMat, 0, 0, 0);
  add(new THREE.BoxGeometry(B * 0.74, spec.player ? 0.6 : 0.9, L * 0.18), hullMat, 0, spec.player ? 0.95 : 1.1, -L * 0.3);
  add(new THREE.BoxGeometry(B * 0.78, 0.12, L * 0.2), bandMat, 0, spec.player ? 1.27 : 1.57, -L * 0.3);
  const sprit = add(new THREE.CylinderGeometry(0.06, 0.09, 3.2, 5), deckMat, 0, 0.9, L * 0.66);
  sprit.rotation.x = Math.PI / 2 - 0.35;
  if (spec.player) {
    // A working boat: barrels, a heap of net and a lantern on the stern.
    for (const [x, z] of [[-0.6, -0.9], [0.6, -0.9], [-0.6, -1.6]]) add(new THREE.CylinderGeometry(0.32, 0.32, 0.6, 8), M(0x8a5a2c), x, 0.98, z);
    add(rough(new THREE.DodecahedronGeometry(0.75, 0), 0.25), M(0xb8a27a, { roughness: 1 }), 0.3, 0.85, 1.1).scale.set(1.2, 0.45, 1);
    add(new THREE.SphereGeometry(0.16, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd27a }), 0, 1.7, -L * 0.4);
  }
  const sails = [];
  const masts = MASTS[spec.masts] || MASTS[1];
  for (const [zf, h] of masts) {
    const mz = L * zf;
    add(new THREE.CylinderGeometry(0.1, 0.13, h, 6), deckMat, 0, h / 2 + 0.2, mz);
    add(new THREE.CylinderGeometry(0.05, 0.05, B * 1.35, 4), deckMat, 0, h * 0.86, mz).rotation.z = Math.PI / 2;
    const sg = new THREE.PlaneGeometry(B * (spec.masts === 1 ? 1.5 : 1.25), spec.masts === 1 ? 3.6 : 3.0, 8, 4);
    sg.translate(0, spec.masts === 1 ? -1.8 : -1.5, 0);
    const sail = new THREE.Mesh(sg, sailMat.clone());
    sail.position.set(0, h * 0.86, mz); g.add(sail);
    sail.userData.base = Float32Array.from(sg.attributes.position.array);
    sails.push(sail);
  }
  if (spec.player) {
    // Jib: a triangle from the bowsprit tip to the masthead.
    const top = masts[0][1] * 0.95, tip = L * 0.66 + 1.4;
    const jg = new THREE.BufferGeometry(); jg.setAttribute('position', new THREE.Float32BufferAttribute([0, top, L * masts[0][0] + 0.3, 0, 1.6, tip, 0, 1.0, L * masts[0][0] + 0.6], 3)); jg.computeVertexNormals();
    g.add(new THREE.Mesh(jg, sailMat));
  }
  const flagGeo = new THREE.PlaneGeometry(1.3, 0.65, 6, 1); flagGeo.translate(-0.65, 0, 0);
  const mh = masts[0][1];
  const flag = add(flagGeo, new THREE.MeshBasicMaterial({ map: FLAGS[spec.flag], side: THREE.DoubleSide }), 0, mh + 0.45, L * masts[0][0]);
  flag.userData.base = Float32Array.from(flagGeo.attributes.position.array);
  g.scale.setScalar(spec.scale);
  return { group: g, hullMat, sails, flag };
}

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
  f.rotation.y = wrapPi(state.wind.fromRad - s.heading) - Math.PI / 2;
}

// Wind streaks: faint lines skimming the water downwind, so you can feel where the wind is going.
const streakTex = canvasTex(64, 8, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 3, w, 2); });
const streaks = [];
for (let i = 0; i < 14; i++) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: streakTex, transparent: true, depthWrite: false, opacity: 0, fog: true }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 2; m.userData = { life: -srand() * 3, len: 3 + srand() * 5 }; scene.add(m); streaks.push(m);
}
function stepStreaks(dt, cx, cz) {
  const w = state.wind, dx = Math.sin(w.fromRad + Math.PI), dz = Math.cos(w.fromRad + Math.PI), sp = w.speed * 2.2;
  for (const m of streaks) {
    const u = m.userData; u.life += dt;
    if (u.life > 2.6 || u.life < 0 && !m.visible) {
      if (u.life > 2.6) u.life = 0;
      m.position.set(cx + rnd(-38, 38), 0, cz + rnd(-30, 34)); m.rotation.z = -Math.atan2(dz, dx); m.scale.set(u.len, 0.35, 1);
    }
    if (u.life < 0) { m.visible = false; continue; }
    m.visible = true; m.position.x += dx * sp * dt; m.position.z += dz * sp * dt;
    m.position.y = oceanHeight(m.position.x, m.position.z, state.t) + 0.12;
    m.material.opacity = Math.sin(Math.min(1, u.life / 2.6) * Math.PI) * 0.22 * clamp(w.speed / 3.5, 0.5, 1.2);
  }
}

// Foam where the hull meets the water, and a wake that trails and spreads behind it.
const foamTex = canvasTex(64, 128, (x, w, h) => {
  const g = x.createRadialGradient(32, 64, 6, 32, 64, 32);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,.15)'); g.addColorStop(0.8, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.save(); x.scale(1, 2); x.fillStyle = g; x.fillRect(0, 0, 64, 64); x.restore();
});
const WAKE_N = 34, WAKE_LIFE = 3.4;
const wakeMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { uT: { value: 0 } },
  vertexShader: 'attribute float aAge; attribute float aSide; varying float vAge; varying float vSide; varying vec2 vW; void main(){ vAge=aAge; vSide=aSide; vW=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
  fragmentShader: `varying float vAge; varying float vSide; varying vec2 vW; uniform float uT;
    void main(){ float edge=pow(abs(vSide),4.0)*(1.0-smoothstep(0.9,1.0,abs(vSide))*0.6); float centre=(1.0-abs(vSide))*0.18;
      float churn=0.55+0.45*sin(vW.x*1.3+uT*2.0)*sin(vW.y*1.7-uT*1.6);
      float a=(edge*0.9+centre*churn)*pow(1.0-vAge,1.6)*smoothstep(0.0,0.08,vAge)*0.34;
      gl_FragColor=vec4(0.93,0.97,1.0,a); }`,
});
function makeWake() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(WAKE_N * 2 * 3), 3));
  geo.setAttribute('aAge', new THREE.BufferAttribute(new Float32Array(WAKE_N * 2).fill(1), 1));
  geo.setAttribute('aSide', new THREE.BufferAttribute(Float32Array.from({ length: WAKE_N * 2 }, (_, i) => (i % 2 ? 1 : -1)), 1));
  const idx = []; for (let i = 0; i < WAKE_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setIndex(idx);
  const m = new THREE.Mesh(geo, wakeMat); m.frustumCulled = false; m.renderOrder = 1; scene.add(m);
  return { mesh: m, pts: [], acc: 0 };
}
function stepWake(s, dt) {
  const w = s.wake; if (!w) return;
  const sc = s.stats.scale, fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  if ((w.acc += dt) > 0.1 && s.alive) {
    w.acc = 0;
    // A jump (a new voyage, a tow home) starts a fresh wake instead of stretching one across the sea.
    const last = w.pts[0];
    if (last && Math.hypot(last.x - s.pos.x, last.z - s.pos.z) > 14 * sc) w.pts.length = 0;
    if (s.speed > 0.5) w.pts.unshift({ x: s.pos.x - fx * 3.0 * sc, z: s.pos.z - fz * 3.0 * sc, t: state.t, k: clamp(s.speed / 4.5, 0.25, 1) * sc });
  }
  while (w.pts.length && (state.t - w.pts[w.pts.length - 1].t > WAKE_LIFE || w.pts.length > WAKE_N)) w.pts.pop();
  const pos = w.mesh.geometry.attributes.position, age = w.mesh.geometry.attributes.aAge, n = w.pts.length;
  for (let i = 0; i < WAKE_N; i++) {
    const p = w.pts[Math.min(i, n - 1)];
    if (!p) { age.setX(i * 2, 1); age.setX(i * 2 + 1, 1); continue; }
    const q = w.pts[Math.min(i + 1, n - 1)], r0 = w.pts[Math.min(Math.max(i - 1, 0), n - 1)];
    let dx = r0.x - q.x, dz = r0.z - q.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    const a = i < n ? (state.t - p.t) / WAKE_LIFE : 1, half = (0.6 + a * 3.2) * p.k;
    const y = oceanHeight(p.x, p.z, state.t) + 0.07;
    pos.setXYZ(i * 2, p.x - dz * half, y, p.z + dx * half); pos.setXYZ(i * 2 + 1, p.x + dz * half, y, p.z - dx * half);
    age.setX(i * 2, a); age.setX(i * 2 + 1, a);
  }
  pos.needsUpdate = true; age.needsUpdate = true;
}

class Ship {
  constructor(kind, x, z, heading) {
    this.kind = kind; this.isPlayer = kind === 'player';
    if (this.isPlayer) {
      const st = R.boatStats(save);
      this.stats = { ...st, hp: st.hp };
      this.info = { name: 'The Kestrel' };
      this.vis = makeShip({ player: true, hull: 0x5a3b22, band: 0x2f6f8f, sail: 0xa4553a, masts: st.masts, flag: 'kestrel', scale: st.scale });
      this.maxhp = st.hp; this.hp = clamp(save.hp, 1, st.hp);
    } else {
      const F = R.FOES[kind], k = R.foeScale(state.region);
      this.info = F;
      this.stats = { hp: F.hp * k, speed: F.speed, scale: F.scale, reload: F.reload, volley: F.volley, dmg: F.dmg * (0.85 + 0.15 * k), turn: 1 };
      this.vis = makeShip({ hull: F.hull, band: F.flag === 'burgundy' ? 0xc9a25a : 0x5a1e1a, sail: F.sail, masts: F.masts, flag: F.flag, scale: F.scale });
      this.maxhp = this.stats.hp; this.hp = this.maxhp;
      this.mode = 'patrol'; this.way = null; this.warned = false;
    }
    scene.add(this.vis.group);
    const foam = new THREE.Mesh(new THREE.PlaneGeometry(HULL.beam * 2.1, HULL.len * 1.5), new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, depthWrite: false, opacity: 0.5 }));
    foam.rotation.x = -Math.PI / 2; foam.renderOrder = 1; this.foam = new THREE.Group(); this.foam.add(foam); this.foam.scale.setScalar(this.stats.scale); scene.add(this.foam);
    this.wake = makeWake(); this.heel = 0;
    this.pos = { x, z }; this.heading = heading; this.vel = { x: 0, z: 0 };
    this.trim = 1; this.reloadPort = 0; this.reloadStbd = 0; this.alive = true; this.sinkT = 0; this.flashT = 0; this.y = 0; this.fireT = 0;
  }
  get speed() { return Math.hypot(this.vel.x, this.vel.z); }
  get r() { return 3.2 * this.stats.scale; }
}

// ---------------------------------------------------------------- state
const state = { mode: 'title', t: 0, seaT: 0, wind: { fromRad: Math.PI * 0.6, speed: 3.4 }, slowT: 0, shake: 0, menuA: 0, region: 'shallows', saveT: 0 };
let player = null, foes = [], projectiles = [], puffs = [], chests = [], shoals = [];
let fishing = null, pirateT = 0, bossState = null, legendDone = false;

// ---------------------------------------------------------------- the chart: islands and the harbour
let world = null, isles = [], foams = [];
const surfTex = canvasTex(256, 16, (x, w, h) => {
  // Broken white surf: brighter at the shore edge, frayed toward the sea.
  for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(255,255,255,${0.25 + srand() * 0.6})`; x.fillRect(srand() * w, srand() * h * 0.6, 4 + srand() * 18, 1 + srand() * 3); }
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
});
surfTex.wrapS = THREE.RepeatWrapping;
function surfRing(r0, r1) {
  // Polar texture coordinates, so the surf runs around the shore instead of across it.
  const g = new THREE.RingGeometry(r0, r1, 48, 1), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); uv.setXY(i, (Math.atan2(y, x) / (Math.PI * 2) + 0.5) * Math.round(r0 / 3), (Math.hypot(x, y) - r0) / (r1 - r0)); }
  return g;
}
function island(x, z, r, kind) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const sand = { green: 0xdcc78f, palm: 0xe9d7a2, reef: 0xc98a72, pine: 0x8d8778, rock: 0x8a857a, black: 0x2e2a30 }[kind];
  const add = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); g.add(m); return m; };
  if (kind === 'reef') {
    for (let i = 0; i < 6; i++) { const a = srand() * 6.3, d = srand() * r * 0.8; add(rough(new THREE.DodecahedronGeometry(1.2 + srand() * 1.8, 0), 0.8), M(i % 2 ? 0xc98a72 : 0xa86e62), Math.cos(a) * d, 0.2, Math.sin(a) * d).scale.y = 0.5; }
    const foam = add(new THREE.RingGeometry(r * 0.7, r * 1.15, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32, depthWrite: false }), 0, 0.35, 0);
    foam.rotation.x = -Math.PI / 2; foam.userData.foam = true;
  } else {
    add(rough(new THREE.CylinderGeometry(r * 0.92, r * 1.1, 2.4, 16, 1), r * 0.08), M(sand), 0, -0.4, 0);
    const hill = { green: 0x5f8a3e, palm: 0x6f9a44, pine: 0x56705a, rock: 0x77746c, black: 0x24212a }[kind];
    const hh = kind === 'rock' || kind === 'black' ? r * 0.75 : r * 0.55;
    add(rough(new THREE.ConeGeometry(r * 0.78, hh, 11, 3), r * 0.12), M(hill), 0, hh / 2 + 0.2, 0);
    const surf = add(surfRing(r * 1.02, r * 1.32), new THREE.MeshBasicMaterial({ map: surfTex, color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false }), 0, 0.32, 0);
    surf.rotation.x = -Math.PI / 2; surf.userData.foam = true;
    for (let i = 0; i < 4; i++) { const a = srand() * 6.3; add(rough(new THREE.DodecahedronGeometry(1 + srand() * r * 0.08, 0), 0.6), M(kind === 'black' ? 0x1b181e : 0x8d8878), Math.cos(a) * r * 0.9, 0.5, Math.sin(a) * r * 0.9); }
    if (kind === 'palm') for (let i = 0; i < 6; i++) { const a = srand() * 6.3, d = r * (0.55 + srand() * 0.3); palm(g, Math.cos(a) * d, Math.sin(a) * d); }
    if (kind === 'pine' || kind === 'green') for (let i = 0; i < (kind === 'pine' ? 9 : 5); i++) { const a = srand() * 6.3, d = r * (0.2 + srand() * 0.45); pine(g, Math.cos(a) * d, Math.sin(a) * d, hh * (1 - d / r) * 0.9, kind === 'pine' ? 0x2f4a36 : 0x3f6a34); }
  }
  return g;
}
function palm(g, x, z) {
  const t = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 6, 5), M(0x8b6a44)); t.position.set(x, 3.6, z); t.rotation.z = (srand() - 0.5) * 0.4; g.add(t);
  for (let i = 0; i < 5; i++) {
    const l = new THREE.Mesh(new THREE.ConeGeometry(0.7, 3.6, 3), M(0x3f8a3a)); l.position.set(x, 6.6, z);
    l.rotation.set(1.2, i * 1.26, 0); l.translateY(1.6); g.add(l);
  }
}
function pine(g, x, z, y, c) {
  for (let i = 0; i < 2; i++) { const p = new THREE.Mesh(new THREE.ConeGeometry(1.6 - i * 0.5, 3, 6), M(c)); p.position.set(x, y + 1.6 + i * 1.4, z); g.add(p); }
}
function town(id) {
  const g = new THREE.Group(); g.position.set(R.PORT_AT.x, 0, R.PORT_AT.z);
  const style = {
    shallows: { land: 0x6f8a52, wall: 0xd8d2c4, roof: 0x8a4a3a, cliff: 0x5f7a4a },
    reach: { land: 0x7aa04c, wall: 0xf3ece0, roof: 0xc2643e, cliff: 0x6f9a44 },
    northgale: { land: 0x56705a, wall: 0x9ea3a6, roof: 0x3a4248, cliff: 0x6a6c68 },
    deep: { land: 0x2e2f33, wall: 0x6d5a4a, roof: 0x2a2026, cliff: 0x1f1c22 },
  }[id];
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  add(rough(new THREE.CylinderGeometry(62, 70, 3, 28, 1), 3), M(style.land), 0, -0.2, 0);
  add(rough(new THREE.CylinderGeometry(62.5, 63, 1, 28, 1, true), 1), M(0xd9c48f), 0, 0.7, 0);
  add(rough(new THREE.ConeGeometry(60, 30, 14, 4), 7), M(style.cliff), 0, 14, -30);
  add(rough(new THREE.ConeGeometry(36, 20, 12, 3), 5), M(style.land), -34, 9, -4);
  add(rough(new THREE.ConeGeometry(30, 16, 12, 3), 5), M(style.land), 38, 7, -8);
  // the pier, with the Kestrel's berth at its end
  const pierLen = 30, pz = 60 + pierLen / 2 - 2;
  add(new THREE.BoxGeometry(5, 0.5, pierLen), M(0x8b6a44), 0, 1.1, pz);
  for (let i = 0; i < 6; i++) for (const sx of [-2.3, 2.3]) add(new THREE.CylinderGeometry(0.22, 0.22, 3, 5), M(0x5a4030), sx, -0.2, 60 + i * 5.5);
  // houses along the quay
  for (let i = 0; i < 9; i++) {
    const x = -44 + i * 11 + (srand() - 0.5) * 3, z = 48 - Math.abs(x) * 0.18 + (srand() - 0.5) * 4, w = 5 + srand() * 3, h = 3.5 + srand() * 3;
    if (Math.abs(x) < 5) continue;
    add(new THREE.BoxGeometry(w, h, 5), M(style.wall), x, h / 2 + 1, z);
    const roof = add(new THREE.ConeGeometry(w * 0.78, 2.6, 4), M(style.roof), x, h + 2.3, z); roof.rotation.y = Math.PI / 4; roof.scale.z = 0.75;
    add(new THREE.BoxGeometry(0.9, 1.1, 0.1), new THREE.MeshBasicMaterial({ color: 0xffc66a }), x + 1, h * 0.55 + 1, z + 2.55);
  }
  if (id === 'reach') for (let i = 0; i < 8; i++) palm(g, -50 + i * 14 + srand() * 4, 38 + srand() * 6);
  if (id === 'northgale') { for (const x of [-30, 30]) { add(new THREE.BoxGeometry(22, 6, 6), M(0x8d9094), x, 4, 30); add(new THREE.BoxGeometry(6, 9, 6), M(0x7d8084), x + (x < 0 ? -11 : 11), 5.5, 30); } }
  if (id === 'deep') for (let i = 0; i < 5; i++) add(new THREE.SphereGeometry(0.35, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff9a4a }), -20 + i * 10, 3.4, 56);
  // lighthouse
  const lh = add(new THREE.CylinderGeometry(2, 2.8, 14, 10), M(0xf0ece4), 42, 8, 50);
  add(new THREE.CylinderGeometry(2.05, 2.5, 2.2, 10), M(0xb8403a), 42, 6, 50); lh.userData.lh = true;
  add(new THREE.CylinderGeometry(1.6, 1.6, 2, 8), new THREE.MeshBasicMaterial({ color: 0xffe3a0 }), 42, 16, 50);
  add(new THREE.ConeGeometry(2.4, 2, 8), M(0x3a2a22), 42, 18, 50);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: 0xffd58a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
  glow.position.set(42, 16, 50); glow.scale.setScalar(12); g.add(glow);
  return g;
}
function buildRegion(id) {
  if (world) { scene.remove(world); world = null; }
  seed = 11 + R.REGION_ORDER.indexOf(id) * 97;
  state.region = id; applyTint(id);
  world = new THREE.Group();
  isles = R.REGIONS[id].isles.map(([x, z, r, kind]) => ({ x, z, r, kind }));
  for (const s of isles) world.add(island(s.x, s.z, s.r, s.kind));
  world.add(town(id));
  isles.push({ x: R.PORT_AT.x, z: R.PORT_AT.z, r: 64, kind: 'port' });
  oceanUniforms.uIsl.value.forEach((v, i) => { const il = isles[i]; if (il && il.kind !== 'port') v.set(il.x, il.z, il.r); else if (il) v.set(il.x, il.z, 40); else v.set(0, 0, -1); });
  foams = []; world.traverse((o) => { if (o.userData.foam) foams.push(o); });
  scene.add(world);
}
function freeWater(x, z, pad) {
  if (Math.abs(x) > BOUNDS - 30 || Math.abs(z) > BOUNDS - 30) return false;
  return isles.every((s) => Math.hypot(x - s.x, z - s.z) > s.r + pad);
}

// ---------------------------------------------------------------- VFX
const puffTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
const MAX_PUFFS = TOUCH ? 220 : 360;
const spritePool = [];
function takeSprite() {
  const sp = spritePool.pop();
  if (sp) { sp.visible = true; return sp; }
  const n = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false })); scene.add(n); return n;
}
function puff(x, y, z, col, n, spd, grow, opts = {}) {
  for (let i = 0; i < n && puffs.length < MAX_PUFFS; i++) {
    const sp = takeSprite(), mat = sp.material;
    mat.color.setHex(col); mat.blending = opts.add ? THREE.AdditiveBlending : THREE.NormalBlending;
    sp.position.set(x, y, z); sp.scale.setScalar(opts.size || 0.6);
    puffs.push({ sp, life: 1, alpha: opts.alpha ?? 1, fade: opts.fade || 0.9, vel: { x: (Math.random() - 0.5) * spd + (opts.vx || 0), y: Math.random() * spd * 0.7 + (opts.rise ?? 0.3), z: (Math.random() - 0.5) * spd + (opts.vz || 0) }, grow });
  }
}
function stepPuffs(dt) {
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i]; p.life -= dt * p.fade;
    p.sp.position.x += p.vel.x * dt; p.sp.position.y += p.vel.y * dt; p.sp.position.z += p.vel.z * dt;
    p.sp.scale.addScalar(p.grow * dt); p.sp.material.opacity = Math.max(0, p.life) * p.alpha;
    if (p.life <= 0) { p.sp.visible = false; spritePool.push(p.sp); puffs.splice(i, 1); }
  }
}

// Gun-arc wedges on the water either side of the player: brighten when a broadside would bear.
const GUN_ARC = 0.45, WEDGE_R = 62;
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
        float line=(1.0-smoothstep(0.0,0.05,edge))*(1.0-0.85*smoothstep(uR*0.25,uR*0.9,r));   // edges fade out with range
        float rim=1.0-smoothstep(0.0,1.6,uR-r);
        float ticks=(1.0-smoothstep(0.0,0.5,abs(r-uR*0.5)))*0.5;
        float fill=0.3*(1.0-r/uR);
        float fade=smoothstep(6.0,12.0,r);
        gl_FragColor=vec4(uColor, uOpacity*fade*clamp(max(max(line,rim),ticks)+fill,0.0,1.0)); }`,
  });
  const m = new THREE.Mesh(geo, mat); m.renderOrder = 2; return m;
}
const arcs = new THREE.Group();
const wedge = { stbd: makeWedge(0), port: makeWedge(Math.PI) };
arcs.add(wedge.stbd, wedge.port); arcs.visible = false; scene.add(arcs);

// ---------------------------------------------------------------- shoals: ripples, gulls and leaping fish
const shoalMat = (gold) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { uT: { value: 0 }, uCol: { value: new THREE.Color(gold ? 0xffd36a : 0xdff6ff) }, uA: { value: 1 } },
  vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
  fragmentShader: `varying vec2 vP; uniform float uT, uA; uniform vec3 uCol;
    void main(){ float r=length(vP)/14.0; if(r>1.0) discard;
      float rings=pow(max(0.0,sin(r*26.0-uT*3.0)),10.0)*(1.0-r);
      float glint=pow(max(0.0,sin(vP.x*1.7+uT*2.1)*sin(vP.y*1.9-uT*1.6)),12.0);
      float boil=pow(max(0.0,sin(vP.x*0.9+uT*1.3+sin(vP.y*0.7))*sin(vP.y*1.1-uT*1.1)),3.0);
      float edge=smoothstep(1.0,0.7,r);
      vec3 col=mix(vec3(0.02,0.1,0.16),uCol,clamp(rings*1.4+glint+boil*0.5,0.0,1.0));
      float a=(0.28*(1.0-r*r)+rings*0.75+glint*0.8+boil*0.25)*edge*uA;
      gl_FragColor=vec4(col,clamp(a,0.0,0.92)); }`,
});
const gullGeo = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.18, -0.7, 0.22, 0, 0, 0, -0.18, 0, 0, 0.18, 0.7, 0.22, 0, 0, 0, -0.18], 3)); g.computeVertexNormals(); return g; })();
const fishGeo = (() => { const g = new THREE.SphereGeometry(0.35, 8, 5); g.scale(0.5, 0.6, 1.6); return g; })();
function spawnShoal(legend = false) {
  let x = 0, z = 0;
  for (let i = 0; i < 40; i++) {
    x = rnd(-250, 250); z = rnd(-250, 250);
    if (freeWater(x, z, 22) && Math.hypot(x - R.DOCK_AT.x, z - R.DOCK_AT.z) > 70 && (!player || Math.hypot(x - player.pos.x, z - player.pos.z) > 45)
      && shoals.every((s) => Math.hypot(x - s.x, z - s.z) > 60)) break;
  }
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const disk = new THREE.Mesh(new THREE.CircleGeometry(14, 32), shoalMat(legend)); disk.rotation.x = -Math.PI / 2; disk.renderOrder = 1; g.add(disk);
  const gulls = [];
  for (let i = 0; i < (legend ? 7 : 5); i++) {
    const m = new THREE.Mesh(gullGeo, new THREE.MeshBasicMaterial({ color: legend ? 0xffd36a : 0xf4f4f0, side: THREE.DoubleSide }));
    m.userData = { a: srand() * 6.3, r: 6 + srand() * 8, h: 14 + srand() * 7, s: 0.5 + srand() * 0.5 }; g.add(m); gulls.push(m);
  }
  const jump = new THREE.Mesh(fishGeo, M(legend ? 0xffd36a : 0xb9c8d4, { roughness: 0.4, metalness: 0.3 })); jump.visible = false; g.add(jump);
  scene.add(g);
  const s = { x, z, n: legend ? 1 : 3 + Math.floor(rnd(0, 3)), legend, g, disk, gulls, jump, jumpT: rnd(1, 4), fade: 1, gone: false };
  shoals.push(s); return s;
}
function stepShoals(dt) {
  for (let i = shoals.length - 1; i >= 0; i--) {
    const s = shoals[i];
    s.disk.material.uniforms.uT.value = state.t;
    s.disk.position.y = oceanHeight(s.x, s.z, state.t) + 0.25;
    if (s.n <= 0 && !(fishing && fishing.shoal === s)) s.fade -= dt * 0.5;
    s.disk.material.uniforms.uA.value = Math.max(0, s.fade);
    for (const m of s.gulls) {
      const u = m.userData; u.a += dt * u.s;
      m.position.set(Math.cos(u.a) * u.r, u.h + Math.sin(state.t * 0.7 + u.r) * 0.8, Math.sin(u.a) * u.r);
      m.rotation.set(0, -u.a, Math.sin(state.t * 9 + u.r) * 0.35);
      m.visible = s.fade > 0.2;
    }
    if ((s.jumpT -= dt) <= 0 && s.n > 0) {
      s.jumpT = rnd(1.2, 3.5); s.jump.userData = { t: 0, a: srand() * 6.3, d: srand() * 9 }; s.jump.visible = true;
      if (Math.random() < 0.3 && player && dist(player.pos, s) < 60) sfx.gull();
    }
    if (s.jump.visible) {
      const u = s.jump.userData; u.t += dt;
      const k = u.t / 0.8, x = Math.cos(u.a) * u.d + Math.cos(u.a + 1.57) * (k - 0.5) * 3, z = Math.sin(u.a) * u.d + Math.sin(u.a + 1.57) * (k - 0.5) * 3;
      const sea = oceanHeight(s.x + x, s.z + z, state.t);
      s.jump.position.set(x, sea + Math.sin(k * Math.PI) * 1.8 - 0.2, z); s.jump.rotation.set(-Math.cos(k * Math.PI) * 0.9, u.a + 1.57, 0);
      if (k >= 1) { s.jump.visible = false; puff(s.x + x, sea + 0.2, s.z + z, 0xeaf6ff, 3, 0.8, 1.2, { rise: 1.2, fade: 1.6 }); }
    }
    if (s.fade <= 0) {
      scene.remove(s.g); s.g.traverse((o) => { if (o.material && o.material.isShaderMaterial) o.material.dispose(); });
      if (s.tag) s.tag.remove(); shoals.splice(i, 1);
      if (!s.legend) setTimeout(() => { if (state.mode === 'sea' || state.mode === 'pause') spawnShoal(); }, 6000);
    }
  }
}

// Chests of coin left by sunk pirates.
const chestMat = M(0x7a4a22, { emissive: 0x2a1404 }), chestBand = M(0xe8c37a, { emissive: 0x5a4010, roughness: 0.4, metalness: 0.5 });
function dropChest(x, z, gold) {
  const mesh = new THREE.Group();
  mesh.add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 1.0), chestMat));
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.5, 8, 1, false, 0, Math.PI), chestMat); lid.rotation.z = Math.PI / 2; lid.position.y = 0.45; mesh.add(lid);
  mesh.add(new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.16, 1.06), chestBand));
  mesh.position.set(x, 0, z); scene.add(mesh);
  chests.push({ mesh, x, z, gold, life: 40, spin: Math.random() * 6 });
}
function stepChests(dt) {
  for (let i = chests.length - 1; i >= 0; i--) {
    const c = chests[i]; c.life -= dt; c.spin += dt;
    c.mesh.position.y = oceanHeight(c.x, c.z, state.t) + 0.3;
    c.mesh.rotation.set(Math.sin(c.spin * 1.3) * 0.2, c.spin * 0.6, Math.cos(c.spin) * 0.2);
    c.mesh.visible = c.life > 6 || Math.floor(c.life * 6) % 2 === 0;
    if (Math.random() < 0.08) puff(c.x, c.mesh.position.y + 0.8, c.z, 0xffd36a, 1, 0.4, 0.8, { add: true, fade: 1.5, rise: 0.8, size: 0.4 });
    const near = player.alive && dist(player.pos, c) < 6 * player.stats.scale;
    if (near) {
      save.gold += c.gold; save.stats.earned += c.gold;
      const heal = Math.min(10, player.maxhp - player.hp); player.hp += heal;
      floatText(`+${c.gold} doubloons${heal > 1 ? ` · +${Math.round(heal)} hull` : ''}`, c.x, 2.5, c.z, 'gold');
      puff(c.x, 1, c.z, 0xffd36a, 12, 2.4, 1.2, { add: true, fade: 1.6 });
      sfx.coin(3); buzz(15); persist();
    }
    if (near || c.life <= 0) { scene.remove(c.mesh); chests.splice(i, 1); }
  }
}

// ---------------------------------------------------------------- motion, islands & combat
function keepOffLand(s, dt) {
  for (const il of isles) {
    const dx = s.pos.x - il.x, dz = s.pos.z - il.z, d = Math.hypot(dx, dz) || 0.01, need = il.r + 2.6 * s.stats.scale;
    if (d >= need) continue;
    s.pos.x = il.x + dx / d * need; s.pos.z = il.z + dz / d * need;
    const into = (s.vel.x * dx + s.vel.z * dz) / d;
    if (into < 0) { s.vel.x -= into * dx / d * 1.3; s.vel.z -= into * dz / d * 1.3; }
    if (s.isPlayer && il.kind === 'reef' && -into > 1.5 && (s.reefT || 0) <= 0) {
      s.reefT = 1.2; damage(s, 5 + (-into) * 1.5, { x: s.pos.x, y: s.y + 0.5, z: s.pos.z });
      toast('The reef tears at the hull. Keep clear of the white water.');
    }
  }
  if (s.reefT > 0) s.reefT -= dt;
}
function stepShip(s, rudder, trim, dt) {
  const g = s.vis.group;
  if (!s.alive) {
    s.sinkT += dt; g.position.y -= dt * 1.2; stepWake(s, dt);
    if (s.foam) s.foam.children[0].material.opacity = Math.max(0, 0.6 - s.sinkT * 0.15); g.rotation.z += dt * 0.35 * (s.sinkSide || 1); g.rotateX(dt * 0.08);
    if ((s.fireT -= dt) <= 0 && s.sinkT < 5) {
      s.fireT = 0.12;
      puff(s.pos.x + (Math.random() - 0.5) * 3, g.position.y + 2, s.pos.z + (Math.random() - 0.5) * 3, 0xff8a3d, 1, 0.6, 2.2, { add: true, fade: 1.4, rise: 1.4 });
      puff(s.pos.x, g.position.y + 3, s.pos.z, 0x3b3b3e, 1, 0.8, 3.5, { rise: 2, fade: 0.55, size: 1.2 });
    }
    return;
  }
  stepMotion(s, rudder, trim, state.wind, dt);
  keepOffLand(s, dt);
  const fp = floatPose(s.pos.x, s.pos.z, state.t, HULL.len, HULL.beam, s.heading);
  s.y = fp.y;
  g.position.set(s.pos.x, fp.y, s.pos.z);
  // Heel: lean away from the wind in proportion to the canvas set, and outward in a turn.
  const rel = wrapPi(state.wind.fromRad - s.heading), sp0 = s.speed;
  const heelTo = Math.sin(rel) * s.trim * 0.11 * (state.wind.speed / 3.5) + clamp(rudder, -1, 1) * Math.min(1, sp0 / 4) * 0.09;
  s.heel += (heelTo - s.heel) * (1 - Math.exp(-2.2 * dt));
  g.rotation.set(0, 0, 0); g.rotateY(s.heading); g.rotateX(fp.pitchRad); g.rotateZ(-fp.rollRad + s.heel);
  s.foam.position.set(s.pos.x, fp.y + 0.12, s.pos.z); s.foam.rotation.y = s.heading;
  s.foam.children[0].material.opacity = 0.32 + Math.min(0.4, sp0 * 0.08);
  stepWake(s, dt);
  if (s.flashT > 0) { s.flashT -= dt; s.vis.hullMat.emissive.setRGB(Math.max(0, s.flashT) * 3, Math.max(0, s.flashT) * 0.9, 0); }
  const sp = s.speed;
  if (sp > 1.6 && Math.random() < 0.25 + sp * 0.05) {
    const bx = Math.sin(s.heading), bz = Math.cos(s.heading);
    puff(s.pos.x - bx * 3.4 * s.stats.scale, fp.y + 0.15, s.pos.z - bz * 3.4 * s.stats.scale, 0xeef6ff, 1, 0.5, 1.8, { rise: 0.05, fade: 0.6, alpha: 0.45 });
    if (Math.random() < 0.35) puff(s.pos.x + bx * 4.2 * s.stats.scale, fp.y + 0.2, s.pos.z + bz * 4.2 * s.stats.scale, 0xffffff, 1, 1.4, 1.4, { fade: 1.6, alpha: 0.7 });
  }
}
function moor() {
  // Tied up alongside the pier, bow to seaward.
  player.pos.x = R.DOCK_AT.x + 5.2; player.pos.z = R.DOCK_AT.z - 10; player.heading = 0; player.vel.x = player.vel.z = 0; player.trim = 0;
}
function stepMoored(dt) {
  const fp = floatPose(player.pos.x, player.pos.z, state.t, HULL.len, HULL.beam, player.heading);
  player.y = fp.y; const g = player.vis.group;
  g.position.set(player.pos.x, fp.y, player.pos.z); g.rotation.set(0, 0, 0); g.rotateY(player.heading); g.rotateX(fp.pitchRad * 0.5); g.rotateZ(-fp.rollRad * 0.5);
  player.foam.position.set(player.pos.x, fp.y + 0.12, player.pos.z); player.foam.rotation.y = player.heading; player.foam.children[0].material.opacity = 0.28; stepWake(player, dt);
}

const ballGeo = new THREE.SphereGeometry(0.22, 8, 6), ballMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.4 });
function fire(s, side) {
  if (!s.alive) return false;
  const targets = (s.isPlayer ? foes : [player]).filter((t) => t.alive).map((t) => t.pos);
  const v = fireVolley(s, side, targets);
  if (!v) return false;
  for (const b of v.balls) {
    const mesh = new THREE.Mesh(ballGeo, ballMat);
    mesh.position.set(b.pos.x, b.pos.y, b.pos.z); scene.add(mesh);
    projectiles.push({ b, mesh, team: s.isPlayer ? 'player' : 'foe', dmg: s.stats.dmg });
  }
  const o = v.origin, rx = Math.cos(s.heading) * (side === 'stbd' ? 1 : -1), rz = -Math.sin(s.heading) * (side === 'stbd' ? 1 : -1);
  puff(o.x, s.y + 1.4, o.z, 0xffc070, 4, 1, 1.4, { add: true, fade: 3.2, vx: rx * 6, vz: rz * 6, size: 1.1 });
  puff(o.x, s.y + 1.5, o.z, 0xd8d4cc, 8, 1.6, 3.4, { vx: rx * 3, vz: rz * 3, fade: 0.6 });
  s.heel += (side === 'stbd' ? 1 : -1) * 0.09;                      // the broadside rocks her away from the guns
  if (s.isPlayer) { sfx.boom(0.5); kick(0.3); buzz(18); }
  else sfx.boom(clamp(0.45 - dist(s.pos, player.pos) / 260, 0.08, 0.38));
  return true;
}
function stepProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i]; stepBall(p.b, dt);
    if ((p.trail = (p.trail || 0) + dt) > 0.05) { p.trail = 0; puff(p.b.pos.x, p.b.pos.y, p.b.pos.z, 0xd8d2c6, 1, 0.15, 1.6, { fade: 1.6, size: 0.5 }); }
    p.mesh.position.set(p.b.pos.x, p.b.pos.y, p.b.pos.z);
    const pool = p.team === 'player' ? foes : [player];
    const hit = hitTest(p.b, pool.filter((t) => t && t.alive).map((t) => ({ id: t, x: t.pos.x, z: t.pos.z, y: t.y + 1, radius: t.r })));
    if (hit) { damage(hit, p.dmg, p.b.pos); scene.remove(p.mesh); projectiles.splice(i, 1); continue; }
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
  puff(at.x, at.y, at.z, 0x6b4a2a, 4, 3, 0.6, { fade: 1.4, rise: 1.5 });
  if (s.isPlayer) {
    sfx.crunch(0.34); kick(0.6); buzz(35); hurt();
    if (fishing && fishing.phase === 'bout' && Math.random() < 0.35) endFishing('snap', 'A cannonball parts the line!');
  } else {
    sfx.crunch(0.16);
    if (s.mode !== 'hunt') startHunt(s);
  }
  if (s.hp <= 0 && s.alive) sink(s);
}
function sink(s) {
  s.alive = false; s.sinkSide = Math.random() < 0.5 ? -1 : 1;
  puff(s.pos.x, s.y + 1.5, s.pos.z, 0xff7a2a, 16, 2.6, 3.2, { add: true, fade: 1.2 });
  puff(s.pos.x, s.y + 2, s.pos.z, 0x444444, 14, 1.6, 4.2, { fade: 0.5 });
  sfx.boom(0.75);
  if (s.isPlayer) { kick(1.2); buzz([60, 40, 120]); state.slowT = 0.6; endFishing(); return; }
  const k = R.foeScale(state.region), bounty = Math.round(s.info.bounty * k);
  save.gold += bounty; save.stats.earned += bounty;
  R.recordSink(save, state.region, s.kind);
  const ups = R.addXp(save, Math.round(s.info.xp * k));
  floatText(`+${bounty} bounty`, s.pos.x, 7, s.pos.z, 'big');
  state.slowT = 0.35; kick(0.5); buzz([25, 30, 25]); sfx.coin(3);
  dropChest(s.pos.x + rnd(-2, 2), s.pos.z + rnd(-2, 2), Math.round(s.info.bounty * k * rnd(0.25, 0.45)));
  if (s.info.boss) {
    banner(`${s.info.name.toUpperCase()} IS SUNK`, `${s.info.captain} goes down with his ship. Sail home with the news.`, 4.5);
    flash('rgba(232,195,122,.6)'); sfx.fanfare(); bossState = 'done';
  }
  if (ups) levelUp();
  persist();
}
function levelUp() {
  banner(`LEVEL ${save.level}`, 'A new skill point. Spend it in port, in the Captain tab.', 3);
  sfx.fanfare(); flash('rgba(127,224,168,.35)');
}

// ---------------------------------------------------------------- pirates and privateers
function spawnFoe(kind, far = 190) {
  for (let i = 0; i < 30; i++) {
    const a = rnd(0, Math.PI * 2), d = far + rnd(-20, 30);
    const x = clamp(player.pos.x + Math.sin(a) * d, -270, 270), z = clamp(player.pos.z + Math.cos(a) * d, -270, 270);
    if (!freeWater(x, z, 14) || Math.hypot(x - R.DOCK_AT.x, z - R.DOCK_AT.z) < 150) continue;
    const f = new Ship(kind, x, z, a + Math.PI); foes.push(f); return f;
  }
  return null;
}
function pickWaypoint(f) {
  for (let i = 0; i < 20; i++) {
    const x = rnd(-250, 250), z = rnd(-200, 250);
    if (freeWater(x, z, 20) && Math.hypot(x - R.DOCK_AT.x, z - R.DOCK_AT.z) > 140) { f.way = { x, z }; return; }
  }
  f.way = { x: 0, z: 100 };
}
function startHunt(f) {
  if (!player.alive) return;
  f.mode = 'hunt';
  if (!f.warned) {
    f.warned = true;
    if (!f.info.boss) { toast(`<b>${f.info.flag === 'burgundy' ? 'A Spanish privateer' : 'Black sails!'}</b> A ${f.info.name.toLowerCase()} gives chase. Fight, or run for the harbour guns.`); sfx.bell(3); }
    tips.show('pirates', 4);
  }
}
function steerFor(f, tx, tz) {
  let desired = Math.atan2(tx - f.pos.x, tz - f.pos.z);
  if (pointOfSail(desired, state.wind.fromRad) < NO_GO_RAD) {
    const off = wrapPi(desired - state.wind.fromRad);
    desired = wrapPi(state.wind.fromRad + (off >= 0 ? NO_GO_RAD : -NO_GO_RAD));
  }
  return clamp(wrapPi(desired - f.heading) * 1.2, -1, 1);
}
function avoidLand(f, rudder) {
  const fx = Math.sin(f.heading), fz = Math.cos(f.heading);
  for (const il of isles) {
    const dx = il.x - f.pos.x, dz = il.z - f.pos.z, ahead = dx * fx + dz * fz;
    if (ahead < 0 || ahead > il.r + 40) continue;
    const side = dx * fz - dz * fx;                       // >0: island on our right-hand (the sim's -x) side
    if (Math.abs(side) < il.r + 12) rudder += (side > 0 ? 1 : -1) * 1.4;
  }
  return clamp(rudder, -1, 1);
}
function controlFoes(dt) {
  const safe = dist(player.pos, R.DOCK_AT) < R.HARBOUR_SAFE;
  for (const f of foes) {
    if (!f.alive) { stepShip(f, 0, 0, dt); continue; }
    const d = dist(f.pos, player.pos);
    if (f.mode === 'patrol' && player.alive && !safe && d < f.info.aggro) startHunt(f);
    if (f.mode === 'hunt' && (!player.alive || safe || d > f.info.aggro * 1.9)) {
      f.mode = 'patrol'; pickWaypoint(f);
      if (safe && player.alive && d < 160) toast('The pirates sheer off from the harbour guns.');
    }
    let rudder = 0, trim = 0.75, fireSide = null;
    if (f.mode === 'hunt') {
      const dec = aiDecide({ x: f.pos.x, z: f.pos.z, heading: f.heading, reloadPort: f.reloadPort, reloadStbd: f.reloadStbd }, player.pos, state.wind);
      rudder = dec.rudder; trim = dec.trim; fireSide = dec.fireSide;
    } else {
      if (!f.way || dist(f.pos, f.way) < 25) pickWaypoint(f);
      rudder = steerFor(f, f.way.x, f.way.z);
    }
    stepShip(f, avoidLand(f, rudder), trim, dt);
    if (fireSide && player.alive) fire(f, fireSide);
  }
  for (let i = foes.length - 1; i >= 0; i--) if (foes[i].sinkT > 7) { removeShip(foes[i]); foes.splice(i, 1); }
}
function stepThreats(dt) {
  const G = R.REGIONS[state.region];
  const live = foes.filter((f) => f.alive && !f.info.boss).length;
  if ((pirateT -= dt) <= 0) {
    pirateT = G.spawnEvery * rnd(0.7, 1.3);
    if (live < G.maxPirates) spawnFoe(G.pirates[Math.floor(Math.random() * G.pirates.length)]);
  }
  const boss = R.bossFor(save, state.region);
  if (boss && !bossState && state.seaT > 14) {
    const b = spawnFoe(boss, 200);
    if (b) {
      bossState = 'out'; b.mode = 'patrol';
      banner(`${b.info.name.toUpperCase()} SIGHTED`, `${b.info.captain} is on these waters. Watch the minimap for the skull.`, 4);
      sfx.bell(4); buzz([30, 40, 30]);
      if (boss === 'rook') { const e = spawnFoe('corsair', 210); if (e) e.mode = 'patrol'; }
    }
  }
}
function separate() {
  const all = [player, ...foes].filter((s) => s.alive);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j], dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
    const d = Math.hypot(dx, dz) || 0.01, need = 3.6 * (a.stats.scale + b.stats.scale);
    if (d >= need) continue;
    const k = (need - d) / 2 / d;
    a.pos.x -= dx * k; a.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k;
  }
}
function removeShip(s) {
  scene.remove(s.vis.group);
  if (s.foam) { scene.remove(s.foam); s.foam.children[0].geometry.dispose(); s.foam.children[0].material.dispose(); }
  if (s.wake) { scene.remove(s.wake.mesh); s.wake.mesh.geometry.dispose(); }
  s.vis.group.traverse((o) => { if (o.isMesh && !mats.has(o.material)) o.geometry.dispose(); });
  if (s.tag) { s.tag.remove(); s.tag = null; }
  if (s.arrow) { s.arrow.remove(); s.arrow = null; }
}
function clearSea() {
  for (const f of foes) removeShip(f); foes = [];
  projectiles.forEach((p) => scene.remove(p.mesh)); projectiles = [];
  chests.forEach((c) => scene.remove(c.mesh)); chests = [];
  shoals.forEach((s) => { scene.remove(s.g); if (s.tag) s.tag.remove(); }); shoals = [];
  endFishing();
}

// ---------------------------------------------------------------- fishing
const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xf3ead4, transparent: true, opacity: 0.8 }));
line.visible = false; line.frustumCulled = false; scene.add(line);
const bob = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), M(0xe0584f, { roughness: 0.5 })); bob.visible = false; scene.add(bob);
const shoalHere = () => shoals.find((s) => s.n > 0 && dist(player.pos, s) < 16);
function cast() {
  const s = shoalHere(); if (!s || fishing) return;
  if (save.hold.length >= R.boatStats(save).cap) { toast('The hold is full. Sail home to sell: follow the anchor on the map.'); sfx.click(); return; }
  fishing = { phase: 'wait', t: rnd(0.9, 2.2), shoal: s, tick: 0 };
  sfx.plop(); buzz(10);
  const side = sideVec(); puff(player.pos.x + side.x * 6, player.y + 0.3, player.pos.z + side.z * 6, 0xeaf6ff, 8, 1.6, 1.6, { rise: 1.6, fade: 1.4 });
  el.hud.classList.add('fishing'); el.fish.classList.add('on', 'wait'); el.fishName.textContent = 'Waiting for a bite\u2026';
  tips.show('reel', 0);
}
function sideVec() { return { x: Math.cos(player.heading), z: -Math.sin(player.heading) }; }   // the sim's +x side: screen left
function bite() {
  const s = fishing.shoal, st = R.boatStats(save);
  const id = s.legend ? R.legendOf(state.region) : R.rollFish(state.region, st.rare);
  const f = R.FISH[id];
  fishing.phase = 'bout'; fishing.id = id; fishing.kg = R.rollWeight(id);
  fishing.bout = newBout(f.diff, st.zone, st.tire);
  el.fishTrackW = el.fishZone.parentElement.clientWidth || 300;
  el.fish.classList.remove('wait'); el.fish.classList.remove('bite'); void el.fish.offsetWidth; el.fish.classList.add('bite');
  kick(0.18); fishing.wasIn = true; fishing.slipT = 0;
  el.fishName.textContent = f.legend ? 'Something enormous!' : f.diff > 0.5 ? 'A strong one!' : f.diff > 0.3 ? 'A good fighter' : 'Fish on!';
  sfx.plop(); sfx.splash(); buzz([20, 30, 20]);
  const side = sideVec(); puff(player.pos.x + side.x * 7, player.y + 0.3, player.pos.z + side.z * 7, 0xffffff, 10, 2, 1.4, { rise: 2.4, fade: 1.3 });
}
function endFishing(result, msg) {
  if (!fishing) { el.hud.classList.remove('fishing'); el.fish.classList.remove('on'); return; }
  const f = fishing; fishing = null;
  el.hud.classList.remove('fishing'); el.fish.classList.remove('on', 'wait');
  line.visible = false; bob.visible = false;
  if (result === 'caught') {
    const first = R.recordCatch(save, f.id, f.kg);
    save.hold.push({ id: f.id, kg: f.kg });
    f.shoal.n--;
    const F = R.FISH[f.id], ups = R.addXp(save, Math.round(F.price * 0.5) + 3);
    showCatch(f.id, f.kg, first);
    sfx.sting(); buzz([15, 25, 40]); puff(bob.position.x, bob.position.y + 0.5, bob.position.z, 0xffffff, 14, 2.4, 1.6, { rise: 2, fade: 1.2 });
    if (F.legend) { banner(`${F.name.toUpperCase()}!`, `${f.kg} kg. A legend of ${R.REGIONS[state.region].name}, landed.`, 4); sfx.fanfare(); flash('rgba(255,211,106,.55)'); legendDone = true; }
    for (const c of save.contracts) if (c.kind === 'deliver' && c.fish === f.id && R.inHold(save, c.fish) === c.n) toast(`You have the ${c.n} ${F.name} the tavern wants. Hand them in at port.`);
    if (save.hold.length >= R.boatStats(save).cap) tips.show('full', 2.5);
    if (ups) levelUp();
    persist();
  } else if (result === 'lost' || result === 'snap') {
    sfx.snap(); buzz(40); toast(msg || 'It got away. Keep the fish inside the net zone.');
    if (f.shoal.legend) f.shoal.n = 0;
  }
}
function stepFishing(dt) {
  if (!fishing) return;
  const s = fishing.shoal;
  player.trim = Math.max(0.12, player.trim - dt * 0.6);                 // heave to while the line is out
  if (dist(player.pos, s) > 26) { endFishing('snap', 'You sailed off the shoal and the line parted.'); return; }
  const side = sideVec(), fwd = { x: Math.sin(player.heading), z: Math.cos(player.heading) };
  const off = fishing.bout ? (fishing.bout.fish - 0.5) * 10 : 0;
  const bx = player.pos.x + side.x * 8 + fwd.x * off, bz = player.pos.z + side.z * 8 + fwd.z * off;
  bob.position.set(bx, oceanHeight(bx, bz, state.t) + 0.1 - (fishing.bout && fishing.bout.inside ? 0.15 : 0), bz);
  const rail = player.vis.group.localToWorld(new THREE.Vector3(HULL.beam * 0.45, 1.6, 0.4));
  line.geometry.attributes.position.setXYZ(0, rail.x, rail.y, rail.z); line.geometry.attributes.position.setXYZ(1, bx, bob.position.y, bz);
  line.geometry.attributes.position.needsUpdate = true; line.visible = bob.visible = true;
  if (fishing.phase === 'wait') { if ((fishing.t -= dt) <= 0) bite(); return; }
  const b = fishing.bout, holding = !!keys.Space;
  const r = stepBout(b, dt, holding);
  if (holding && (fishing.tick -= dt) <= 0) { fishing.tick = 0.09; sfx.tick(); }
  if (Math.abs(b.vel) > 0.9 && Math.random() < 0.25) puff(bx, bob.position.y + 0.2, bz, 0xeaf6ff, 2, 1.4, 1.2, { rise: 1.6, fade: 1.6 });
  // The fish slipping out of the net is the moment to react to: flash the zone and tick the phone.
  if (fishing.wasIn && !b.inside) { el.fishZone.classList.remove('slip'); void el.fishZone.offsetWidth; el.fishZone.classList.add('slip'); buzz(8); }
  fishing.wasIn = b.inside;
  el.fishZone.style.transform = `translateX(${(b.x - b.w / 2) * el.fishTrackW}px)`; el.fishZone.style.width = (b.w * 100).toFixed(2) + '%';
  el.fishZone.classList.toggle('in', b.inside);
  el.fishIcon.style.transform = `translate(${(b.fish * el.fishTrackW).toFixed(1)}px,-50%) scaleX(${b.vel > 0.05 ? -1 : 1})`;
  el.fishProg.style.transform = `scaleX(${clamp(b.progress, 0, 1).toFixed(3)})`;
  el.fish.classList.toggle('near', b.progress > 0.75); el.fish.classList.toggle('danger', b.progress < 0.18);
  if (r) endFishing(r);
}
let catchT = 0;
function showCatch(id, kg, first) {
  const F = R.FISH[id], c = el.catchCard;
  c.querySelector('svg path').setAttribute('fill', F.hue);
  c.querySelector('b').textContent = F.name;
  c.querySelector('small').textContent = `${kg} kg · worth about ${R.fishValue(id, kg)} doubloons`;
  c.querySelector('em').textContent = F.legend ? 'LEGEND' : first ? 'NEW' : '';
  c.classList.toggle('leg', !!F.legend);
  c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); catchT = 2.8;
}

// ---------------------------------------------------------------- input
const keys = {};
addEventListener('keydown', (e) => {
  if (e.repeat && (e.code === 'KeyP' || e.code === 'Escape' || e.code === 'Space')) { if (e.code === 'Space') e.preventDefault(); return; }
  keys[e.code] = true;
  if (['KeyQ', 'KeyE', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && state.mode === 'sea') e.preventDefault();
  if (e.code === 'Space' && state.mode === 'sea') action();
  if ((e.code === 'KeyP' || e.code === 'Escape') && (state.mode === 'sea' || state.mode === 'pause')) togglePause();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; releaseControls(); });

function hold(id, code, onDown) {
  const b = $(id);
  const down = (e) => { e.preventDefault(); sfx.unlock(); keys[code] = true; b.classList.add('down'); try { b.setPointerCapture(e.pointerId); } catch { /* fine */ } if (onDown) onDown(); };
  const up = (e) => { e.preventDefault(); keys[code] = false; b.classList.remove('down'); };
  b.addEventListener('pointerdown', down);
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}
hold('tQ', 'KeyQ'); hold('tE', 'KeyE');

// Helm: put a thumb down anywhere on the left of the screen and slide it. The rudder follows how far
// you slide, the wheel turns with it, and letting go springs it back to centre.
const HELM_RANGE = 62;
const helm = { id: null, x0: 0, touch: 0, cur: 0, hard: false };
function helmDown(e) {
  if (helm.id !== null || state.mode !== 'sea') return;
  e.preventDefault(); sfx.unlock(); helm.id = e.pointerId; helm.x0 = e.clientX; helm.touch = 0; $('helm').classList.add('down');
  try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* fine */ }
}
function helmMove(e) {
  if (e.pointerId !== helm.id) return;
  let v = -(e.clientX - helm.x0) / HELM_RANGE;
  // Past the stop the anchor slides with the thumb, so a reverse swing answers at once.
  if (v > 1) { helm.x0 = e.clientX + HELM_RANGE; v = 1; } else if (v < -1) { helm.x0 = e.clientX - HELM_RANGE; v = -1; }
  helm.touch = Math.abs(v) < 0.05 ? 0 : Math.sign(v) * Math.pow(Math.abs(v), 1.25);
  const hard = Math.abs(v) >= 0.999; if (hard && !helm.hard) buzz(6); helm.hard = hard;
}
function helmUp(e) { if (e.pointerId !== helm.id) return; helm.id = null; helm.touch = 0; helm.hard = false; $('helm').classList.remove('down'); }
for (const t of [$('helmZone')]) {
  t.addEventListener('pointerdown', helmDown); t.addEventListener('pointermove', helmMove);
  t.addEventListener('pointerup', helmUp); t.addEventListener('pointercancel', helmUp); t.addEventListener('lostpointercapture', helmUp);
  t.addEventListener('contextmenu', (e) => e.preventDefault());
}
// Sail lever: touch or slide anywhere on it to set how much canvas is up; it clicks at each quarter.
let sailId = null, sailNotch = -1;
function sailAt(e) {
  if (!player || state.mode !== 'sea' || fishing) return;
  const r = $('sail').querySelector('.track').getBoundingClientRect();
  let v = clamp(1 - (e.clientY - r.top) / Math.max(1, r.height), 0, 1);
  const q = Math.round(v * 4) / 4; if (Math.abs(v - q) < 0.045) v = q;
  player.trim = v;
  const n = Math.round(v * 4);
  if (n !== sailNotch && Math.abs(v * 4 - n) < 0.18) { if (sailNotch !== -1) { buzz(5); sfx.tick(); } sailNotch = n; }
}
$('sail').addEventListener('pointerdown', (e) => {
  if (sailId !== null) return; e.preventDefault(); sfx.unlock(); sailId = e.pointerId; sailNotch = Math.round((player ? player.trim : 0) * 4);
  $('sail').classList.add('down'); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* fine */ } sailAt(e);
});
$('sail').addEventListener('pointermove', (e) => { if (e.pointerId === sailId) sailAt(e); });
const sailUp = (e) => { if (e.pointerId !== sailId) return; sailId = null; $('sail').classList.remove('down'); };
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) $('sail').addEventListener(ev, sailUp);
$('sail').addEventListener('contextmenu', (e) => e.preventDefault());
function releaseControls() { helm.id = null; helm.touch = 0; helm.cur = 0; helm.hard = false; sailId = null; $('helm').classList.remove('down'); $('sail').classList.remove('down'); }
hold('act', 'Space', () => action());

// What the big context button does right now.
function actionState() {
  if (!player || !player.alive) return null;
  if (fishing) return fishing.phase === 'bout' ? 'reel' : 'wait';
  if (dist(player.pos, R.DOCK_AT) < R.DOCK_RADIUS) return player.speed < 3.2 ? 'dock' : 'slowdock';
  const s = shoalHere();
  if (s) return save.hold.length >= R.boatStats(save).cap ? 'full' : player.speed < 2.6 ? 'cast' : 'slow';
  return null;
}
function action() {
  const a = actionState();
  if (a === 'cast') cast(); else if (a === 'dock') enterPort();
  else if (a === 'slow' || a === 'slowdock') { toast('Shorten sail to slow down first.'); sfx.click(); }
  else if (a === 'full') cast();
}

const LEFT = 'stbd', RIGHT = 'port';
let qWas = false, eWas = false;
function controlPlayer(dt) {
  let key = 0;
  if (keys.KeyA || keys.ArrowLeft) key += 1;
  if (keys.KeyD || keys.ArrowRight) key -= 1;
  if (keys.KeyW || keys.ArrowUp) player.trim = Math.min(1, player.trim + dt * 0.8);
  if (keys.KeyS || keys.ArrowDown) player.trim = Math.max(0, player.trim - dt * 0.8);
  // The rudder eases toward where the helm is asked to be instead of snapping: quick under a thumb,
  // a touch slower from the keys so a tap gives a nudge and a hold gives a full turn.
  const target = helm.id !== null ? helm.touch : key;
  helm.cur += (target - helm.cur) * Math.min(1, dt * (helm.id !== null ? 14 : key ? 4.5 : 9));
  if (Math.abs(helm.cur) < 0.002) helm.cur = 0;
  stepShip(player, helm.cur, player.trim, dt);
  if (!fishing) {
    if (keys.KeyQ && !qWas) { if (!fire(player, LEFT)) sfx.click(); }
    if (keys.KeyE && !eWas) { if (!fire(player, RIGHT)) sfx.click(); }
  }
  qWas = !!keys.KeyQ; eWas = !!keys.KeyE;
}

// ---------------------------------------------------------------- HUD
const el = {
  hud: $('hud'), hpFill: $('hpFill'), hpLag: $('hpLag'), hpTxt: $('hpTxt'), holdFill: $('holdFill'), holdTxt: $('holdTxt'), sailFill: $('sailFill'), wheel: $('wheel'), helmArc: $('helmArc'), helmBox: $('helm'), sailBox: $('sail'),
  gold: $('goldTxt'), goldRow: $('goldRow'), pos: $('pos'), kn: $('kn'), region: $('regName'), obj: $('objLine'),
  banner: $('banner'), toast: $('toast'), tags: $('tags'), fireL: $('tQ'), fireR: $('tE'),
  act: $('act'), actLab: $('actLab'), fish: $('fishUI'), fishName: $('fishName'), fishZone: $('fishZone'), fishIcon: $('fishIcon'), fishProg: $('fishProg'),
  catchCard: $('catch'),
};
let bannerT = 0, lagHp = 100, toastT = 0;
function banner(title, sub, secs) {
  el.banner.querySelector('b').textContent = title; el.banner.querySelector('span').textContent = sub;
  el.banner.classList.remove('show', 'out'); void el.banner.offsetWidth; el.banner.classList.add('show'); bannerT = secs;
}
function toast(html, secs = 4.2) { el.toast.innerHTML = html; el.toast.classList.add('on'); toastT = secs; }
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

// One-time coaching, shown in context.
const tips = (() => {
  let pending = null;
  const text = {
    steer: TOUCH ? 'Hold <b>\u25C0 \u25B6</b> to steer and the <b>SAIL</b> buttons to speed up or slow down. Look for <b>gulls over rippling water</b>: that\u2019s a shoal.' : 'Steer with <b>A / D</b>, sails with <b>W / S</b>. Look for <b>gulls over rippling water</b>: that\u2019s a shoal.',
    shoal: 'A shoal! Sail in <b>slowly</b> and tap <b>CAST NET</b>.',
    reel: TOUCH ? '<b>Hold REEL</b> to push the net right, let go to let it drift left. Keep the fish inside to land it.' : '<b>Hold Space</b> to push the net right, let go to let it drift left. Keep the fish inside to land it.',
    full: 'The hold is full. Follow the <b>anchor</b> on the map back to port and sell your catch.',
    pirates: TOUCH ? 'Your guns fire out of the sides. When a pirate sits in a gun arc the cannon button glows: tap it.' : 'Your guns fire out of the sides. Fire with <b>Q</b> (left) or <b>E</b> (right) when a pirate sits in a gun arc.',
    dock: 'You\u2019re at the pier. Tap <b>TIE UP</b> to go ashore and sell.',
    irons: 'You\u2019re <b>in irons</b>: pointed into the wind. Turn across it to pick up speed.',
  };
  return {
    reset() { pending = null; },
    show(k, delay) { if (prefs.taught[k]) return; prefs.taught[k] = 1; savePrefs(); pending = { k, delay }; },
    step(dt) { if (pending && (pending.delay -= dt) <= 0) { toast(text[pending.k], 5.5); pending = null; } },
  };
})();

const POINTS_OF_SAIL = [[NO_GO_RAD, 'IN IRONS'], [Math.PI * 0.36, 'CLOSE HAULED'], [Math.PI * 0.62, 'BEAM REACH'], [Math.PI * 0.86, 'BROAD REACH'], [9, 'RUNNING']];
const ACT = {
  cast: ['CAST NET', 'go'], reel: ['REEL', 'reel'], wait: ['WAIT\u2026', 'busy'], dock: ['TIE UP', 'go'],
  slow: ['SLOW DOWN', 'busy'], slowdock: ['SLOW DOWN', 'busy'], full: ['HOLD FULL', 'busy'],
};
const cmp = document.querySelector('#compass canvas').getContext('2d');
const mm = document.querySelector('#minimap canvas').getContext('2d');
let hudClock = 0, ironsT = 0, lastAct = null;
// The HUD runs every frame, so it only touches the page when a value actually changes.
const shown = new Map();
function put(node, key, v, fn) { const k = node.id + key; if (shown.get(k) !== v) { shown.set(k, v); fn(v); } }
const text = (node, v) => put(node, 't', v, (x) => { node.textContent = x; });
const width = (node, pct) => put(node, 'w', Math.round(pct * 10) / 10, (x) => { node.style.width = x + '%'; });
function bump(node) { node.classList.remove('pulse'); void node.offsetWidth; node.classList.add('pulse'); }
let goldShown = null, holdShown = null, capCache = 0;
function hud(dt) {
  const cap = capCache || (capCache = R.boatStats(save).cap);
  const hpPct = Math.max(0, player.hp / player.maxhp * 100);
  width(el.hpFill, hpPct); put(el.hpFill, 'low', hpPct < 30, (v) => el.hpFill.classList.toggle('low', v));
  lagHp = hpPct > lagHp ? hpPct : lagHp; width(el.hpLag, lagHp); lagHp = Math.max(hpPct, lagHp - dt * 25);
  text(el.hpTxt, Math.ceil(player.hp) + ' / ' + player.maxhp);
  width(el.holdFill, Math.min(100, save.hold.length / cap * 100));
  text(el.holdTxt, save.hold.length + ' / ' + cap);
  put(el.holdFill, 'full', save.hold.length >= cap, (v) => el.holdFill.classList.toggle('full', v));
  if (holdShown !== null && save.hold.length > holdShown) bump(el.holdTxt.parentElement);
  holdShown = save.hold.length;
  width(el.sailFill, player.trim * 100);
  const hc = Math.round(helm.cur * 100) / 100;
  put(el.wheel, 'r', hc, (v) => {
    el.wheel.style.transform = `rotate(${(-v * 135).toFixed(1)}deg)`;
    el.helmArc.style.setProperty('--from', (v > 0 ? -v * 90 : 0) + 'deg'); el.helmArc.style.setProperty('--sweep', Math.abs(v * 90) + 'deg');
    el.helmBox.setAttribute('aria-valuenow', String(Math.round(-v * 100)));
  });
  put(el.sailBox, 't', Math.round(player.trim * 100), (v) => { el.sailBox.style.setProperty('--t', v / 100); el.sailBox.setAttribute('aria-valuenow', String(v)); });
  // Gold counts up to its new value instead of jumping.
  if (goldShown === null) goldShown = save.gold;
  if (save.gold !== goldShown) {
    if (save.gold > goldShown && Math.abs(save.gold - goldShown) >= 1 && !el.goldRow.classList.contains("pulse")) bump(el.goldRow);
    goldShown += (save.gold - goldShown) * Math.min(1, dt * 7); if (Math.abs(save.gold - goldShown) < 0.6) goldShown = save.gold;
  }
  text(el.gold, Math.round(goldShown).toLocaleString());
  text(el.region, R.REGIONS[state.region].name);
  text(el.obj, R.objectiveLine(save));

  const a = actionState();
  if (a !== lastAct) {
    lastAct = a; el.act.classList.toggle('show', !!a);
    if (a) { el.actLab.textContent = ACT[a][0]; el.act.dataset.kind = ACT[a][1]; el.act.setAttribute('aria-label', ACT[a][0].toLowerCase()); }
    if (a === 'cast' || a === 'slow') tips.show('shoal', 0);
    if (a === 'dock' || a === 'slowdock') tips.show('dock', 0);
  }

  const hunters = foes.filter((e) => e.alive && (e.mode === 'hunt' || dist(e.pos, player.pos) < 90));
  const foePos = hunters.map((e) => e.pos);
  const bearL = player.reloadStbd <= 0 && !!bearing(player, LEFT, foePos);
  const bearR = player.reloadPort <= 0 && !!bearing(player, RIGHT, foePos);
  for (const [b, rl, on] of [[el.fireL, player.reloadStbd, bearL], [el.fireR, player.reloadPort, bearR]]) {
    b.style.setProperty('--p', (1 - rl / player.stats.reload).toFixed(3));
    b.classList.toggle('ready', rl <= 0); b.classList.toggle('bear', on);
  }
  el.hud.classList.toggle('calm', hunters.length === 0);
  arcs.visible = hunters.length > 0 && !fishing;
  arcs.position.set(player.pos.x, 1.45, player.pos.z); arcs.rotation.y = player.heading;
  const pulse = 0.75 + 0.25 * Math.sin(state.t * 8);
  const wset = (w, bear, rl) => { w.material.uniforms.uOpacity.value = bear ? pulse : rl <= 0 ? 0.3 : 0.1; w.material.uniforms.uColor.value.setHex(bear ? 0xff8a3d : 0xe8c37a); };
  wset(wedge.stbd, bearL, player.reloadStbd); wset(wedge.port, bearR, player.reloadPort);

  const pos = pointOfSail(player.heading, state.wind.fromRad);
  el.pos.textContent = POINTS_OF_SAIL.find(([lim]) => pos <= lim)[1]; el.pos.classList.toggle('bad', pos <= NO_GO_RAD);
  el.kn.textContent = (player.speed * 1.94).toFixed(1) + ' kn';
  if (pos <= NO_GO_RAD && player.speed < 1.2 && !fishing) { if ((ironsT += dt) > 2.5) tips.show('irons', 0); } else ironsT = 0;
  if (catchT > 0 && (catchT -= dt) <= 0) el.catchCard.classList.remove('on');
  if (toastT > 0 && (toastT -= dt) <= 0) el.toast.classList.remove('on');

  if ((hudClock += dt) < 1 / 30) return;
  hudClock = 0;
  drawCompass(); drawMinimap();
}
function drawCompass() {
  const S = 128, C = S / 2; cmp.clearRect(0, 0, S, S); cmp.save(); cmp.translate(C, C);
  const ang = -wrapPi(state.wind.fromRad - player.heading);
  cmp.lineWidth = 3;
  cmp.strokeStyle = 'rgba(232,195,122,.35)'; cmp.beginPath(); cmp.arc(0, 0, 54, 0, 7); cmp.stroke();
  cmp.strokeStyle = 'rgba(224,88,79,.85)'; cmp.lineWidth = 7;
  cmp.beginPath(); cmp.arc(0, 0, 54, ang - Math.PI / 2 - NO_GO_RAD, ang - Math.PI / 2 + NO_GO_RAD); cmp.stroke();
  cmp.save(); cmp.rotate(ang);
  cmp.fillStyle = '#9fd3ff'; cmp.beginPath(); cmp.moveTo(0, -30); cmp.lineTo(9, -50); cmp.lineTo(0, -44); cmp.lineTo(-9, -50); cmp.fill();
  cmp.restore();
  cmp.fillStyle = '#f3ead4'; cmp.beginPath(); cmp.moveTo(0, -20); cmp.quadraticCurveTo(9, -4, 6, 18); cmp.lineTo(-6, 18); cmp.quadraticCurveTo(-9, -4, 0, -20); cmp.fill();
  cmp.restore();
}
function drawMinimap() {
  const S = 208, C = S / 2, Rr = C - 6, range = 190, k = Rr / range;
  const h = player.heading, sh = Math.sin(h), ch = Math.cos(h);
  const map = (x, z) => { const dx = x - player.pos.x, dz = z - player.pos.z; const f = dx * sh + dz * ch, r = dx * ch - dz * sh; return [C - r * k, C - f * k]; };
  const edge = (x, y, pad) => { const dx = x - C, dy = y - C, d = Math.hypot(dx, dy); return d > Rr - pad ? [C + dx / d * (Rr - pad), C + dy / d * (Rr - pad)] : [x, y]; };
  mm.clearRect(0, 0, S, S);
  mm.fillStyle = 'rgba(8,32,52,.85)'; mm.beginPath(); mm.arc(C, C, Rr, 0, 7); mm.fill();
  mm.save(); mm.beginPath(); mm.arc(C, C, Rr, 0, 7); mm.clip();
  mm.strokeStyle = 'rgba(232,195,122,.13)'; mm.lineWidth = 1.5;
  for (const r of [60, 120]) { mm.beginPath(); mm.arc(C, C, r * k, 0, 7); mm.stroke(); }
  for (const il of isles) {
    const [x, y] = map(il.x, il.z);
    mm.fillStyle = il.kind === 'reef' ? 'rgba(255,255,255,.35)' : il.kind === 'port' ? '#9a8a5a' : '#b9a36a';
    mm.beginPath(); mm.arc(x, y, Math.max(3, il.r * k), 0, 7); mm.fill();
  }
  mm.strokeStyle = 'rgba(224,88,79,.55)'; mm.lineWidth = 3; mm.beginPath();
  [[-BOUNDS, -BOUNDS], [BOUNDS, -BOUNDS], [BOUNDS, BOUNDS], [-BOUNDS, BOUNDS]].forEach(([x, z], i) => { const [a, b] = map(x, z); if (i) mm.lineTo(a, b); else mm.moveTo(a, b); }); mm.closePath(); mm.stroke();
  for (const c of chests) { const [x, y] = map(c.x, c.z); mm.fillStyle = '#ffd36a'; mm.fillRect(x - 3.5, y - 3.5, 7, 7); }
  mm.restore();
  for (const s of shoals) {
    if (s.n <= 0) continue;
    const [x, y] = edge(...map(s.x, s.z), 6);
    mm.fillStyle = s.legend ? '#ffd36a' : '#8fe3ff';
    mm.beginPath(); mm.ellipse(x, y, s.legend ? 7 : 5.5, s.legend ? 4.2 : 3.2, 0, 0, 7); mm.fill();
    mm.beginPath(); mm.moveTo(x + (s.legend ? 6 : 4.5), y); mm.lineTo(x + 9.5, y - 3.5); mm.lineTo(x + 9.5, y + 3.5); mm.fill();
  }
  const [ax, ay] = edge(...map(R.DOCK_AT.x, R.DOCK_AT.z), 9);
  mm.strokeStyle = '#f3ead4'; mm.fillStyle = '#f3ead4'; mm.lineWidth = 2.2;
  mm.beginPath(); mm.arc(ax, ay - 5, 2.2, 0, 7); mm.stroke(); mm.beginPath(); mm.moveTo(ax, ay - 3); mm.lineTo(ax, ay + 6); mm.moveTo(ax - 5, ay + 1); mm.quadraticCurveTo(ax - 4, ay + 6, ax, ay + 6); mm.quadraticCurveTo(ax + 4, ay + 6, ax + 5, ay + 1); mm.stroke();
  for (const e of foes) {
    if (!e.alive) continue;
    const [x, y] = edge(...map(e.pos.x, e.pos.z), 5);
    mm.fillStyle = e.info.boss ? '#ff4a3d' : e.mode === 'hunt' ? '#e0584f' : 'rgba(224,88,79,.55)';
    mm.beginPath(); mm.arc(x, y, e.info.boss ? 7.5 : 5, 0, 7); mm.fill();
    if (e.info.boss) { mm.fillStyle = '#fff'; mm.beginPath(); mm.arc(x, y - 1, 3, 0, 7); mm.fill(); mm.fillRect(x - 1.6, y + 1, 3.2, 2.5); }
  }
  mm.fillStyle = '#7fe0a8'; mm.beginPath(); mm.moveTo(C, C - 11); mm.lineTo(C + 7, C + 8); mm.lineTo(C, C + 4); mm.lineTo(C - 7, C + 8); mm.fill();
}
const FISH_SVG = '<svg viewBox="0 0 48 24"><path d="M2 12c6-8 16-10 26-8 4 1 8 3 11 6l7-6v16l-7-6c-3 3-7 5-11 6C18 22 8 20 2 12z"/></svg>';
function worldTags() {
  const m = 26;
  for (const e of foes) {
    const show = e.alive && (e.mode === 'hunt' || e.info.boss || dist(e.pos, player.pos) < 110);
    if (!show) { if (e.tag) e.tag.style.display = 'none'; if (e.arrow) e.arrow.style.display = 'none'; continue; }
    if (!e.tag) {
      e.tag = document.createElement('div'); e.tag.className = 'hpTag' + (e.info.boss ? ' boss' : '');
      e.tag.innerHTML = '<b></b><u><i></i></u>'; el.tags.appendChild(e.tag);
    }
    const nm = e.info.boss || e.mode === 'hunt' ? e.info.name : '';
    if (e.tag._nm !== nm) { e.tag._nm = nm; e.tag.firstChild.textContent = nm; }
    if (!e.arrow) { e.arrow = document.createElement('div'); e.arrow.className = 'edgeArrow'; el.tags.appendChild(e.arrow); }
    const p = project(e.pos.x, e.y + 7 * e.stats.scale, e.pos.z);
    const on = !p.behind && Math.abs(p.nx) < 1 && Math.abs(p.ny) < 1;
    if (on) {
      e.tag.style.display = ''; e.tag.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
      e.tag.querySelector('i').style.width = Math.max(0, e.hp / e.maxhp * 100) + '%';
      e.arrow.style.display = 'none';
    } else if (e.mode === 'hunt' || e.info.boss) {
      e.tag.style.display = 'none'; e.arrow.style.display = '';
      let nx = p.nx, ny = p.ny; if (p.behind) { nx = -nx; ny = -ny; }
      const a = Math.atan2(nx, ny), s = Math.max(Math.abs(nx), Math.abs(ny)) || 1;
      const x = clamp((nx / s * 0.5 + 0.5) * innerWidth, m, innerWidth - m), y = clamp((-ny / s * 0.5 + 0.5) * innerHeight, m + 40, innerHeight - m);
      e.arrow.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${a}rad)`;
    } else { e.tag.style.display = 'none'; e.arrow.style.display = 'none'; }
  }
  for (const s of shoals) {
    const d = dist(s, player.pos), show = s.n > 0 && d < 150 && d > 14 && !fishing;
    if (!show) { if (s.tag) s.tag.style.display = 'none'; continue; }
    if (!s.tag) { s.tag = document.createElement('div'); s.tag.className = 'shoalTag' + (s.legend ? ' leg' : ''); s.tag.innerHTML = FISH_SVG + '<span></span>'; el.tags.appendChild(s.tag); }
    const p = project(s.x, 4, s.z);
    if (p.behind || Math.abs(p.nx) > 1 || Math.abs(p.ny) > 1) { s.tag.style.display = 'none'; continue; }
    s.tag.style.display = ''; s.tag.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
    s.tag.lastChild.textContent = s.legend ? 'legend' : `${Math.round(d)} m`;
  }
}

// ---------------------------------------------------------------- camera
const camTarget = new THREE.Vector3(), camLook = new THREE.Vector3();
function fitCamera() {
  const a = innerWidth / innerHeight;
  camera.aspect = a;
  const vf = 2 * Math.atan(Math.tan((78 * Math.PI) / 360) / a) * 180 / Math.PI;
  camera.fov = clamp(vf, 50, 88);
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
function kick(a) { if (prefs.shake) state.shake = Math.min(1.4, state.shake + a); }
function updateCamera(dt, realDt) {
  const portrait = innerHeight > innerWidth;
  if (state.mode === 'title' || state.mode === 'port') {
    state.menuA += realDt * (state.mode === 'port' ? 0.045 : 0.07);
    if (state.mode === 'port') {
      // Look at the Kestrel at her berth with the town behind; the panel covers the left.
      const a = 0.9 + Math.sin(state.menuA) * 0.35, r = portrait ? 42 : 36;
      camera.position.set(player.pos.x + Math.sin(a) * r, portrait ? 16 : 11, player.pos.z + Math.cos(a) * r);
      camLook.set(player.pos.x - (portrait ? 0 : 9), portrait ? 6 : 4.5, player.pos.z - 16);
    } else {
      const r = portrait ? 30 : 24, a = state.menuA + 2.3;
      camera.position.set(player.pos.x + Math.sin(a) * r, portrait ? 10 : 7.5, player.pos.z + Math.cos(a) * r);
      const dx = player.pos.x - camera.position.x, dz = player.pos.z - camera.position.z, d = Math.hypot(dx, dz);
      const rx = -dz / d, rz = dx / d, side = portrait ? 0 : -7.5;
      camLook.set(player.pos.x + rx * side - (portrait ? dx * 0.3 : 0), portrait ? 0.5 : 3.6, player.pos.z + rz * side - (portrait ? dz * 0.3 : 0));
    }
    camera.lookAt(camLook);
    return;
  }
  const back = portrait ? 24 : 25, up = portrait ? 19 : 11, ahead = portrait ? 12 : 8;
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
function snapCamera() { for (let i = 0; i < 60; i++) updateCamera(0.05, 0); }

// ---------------------------------------------------------------- screens & flow
const screens = { title: $('title'), how: $('howScreen'), set: $('setScreen'), port: $('portScreen'), dlg: $('dialog') };
let under = null;
function show(name) { for (const k in screens) screens[k].classList.toggle('on', k === name || (k === under && name === 'dlg')); }
function fadeThen(fn) {
  const f = $('fade'); f.classList.remove('off');
  setTimeout(() => { fn(); requestAnimationFrame(() => f.classList.add('off')); }, 340);
}
function hudOn(on) { el.hud.classList.toggle('on', on); el.hud.setAttribute('aria-hidden', String(!on)); if (!on) { el.banner.classList.remove('show'); el.toast.classList.remove('on'); el.catchCard.classList.remove('on'); } }

// A small modal for the story, level-ups and the shipwright's bill.
const dq = [];
function dialog(o) { dq.push(o); if (dq.length === 1) openDialog(); }
function openDialog() {
  const o = dq[0], d = screens.dlg;
  d.querySelector('.over').textContent = o.over || '';
  d.querySelector('h2').textContent = o.title || '';
  d.querySelector('.who').textContent = o.who ? `\u2014 ${o.who}` : '';
  d.querySelector('p').textContent = o.text || '';
  d.querySelector('ul').innerHTML = (o.extra || []).map((x) => `<li>${x}</li>`).join('');
  const row = d.querySelector('.row'); row.innerHTML = '';
  for (const b of o.buttons || [{ label: 'CONTINUE', primary: true }]) {
    const btn = document.createElement('button'); btn.className = b.primary ? 'primary' : 'ghost'; btn.textContent = b.label;
    btn.addEventListener('click', () => { sfx.click(); closeDialog(); b.fn?.(); }); row.appendChild(btn);
  }
  under = ['port', 'title'].find((k) => screens[k].classList.contains('on')) || under;
  show('dlg');
}
function closeDialog() {
  const o = dq.shift();
  if (dq.length) openDialog(); else { show(under); under = null; }
  o?.then?.();
}

const port = createPort({
  root: $('portScreen'), getSave: () => save, sfx, buzz,
  onSail: (r) => setSail(r), onChange: () => persist(), dialog,
  menu: () => openSettings('port'),
});

function titleScene() {
  buildRegion(save ? save.port : 'shallows'); clearSea();
  if (player) removeShip(player);
  const s0 = save; if (!save) save = R.newSave();
  player = new Ship('player', 24, -118, 0.6); player.trim = 0.7;
  save = s0;
  state.mode = 'title';
}
function refreshTitle() {
  $('cont').classList.toggle('hidden', !save);
  $('play').textContent = save ? 'NEW VOYAGE' : 'SET SAIL';
  $('play').classList.toggle('primary', !save); $('play').classList.toggle('ghost', !!save); $('play').classList.toggle('prompt', !save);
  $('best').textContent = save ? `Captain, level ${save.level} · ${save.gold.toLocaleString()} doubloons · ${R.STORY[save.chapter] ? `Chapter ${save.chapter + 1}: ${R.STORY[save.chapter].title}` : 'The isles are free'}` : '';
}
function newVoyage() {
  save = R.newSave(); R.refreshMarket(save, 'shallows'); R.fillContracts(save); persist();
  fadeThen(() => {
    toPort('shallows');
    const ch = R.STORY[0];
    dialog({ over: 'SALTMARSH, 1715 \u00b7 CHAPTER 1', title: ch.title, who: ch.who,
      text: 'Rook\u2019s pirates sank your father\u2019s boat last winter. He left you the Kestrel, two swivel guns and 200 doubloons of harbour dues. Go and fish. Sell the catch here and pay me.',
      extra: [ch.goal], buttons: [{ label: 'SET SAIL', primary: true, fn: () => setSail('shallows') }] });
  });
}
function continueVoyage() { fadeThen(() => toPort(save.port)); }
function toPort(r) {
  clearSea(); hudOn(false);
  if (state.region !== r || !world) buildRegion(r);
  if (player) removeShip(player);
  player = new Ship('player', 0, 0, 0); moor();
  state.mode = 'port'; state.menuA = 0;
  port.open(r, R.chapterReady(save) ? 'harbour' : save.hold.length ? 'market' : 'harbour');
  show('port'); fitCamera(); snapCamera();
}
function enterPort() {
  save.hp = Math.max(1, player.hp); save.port = state.region;
  R.refreshMarket(save, state.region); R.fillContracts(save); persist();
  sfx.bell(2); sfx.creak();
  fadeThen(() => toPort(state.region));
}
function setSail(r) {
  const voyage = r !== state.region;
  sfx.unlock();
  if (save.hp < R.boatStats(save).hp * 0.35 && !setSail.warned) {
    setSail.warned = true;
    dialog({ over: 'SHIPWRIGHT', title: 'She\u2019s barely afloat', text: 'Your hull is badly damaged. Repair at the harbour before you sail, or risk losing your catch to the first pirate you meet.', buttons: [{ label: 'SAIL ANYWAY', fn: () => setSail(r) }, { label: 'STAY IN PORT', primary: true }] });
    return;
  }
  setSail.warned = false;
  save.stats.voyages++; save.port = r; persist();
  fadeThen(() => {
    show(null);
    if (voyage || !world) buildRegion(r);
    clearSea(); if (player) removeShip(player);
    player = new Ship('player', R.DOCK_AT.x + 4, R.DOCK_AT.z + 22, 0); player.trim = 0.6;
    state.mode = 'sea'; state.seaT = 0; bossState = null; legendDone = false; lagHp = 100; lastAct = undefined;
    shown.clear(); goldShown = null; holdShown = null; capCache = 0; releaseControls();
    const G = R.REGIONS[r]; pirateT = G.firstPirate + (save.stats.fish < 4 ? 120 : 0);   // a new captain gets time to learn the nets
    for (let i = 0; i < G.shoals; i++) spawnShoal();
    const leg = R.legendOf(r);
    if (Math.random() < (save.log[leg] ? 0.3 : 0.5) && save.stats.voyages > 1) spawnShoal(true);
    // Make sure the first shoal of a new captain is a short sail from the harbour.
    if (save.stats.fish === 0) { const s = shoals[0]; s.x = 28; s.z = -92; s.g.position.set(28, 0, -92); }
    hudOn(true); fitCamera(); snapCamera();
    banner(G.name.toUpperCase(), voyage ? `A fair wind out of ${G.port}` : `Out of ${G.port}. ${R.STORY[save.chapter] ? R.STORY[save.chapter].goal : 'Good fishing.'}`, 3);
    tips.show('steer', 3.5);
  });
}
function wrecked() {
  state.mode = 'wreck';
  const { lost, fee } = R.shipwreck(save); save.port = state.region; persist();
  hudOn(false);
  dialog({ over: 'SHIPWRECKED', title: 'The Kestrel is holed', text: `Your crew bails through the night and rows her back to ${R.REGIONS[state.region].port}.${lost ? ` The catch is lost: ${lost} fish.` : ''}${fee ? ` The salvage men take ${fee} doubloons.` : ''} Repair her, refit her, and put to sea again.`,
    buttons: [{ label: 'TO THE HARBOUR', primary: true, fn: () => fadeThen(() => toPort(state.region)) }] });
  under = null;
}

function syncPrefs() {
  document.querySelectorAll('[data-pref]').forEach((b) => { const on = !!prefs[b.dataset.pref]; b.setAttribute('aria-pressed', on); b.querySelector('i').textContent = on ? 'ON' : 'OFF'; });
}
let setFrom = 'title';
function openSettings(from) {
  setFrom = from;
  $('setTitle').textContent = from === 'sea' ? 'PAUSED' : from === 'port' ? 'MENU' : 'SETTINGS';
  $('resume').textContent = from === 'sea' ? 'RESUME' : from === 'port' ? 'BACK' : 'DONE';
  $('quit').classList.toggle('hidden', from === 'title');
  syncPrefs(); show('set');
}
document.querySelectorAll('[data-pref]').forEach((b) => b.addEventListener('click', () => {
  const k = b.dataset.pref; prefs[k] = !prefs[k]; savePrefs(); syncPrefs();
  if (k === 'sound') { sfx.unlock(); sfx.mute(!prefs.sound); }
  if (k === 'music') { sfx.unlock(); sfx.music(prefs.music); }
  sfx.click(); if (k === 'buzz') buzz(20);
}));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { sfx.click(); show('title'); }));
$('howBtn').addEventListener('click', () => { sfx.unlock(); sfx.click(); show('how'); });
$('setBtn').addEventListener('click', () => { sfx.unlock(); sfx.click(); openSettings('title'); });
$('resume').addEventListener('click', () => {
  sfx.click();
  if (setFrom === 'sea') togglePause(false); else if (setFrom === 'port') show('port'); else show('title');
});
$('quit').addEventListener('click', () => {
  sfx.click(); persist();
  fadeThen(() => { hudOn(false); clearSea(); titleScene(); refreshTitle(); show('title'); });
});
$('play').addEventListener('click', () => {
  sfx.unlock(); sfx.click();
  if (save) dialog({ over: 'NEW VOYAGE', title: 'Start over?', text: `This replaces your captain (level ${save.level}, ${save.gold.toLocaleString()} doubloons, chapter ${Math.min(save.chapter + 1, R.STORY.length)}). There is no undo.`, buttons: [{ label: 'KEEP MY CAPTAIN', primary: true }, { label: 'START OVER', fn: newVoyage }] });
  else newVoyage();
});
$('cont').addEventListener('click', () => { sfx.unlock(); sfx.click(); continueVoyage(); });
$('pauseBtn').addEventListener('click', () => togglePause(true));
function togglePause(force) {
  const to = force ?? state.mode !== 'pause';
  if (to && state.mode === 'sea') { state.mode = 'pause'; sfx.duck(true); openSettings('sea'); for (const k in keys) keys[k] = false; releaseControls(); persist(); }
  else if (!to && state.mode === 'pause') { state.mode = 'sea'; sfx.duck(false); sfx.resume(); show(null); prev = performance.now(); }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (state.mode === 'sea') togglePause(true); persist(); sfx.suspend(); }
  else if (state.mode !== 'pause') sfx.resume();
});

// ---------------------------------------------------------------- loop
let prev = performance.now();
function simulate(dt, realDt) {
  state.t += dt;
  state.wind.fromRad += Math.sin(state.t * 0.05) * 0.06 * dt;
  if (state.mode === 'sea') {
    state.seaT += dt;
    controlPlayer(dt); controlFoes(dt); separate(); stepProjectiles(dt); stepChests(dt); stepShoals(dt); stepFishing(dt);
    if (player.alive) stepThreats(dt);
    if (bannerT > 0 && (bannerT -= realDt) <= 0) el.banner.classList.replace('show', 'out');
    tips.step(realDt);
    hud(realDt); worldTags();
    if ((state.saveT += realDt) > 15) { state.saveT = 0; persist(); }
    if (!player.alive && player.sinkT > 2) wrecked();
  } else if (state.mode === 'title') {
    stepShip(player, Math.sin(state.t * 0.15) * 0.35, player.trim, dt);
  } else if (state.mode === 'port') {
    stepMoored(dt);
  } else if (state.mode === 'wreck') {
    controlFoes(dt); stepProjectiles(dt); stepShip(player, 0, 0, dt);
  }
  for (const o of foams) o.material.opacity = 0.24 + 0.1 * Math.sin(state.t * 1.7 + o.parent.position.x);
  animateRig(player, state.t); for (const e of foes) if (e.alive) animateRig(e, state.t);
  stepPuffs(dt);
}
function frame(now) {
  if (window.__freeze) return;
  requestAnimationFrame(frame);
  const realDt = Math.min(0.05, (now - prev) / 1000); prev = now;
  if (state.mode === 'pause') { renderer.render(scene, camera); return; }
  let dt = realDt;
  if (state.slowT > 0) { state.slowT -= realDt; dt *= 0.35; }
  simulate(dt, realDt);
  oceanUniforms.uTime.value = state.t; wakeMat.uniforms.uT.value = state.t;
  sky.position.copy(camera.position); clouds.position.set(camera.position.x, 0, camera.position.z);
  if (player) stepStreaks(dt, player.pos.x, player.pos.z);
  updateCamera(dt, realDt);
  oceanUniforms.uCam.value.copy(camera.position);
  renderer.render(scene, camera);
}
addEventListener('resize', fitCamera);
addEventListener('orientationchange', () => setTimeout(fitCamera, 250));

fitCamera();
titleScene();
refreshTitle();
snapCamera();
requestAnimationFrame(frame);
requestAnimationFrame(() => { window.__booted = true; $('fade').classList.add('off'); });
if (location.hash === '#qa') {
  window.__tow = {
    simulate, keys, state, camera, renderer, fire, damage, sink, scene, sfx, R, action, cast, enterPort, setSail, toPort, newVoyage, togglePause, spawnFoe, spawnShoal, port,
    get save() { return save; }, set save(v) { save = v; }, get player() { return player; }, get foes() { return foes; }, get shoals() { return shoals; }, get fishing() { return fishing; }, get balls() { return projectiles; },
  };
}
