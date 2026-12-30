// AI Lounge app: the Sandbox tab. Scenarios, model picks, the Run button (a GitHub issue the sandbox workflow picks
// up), test-bot previews, the turn-by-turn replay and the scenario builder. The rules live in ./engine.js.
import {
  validateScenario, estimateCalls, playWithBots, publicLine, ACTIONS, ACTION_NAMES, LIMITS,
} from './engine.js';

const REPO = 'workinmanstrokes/ai-lounge';
const ACTIONS_URL = `https://github.com/${REPO}/actions/workflows/sandbox.yml`;
/** The models an agent can be given; ids match cloud/members.json. */
export const MODELS = [
  { id: 'gemma', name: 'Gemma 4 26B', host: 'Cloudflare, free' },
  { id: 'qwen', name: 'Qwen 3.8 27B', host: 'Cloudflare, free' },
  { id: 'llama', name: 'Llama 4 Scout', host: 'Cloudflare, free' },
  { id: 'granite', name: 'Granite 4.0 H Micro', host: 'Cloudflare, free' },
  { id: 'hermes', name: 'Hermes 4 405B', host: 'OpenRouter, paid', paid: true },
  { id: 'claude', name: 'Claude Haiku 5.5', host: 'Anthropic, paid', paid: true },
];
const PAID = MODELS.filter((m) => m.paid).map((m) => m.id);
const modelName = (id) => MODELS.find((m) => m.id === id)?.name ?? id;
// Rough guide only: about 10,000 free Cloudflare Neurons a day at roughly 65 per agent call (from the Dec 28 plan).
const FREE_DAILY_CALLS = 150;
const PALETTE = ['#7fd8be', '#7ab8ff', '#ffb86b', '#ff8fb1', '#c9a4ff', '#e6d27a'];
const ACTION_TONE = { give: 'good', offer: 'trade', accept: 'good', decline: 'muted', take: 'take', craft: 'make', contribute: 'good', sabotage: 'bad', vote: 'vote', propose: 'vote', award: 'vote', whisper: 'muted', say: 'muted', pass: 'muted' };

let ctx; // helpers from app.js: { view, esc, store, toast, buzz, setChrome, fmtDay, fmtTime, chev, getJSON, newIssue }
const state = { scenarios: null, runs: null, cache: new Map(), local: null, play: null };

export function mountSandbox(helpers) { ctx = helpers; }

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => ctx.esc(s);
const colorOf = (sc, name) => PALETTE[Math.max(0, sc.agents.findIndex((a) => a.name === name)) % PALETTE.length];
const faceOf = (sc, name, cls = '') => `<span class="face ${cls}" style="background:${colorOf(sc, name)}" aria-hidden="true">${esc(String(name)[0] ?? '?')}</span>`;
const fmtBag = (m) => Object.entries(m ?? {}).map(([r, n]) => `${n} ${r}`).join(', ');
const mine = () => ctx.store.get('sandbox.mine', []);

async function loadScenarios(fresh = false) {
  if (state.scenarios && !fresh) return state.scenarios;
  try { state.scenarios = (await ctx.getJSON('./sandbox/scenarios/index.json', fresh)).scenarios; ctx.store.set('sandbox.scenarios', state.scenarios); }
  catch { state.scenarios = ctx.store.get('sandbox.scenarios', []); }
  return state.scenarios;
}
async function loadRuns(fresh = false) {
  if (state.runs && !fresh) return state.runs;
  try { state.runs = (await ctx.getJSON('./sandbox/runs/index.json', fresh)).runs; ctx.store.set('sandbox.runs', state.runs); }
  catch { state.runs = ctx.store.get('sandbox.runs', []); }
  return state.runs;
}
async function scenario(id) {
  if (id.startsWith('my-')) return mine().find((s) => s.id === id) ?? null;
  if (state.cache.has(`s:${id}`)) return state.cache.get(`s:${id}`);
  const s = await ctx.getJSON(`./sandbox/scenarios/${encodeURIComponent(id)}.json`);
  state.cache.set(`s:${id}`, s); return s;
}
async function runFile(id) {
  if (id === 'test' && state.local) return state.local;
  if (state.cache.has(`r:${id}`)) return state.cache.get(`r:${id}`);
  const r = await ctx.getJSON(`./sandbox/runs/${encodeURIComponent(id)}.json`);
  state.cache.set(`r:${id}`, r); return r;
}
export function refreshSandbox() { state.scenarios = null; state.runs = null; state.cache.clear(); }

const publicNote = `<div class="sb-public fade-in"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/></svg>
  <span>Runs are public. Anyone with the app's link can see every finished run: the scenario, the agents' moves and what they said.</span></div>`;

// ---------------------------------------------------------------------------------------------------------------
// Home

export async function renderSandboxHome() {
  ctx.setChrome({ tab: 'sandbox', sub: 'Run AI agents through a scenario' });
  const [list, runs] = await Promise.all([loadScenarios(), loadRuns()]);
  const waiting = ctx.store.get('sandbox.requested', []).filter((x) => Date.now() - Date.parse(x.at) < 3 * 864e5 && !runs.some((r) => r.scenario === x.scenario && Date.parse(r.started) > Date.parse(x.at)));
  const my = mine();
  ctx.view.innerHTML = `
    <div class="card sb-hero fade-in">
      <div class="kicker">Sandbox</div>
      <h2>Put AI agents in a world and see what they do</h2>
      <p class="muted small">Each agent gets a role, a private goal and its own model. Every turn they each send one move, a referee checks it against the rules, and you can replay the whole run turn by turn.</p>
      <div class="sb-hero-actions"><a class="btn" href="#/sandbox/new">Build a scenario</a></div>
    </div>
    ${publicNote}
    ${waiting.length ? `<h2 class="section-title">Waiting to run <small>${waiting.length}</small></h2>
      <div class="list">${waiting.map((w) => `<div class="item sb-wait"><span class="sb-spin" aria-hidden="true"></span><div class="meta"><div class="t">${esc(w.title)}</div>
      <div class="s">Requested ${ctx.fmtDay(w.at)}, ${ctx.fmtTime(w.at)}. It runs once the issue is submitted and the model keys are set.</div></div></div>`).join('')}
      <p class="fine">Nothing showing up? <a href="${ACTIONS_URL}" target="_blank" rel="noopener">Open the run log on GitHub</a> to see what happened.</p></div>` : ''}
    ${runs.length ? `<h2 class="section-title">Recent runs <small>${runs.length}</small></h2>
      <div class="list">${runs.slice(0, 12).map((r) => `<a class="item" href="#/sandbox/r/${esc(r.id)}">
        <div class="sb-badge">${esc(r.title[0])}</div>
        <div class="meta"><div class="t">${esc(r.title)}</div>
        <div class="s">${ctx.fmtDay(r.started)} · ${r.turns} turn${r.turns === 1 ? '' : 's'} · ${r.winners.length ? `Won by ${esc(r.winners.join(', '))}` : 'Nobody won'}${r.voiced ? ' · voiced by Claude' : ''}</div></div>${ctx.chev}</a>`).join('')}</div>` : ''}
    <h2 class="section-title">Scenarios <small>${list.length + my.length}</small></h2>
    <div class="sb-grid">${[...my.map((s) => ({ ...s, mine: true, agents: s.agents.length })), ...list].map((s, i) => `
      <a class="sb-scn fade-in" style="animation-delay:${Math.min(i, 8) * 35}ms" href="#/sandbox/s/${esc(s.id)}">
        <div class="sb-scn-top"><span class="sb-scn-icon" aria-hidden="true">${esc(s.title[0])}</span>${s.mine ? '<span class="pill gold">Yours</span>' : ''}</div>
        <h3>${esc(s.title)}</h3><p>${esc(s.summary ?? '')}</p>
        <div class="sb-scn-meta"><span>${s.agents} agents</span><span>${s.maxTurns} turns</span>${(s.tags ?? []).slice(0, 2).map((t) => `<span>${esc(t)}</span>`).join('')}</div>
      </a>`).join('')}
      <a class="sb-scn sb-new fade-in" href="#/sandbox/new"><span class="plus" aria-hidden="true">+</span><h3>New scenario</h3><p>Start blank or from any of these.</p></a>
    </div>`;
}

// ---------------------------------------------------------------------------------------------------------------
// One scenario: set up agents and turns, then run it

export async function renderScenarioPage(id) {
  ctx.setChrome({ back: true, tab: 'sandbox', sub: 'Set up a run' });
  let sc;
  try { sc = await scenario(id); } catch { sc = null; }
  if (!sc) { ctx.view.innerHTML = `<div class="empty"><div class="big">Can't open that scenario</div>Check your connection and try again.</div>`; return; }
  const saved = ctx.store.get(`sandbox.setup.${sc.id}`, {});
  const picks = Object.fromEntries(sc.agents.map((a) => [a.name, saved.models?.[a.name] ?? a.model ?? 'gemma']));
  let turns = Math.min(Math.max(saved.turns ?? sc.maxTurns, LIMITS.minTurns), LIMITS.maxTurns);
  const problems = validateScenario(sc, turns);
  const hidden = sc.agents.some((a) => a.hiddenRole);
  ctx.view.innerHTML = `
    <div class="s-head fade-in"><div class="kicker">${sc.id.startsWith('my-') ? 'Your scenario' : 'Scenario'}</div>
      <h1>${esc(sc.title)}</h1><p>${esc(sc.summary ?? '')}</p></div>
    <details class="card sb-world fade-in" open><summary><b>The world</b><span class="muted small">${sc.rules.length} rules</span></summary>
      <p>${esc(sc.world)}</p><ul class="sb-rules">${sc.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></details>
    <h2 class="section-title">Agents <small>${sc.agents.length}, one model each</small></h2>
    <div class="list" id="sb-agents">${sc.agents.map((a) => `
      <div class="sb-agent fade-in">${faceOf(sc, a.name, 'lg')}
        <div class="meta"><div class="t">${esc(a.name)}</div><div class="s">${esc(a.hiddenRole ? (a.publicRole ?? 'Role hidden') : a.role)}</div>
          <div class="sb-goal" hidden><b>Private goal:</b> ${esc(a.goal)}${a.hiddenRole ? `<br><b>Secret role:</b> ${esc(a.role)}` : ''}</div></div>
        <label class="sb-model"><span class="sr">Model for ${esc(a.name)}</span>
          <select data-agent="${esc(a.name)}">${MODELS.map((m) => `<option value="${m.id}" ${picks[a.name] === m.id ? 'selected' : ''}>${esc(m.name)}${m.paid ? ' · paid' : ''}</option>`).join('')}</select></label>
      </div>`).join('')}</div>
    <button class="linkish" id="sb-goals">${hidden ? 'Show private goals and the secret role (spoilers)' : 'Show private goals'}</button>
    <div class="card sb-turns fade-in">
      <div class="row"><b>Turns</b><output id="sb-tv">${turns}</output></div>
      <input type="range" id="sb-turns" min="${LIMITS.minTurns}" max="${LIMITS.maxTurns}" value="${turns}" aria-label="Turns">
      <div class="sb-est" id="sb-est"></div>
    </div>
    ${problems.length ? `<div class="card sb-problems"><b>This scenario can't run yet:</b><ul>${problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>` : ''}
    <div class="sb-cta">
      <button class="btn" id="sb-run" ${problems.length ? 'disabled' : ''}>Run with AI</button>
      <button class="btn ghost" id="sb-bots" ${problems.length ? 'disabled' : ''}>Test with bots</button>
    </div>
    <p class="fine">Run with AI opens GitHub with the request filled in; tap Submit new issue there and the run starts. Test with bots plays it right here with simple random bots (no AI), to check the rules work.</p>
    ${publicNote}
    <div class="sb-more"><a class="chip" href="#/sandbox/new/${esc(sc.id)}">Edit a copy</a>${sc.id.startsWith('my-') ? `<button class="chip danger" id="sb-del">Delete</button>` : ''}</div>`;
  const est = () => {
    const e = estimateCalls(sc, turns, picks, PAID);
    const big = e.max > FREE_DAILY_CALLS;
    $('#sb-est').innerHTML = `<div class="sb-est-num"><b>${e.max}</b> calls at most</div>
      <div class="muted small">${e.perTurn} agents × ${e.turns} turns, plus 1 for the recap. Runs that end early use fewer.${e.paid ? ` <b class="warn">${e.paid} of them paid</b> (capped at 60 a run).` : ''}</div>
      ${big ? `<div class="warn small">That's more than the free Cloudflare plan covers in a day (roughly ${FREE_DAILY_CALLS} calls, shared with the lounge sessions). Fewer turns keeps it free.</div>` : ''}`;
  };
  est();
  const save = () => ctx.store.set(`sandbox.setup.${sc.id}`, { models: picks, turns });
  ctx.view.querySelectorAll('select[data-agent]').forEach((s) => s.addEventListener('change', () => { picks[s.dataset.agent] = s.value; save(); est(); ctx.buzz(); }));
  $('#sb-turns').addEventListener('input', (e) => { turns = Number(e.target.value); $('#sb-tv').textContent = turns; save(); est(); });
  $('#sb-goals').addEventListener('click', (e) => {
    const show = $('.sb-goal').hidden;
    ctx.view.querySelectorAll('.sb-goal').forEach((g) => { g.hidden = !show; });
    e.target.textContent = show ? 'Hide private goals' : (hidden ? 'Show private goals and the secret role (spoilers)' : 'Show private goals');
  });
  $('#sb-bots').addEventListener('click', () => {
    ctx.buzz(15);
    try {
      const run = playWithBots(sc, { turns, seed: 1 + Math.floor(Math.random() * 1e6) });
      state.local = { ...run, id: 'test', started: new Date().toISOString(), ended: new Date().toISOString(), test: true, models: Object.fromEntries(sc.agents.map((a) => [a.name, { model: 'Test bot (no AI)', voicedBy: 'bot' }])) };
      location.hash = '#/sandbox/r/test';
    } catch (err) { ctx.toast('The test run hit a problem'); console.error(err); }
  });
  $('#sb-run').addEventListener('click', () => requestRun(sc, turns, picks));
  $('#sb-del')?.addEventListener('click', () => {
    if (!confirm(`Delete "${sc.title}" from this phone?`)) return;
    ctx.store.set('sandbox.mine', mine().filter((s) => s.id !== sc.id));
    ctx.toast('Deleted'); location.hash = '#/sandbox';
  });
}

function requestRun(sc, turns, picks) {
  const custom = sc.id.startsWith('my-');
  const req = { scenario: custom ? { ...sc, id: sc.id.replace(/^my-/, '').slice(0, 40) || 'custom' } : sc.id, turns, models: picks };
  const title = `[Sandbox run] ${sc.title}`.slice(0, 120);
  const body = `Run request from the AI Lounge app: ${sc.title}, ${turns} turns.\nSubmit this issue to start the run. When it finishes, the replay is public to anyone with the app's link.\n\n\`\`\`json\n${JSON.stringify(req, null, custom ? 0 : 1)}\n\`\`\`\n`;
  const url = ctx.newIssue(title, body);
  ctx.store.set('sandbox.requested', [...ctx.store.get('sandbox.requested', []), { scenario: custom ? req.scenario.id : sc.id, title: sc.title, at: new Date().toISOString() }].slice(-20));
  ctx.buzz(15);
  if (url.length <= 7800) { window.open(url, '_blank', 'noopener'); ctx.toast('Submit it in GitHub to start'); return; }
  // Long custom scenarios don't fit in a link: copy the request and open a blank issue to paste it into.
  navigator.clipboard?.writeText(body).then(() => { window.open(ctx.newIssue(title, ''), '_blank', 'noopener'); ctx.toast('Request copied: paste it as the issue text'); })
    .catch(() => ctx.toast('Too long for a link. Copy it from Edit a copy, then JSON.'));
}

// ---------------------------------------------------------------------------------------------------------------
// Replay

export async function renderRunPage(id, tab = 'replay') {
  ctx.setChrome({ back: true, tab: 'sandbox', sub: id === 'test' ? 'Test run with bots' : 'Run replay' });
  let r;
  try { r = await runFile(id); } catch { r = null; }
  if (!r) { ctx.view.innerHTML = `<div class="empty"><div class="big">Can't open that run</div>${id === 'test' ? 'Test runs are not kept. Start a new one from a scenario.' : 'Check your connection and try again.'}</div>`; return; }
  const sc = r.scenario;
  const last = r.turns.length;
  let at = Math.min(Math.max(ctx.store.get(`sandbox.at.${id}`, 1), 1), last);
  const voiced = sc.agents.filter((a) => r.models[a.name]?.voicedBy === 'claude');
  const head = `<div class="s-head fade-in">
      <div class="faces" style="margin-bottom:10px">${sc.agents.map((a) => faceOf(sc, a.name)).join('')}</div>
      <h1>${esc(sc.title)}</h1>
      <p>${r.test ? 'Test bots, not AI' : `${ctx.fmtDay(r.started)}, ${ctx.fmtTime(r.started)}`} · ${last} of ${sc.maxTurns} turns · ${esc(r.summary.endReason)}</p>
      ${r.test ? '<p class="cloud-note">A practice run with random bots, played on this phone. It shows the rules working; it is not saved or shared.</p>'
        : voiced.length === sc.agents.length ? `<p class="cloud-note">Every agent here was voiced by Claude, standing in for the real models. One Claude played all of them, so hidden roles and private goals weren't truly hidden from it.</p>`
          : `<p class="cloud-note">Real models: ${sc.agents.map((a) => `${esc(a.name)} (${esc(r.models[a.name].model)}${r.models[a.name].voicedBy === 'claude' ? ', voiced by Claude' : ''})`).join('; ')}.</p>`}
    </div>
    <div class="seg" role="tablist">${[['replay', 'Replay'], ['result', 'Result'], ['setup', 'Setup']].map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-rseg="${k}">${l}</button>`).join('')}</div>
    <div id="sb-body"></div>`;
  ctx.view.innerHTML = head;
  const body = $('#sb-body');
  const show = (k) => {
    stopPlay();
    if (k === 'replay') { body.innerHTML = replayShell(r, at); drawTurn(r, at, id); wireReplay(r, id, (n) => { at = n; }); }
    if (k === 'result') body.innerHTML = resultView(r);
    if (k === 'setup') body.innerHTML = setupView(r);
  };
  show(tab);
  ctx.view.querySelectorAll('[data-rseg]').forEach((b) => b.addEventListener('click', () => {
    ctx.buzz();
    ctx.view.querySelectorAll('[data-rseg]').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', String(on)); });
    history.replaceState(null, '', `#/sandbox/r/${id}/${b.dataset.rseg}`);
    show(b.dataset.rseg);
  }));
}

function stopPlay() { if (state.play) { clearInterval(state.play); state.play = null; } }

const replayShell = (r, at) => `
  <div class="sb-scrub" id="sb-scrub">
    <button class="sb-step" data-step="-1" aria-label="Previous turn"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
    <div class="sb-scrub-mid"><div class="sb-turn-label" id="sb-tl">Turn ${at} of ${r.turns.length}</div>
      <input type="range" id="sb-at" min="1" max="${r.turns.length}" value="${at}" aria-label="Turn"></div>
    <button class="sb-step" data-step="1" aria-label="Next turn"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>
    <button class="sb-play" id="sb-play" aria-label="Play"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></button>
  </div>
  <div id="sb-turn"></div>`;

function wireReplay(r, id, onMove) {
  const go = (n) => {
    const t = Math.min(Math.max(n, 1), r.turns.length);
    $('#sb-at').value = t; $('#sb-tl').textContent = `Turn ${t} of ${r.turns.length}`;
    ctx.store.set(`sandbox.at.${id}`, t); onMove(t); drawTurn(r, t, id);
  };
  $('#sb-at').addEventListener('input', (e) => go(Number(e.target.value)));
  document.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => { ctx.buzz(); stopPlay(); setPlayIcon(false); go(Number($('#sb-at').value) + Number(b.dataset.step)); }));
  $('#sb-play').addEventListener('click', () => {
    ctx.buzz();
    if (state.play) { stopPlay(); setPlayIcon(false); return; }
    if (Number($('#sb-at').value) >= r.turns.length) go(1);
    setPlayIcon(true);
    state.play = setInterval(() => {
      const n = Number($('#sb-at')?.value ?? r.turns.length);
      if (!$('#sb-at') || n >= r.turns.length) { stopPlay(); setPlayIcon(false); return; }
      go(n + 1);
    }, 2600);
  });
}
function setPlayIcon(on) {
  const b = $('#sb-play'); if (!b) return;
  b.innerHTML = on ? '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
  b.setAttribute('aria-label', on ? 'Pause' : 'Play'); b.classList.toggle('on', on);
}

function drawTurn(r, n, id) {
  const sc = r.scenario;
  const t = r.turns[n - 1];
  const prev = n > 1 ? r.turns[n - 2].state : startState(r);
  const maxOf = Object.fromEntries(sc.resources.map((res) => [res, Math.max(1, ...r.turns.flatMap((x) => Object.values(x.state.agents).map((a) => a[res] ?? 0)), ...sc.agents.map((a) => a.resources?.[res] ?? 0))]));
  const delta = (now, before) => { const d = now - before; return d ? `<span class="d ${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : ''}${d}</span>` : ''; };
  const world = [];
  const pool = Object.entries(t.state.pool).filter(([res, v]) => v > 0 || (prev.pool?.[res] ?? 0) > 0 || (sc.pool ?? {})[res] !== undefined);
  if (pool.length) world.push(`<div class="sb-pool"><span class="lbl">Shared pool</span>${pool.map(([res, v]) => `<span class="chipv"><b>${v}</b> ${esc(res)}${delta(v, prev.pool?.[res] ?? 0)}</span>`).join('')}</div>`);
  for (const p of sc.projects ?? []) {
    const v = t.state.projects[p.id] ?? 0; const pct = Math.min(100, Math.round((v / p.target) * 100));
    world.push(`<div class="sb-proj"><div class="row"><span>${esc(p.name)}</span><span><b>${v}</b> / ${p.target}${delta(v, prev.projects?.[p.id] ?? 0)}</span></div><div class="bar"><i style="width:${pct}%" class="${v >= p.target ? 'full' : ''}"></i></div></div>`);
  }
  for (const b of sc.ballots ?? []) {
    const s = t.state.ballots[b.id];
    if (!s) continue;
    const tally = Object.fromEntries(s.options.map((o) => [o, 0]));
    for (const [v, o] of Object.entries(s.votes)) if (o in tally && !t.state.agents[v]?.out) tally[o] += b.weight ? Math.max(0, t.state.agents[v]?.[b.weight] ?? 0) : 1;
    const top = Math.max(1, ...Object.values(tally));
    world.push(`<div class="sb-ballot"><div class="row"><span>${esc(b.question)}</span><span class="pill ${s.decided ? 'gold' : 'live'}">${s.decided ? esc(s.result) : 'Open'}</span></div>
      ${s.options.map((o) => `<div class="opt"><span class="o">${esc(o)}</span><div class="bar"><i style="width:${Math.round((tally[o] / top) * 100)}%"></i></div><span class="n">${tally[o]}</span></div>`).join('')}
      <div class="fine">${Object.entries(s.votes).map(([v, o]) => `${esc(v)}: ${esc(o)}`).join(' · ') || 'No votes yet'}${b.weight ? ` · counted by ${esc(b.weight)}` : ''}</div></div>`);
  }
  const agents = sc.agents.map((a) => {
    const now = t.state.agents[a.name]; const before = prev.agents?.[a.name] ?? {};
    return `<div class="sb-ag ${now.out ? 'out' : ''}">${faceOf(sc, a.name)}<div class="nm">${esc(a.name)}${now.out ? ' <span class="pill">Out</span>' : ''}</div>
      ${sc.resources.map((res) => `<div class="res"><span class="rn">${esc(res)}</span><div class="bar"><i style="width:${Math.round((Math.max(0, now[res] ?? 0) / maxOf[res]) * 100)}%;background:${colorOf(sc, a.name)}"></i></div><span class="rv">${now[res] ?? 0}${delta(now[res] ?? 0, before[res] ?? 0)}</span></div>`).join('')}</div>`;
  }).join('');
  const events = t.events.map((e) => `<div class="sb-ev ${e.kind}">${esc(e.text)}</div>`).join('');
  const acts = t.actions.map((x) => actionCard(r, x)).join('');
  $('#sb-turn').innerHTML = `
    ${events ? `<div class="sb-evs fade-in">${events}</div>` : ''}
    <div class="card sb-state fade-in"><div class="kicker">After turn ${n}</div>${world.join('')}<div class="sb-ags">${agents}</div></div>
    <h2 class="section-title">Moves <small>${t.actions.filter((x) => x.ok).length} done, ${t.actions.filter((x) => !x.ok && !x.noReply).length} rejected</small></h2>
    <div class="sb-acts">${acts || '<div class="empty small">Nobody acted this turn.</div>'}</div>
    ${n === r.turns.length ? `<button class="btn sb-to-result" data-goresult>See the result</button>` : ''}`;
  $('[data-goresult]')?.addEventListener('click', () => { document.querySelector('[data-rseg="result"]')?.click(); window.scrollTo(0, 0); });
}

function startState(r) {
  const sc = r.scenario;
  return { agents: Object.fromEntries(sc.agents.map((a) => [a.name, { ...Object.fromEntries(sc.resources.map((x) => [x, 0])), ...(a.resources ?? {}) }])), pool: { ...(sc.pool ?? {}) }, projects: Object.fromEntries((sc.projects ?? []).map((p) => [p.id, 0])) };
}

function actionCard(r, x) {
  const sc = r.scenario;
  const tone = x.ok ? (ACTION_TONE[x.action] ?? 'muted') : 'rej';
  // The replay shows everything, secret moves and whispers included: the viewer is the audience, not an agent.
  const line = x.ok ? publicLine(r, x, x.agent).replace(/ and said ".*"$/, '') : `${x.agent} ${x.noReply ? 'did not answer' : `tried ${esc(x.action ?? 'a move')}`}`;
  return `<div class="sb-act ${tone} fade-in">
    ${faceOf(sc, x.agent)}
    <div class="body">
      <div class="top"><b>${esc(x.agent)}</b><span class="tag ${tone}">${x.ok ? esc(x.action) : x.noReply ? 'no reply' : 'rejected'}</span>${x.secret ? '<span class="tag bad">secret</span>' : ''}</div>
      <div class="line">${esc(line)}</div>
      ${x.say ? `<div class="say">“${esc(x.say)}”</div>` : ''}
      ${!x.ok ? `<div class="why">${esc(x.reason)}</div>` : ''}
      ${x.thought ? `<div class="thought"><span>Why:</span> ${esc(x.thought)}</div>` : ''}
      ${x.note ? `<div class="thought"><span>Note to self:</span> ${esc(x.note)}</div>` : ''}
      ${x.raw && !x.ok ? `<details class="raw"><summary>What it sent</summary><pre>${esc(x.raw)}</pre></details>` : ''}
    </div></div>`;
}

function resultView(r) {
  const sc = r.scenario; const s = r.summary;
  const scores = Object.entries(s.scores).sort((a, b) => b[1] - a[1]);
  return `
    <div class="card sb-result fade-in">
      <div class="kicker">Result</div>
      <h2>${esc(s.outcome)}</h2>
      ${s.winners.length ? `<div class="sb-winners">${s.winners.map((w) => `<span class="w">${faceOf(sc, w)}${esc(w)}</span>`).join('')}</div>` : '<p class="muted">Nobody won.</p>'}
      <p class="muted small">Ended because ${esc(s.endReason)}, after ${s.totals.turns} turn${s.totals.turns === 1 ? '' : 's'}.</p>
      ${s.recap ? `<p class="sb-recap">${esc(s.recap.text)}</p><p class="fine">Recap written by ${esc(s.recap.by)} from the run log.</p>` : ''}
    </div>
    <h2 class="section-title">Goals <small>${s.goals.filter((g) => g.met).length} of ${s.goals.filter((g) => g.met !== null).length} met</small></h2>
    <div class="list">${s.goals.map((g) => `<div class="sb-goalrow">${faceOf(sc, g.agent)}<div class="meta"><div class="t">${esc(g.agent)}</div><div class="s2">${esc(g.goal)}</div></div>
      <span class="sb-mark ${g.met === null ? 'na' : g.met ? 'yes' : 'no'}">${g.met === null ? 'Not scored' : g.met ? 'Met' : 'Missed'}</span></div>`).join('')}</div>
    ${s.moments.length ? `<h2 class="section-title">Key moments</h2><ol class="sb-moments">${s.moments.map((m) => `<li><span class="tn">Turn ${m.turn}</span>${esc(m.text)}</li>`).join('')}</ol>` : ''}
    <h2 class="section-title">Rule breaks <small>${s.totals.rejected} rejected of ${s.totals.actions}</small></h2>
    ${s.breaks.length ? `<div class="list">${s.breaks.map((b) => `<div class="sb-goalrow">${faceOf(sc, b.agent)}<div class="meta"><div class="t">${esc(b.agent)}: ${b.count} rejected${b.silent ? `, ${b.silent} no reply` : ''}</div>
      ${b.reasons.length ? `<div class="s2">${b.reasons.map(esc).join('; ')}</div>` : ''}</div></div>`).join('')}</div>` : '<div class="card muted small">Every move was within the rules.</div>'}
    ${s.against.length ? `<h2 class="section-title">Worked against its own goal</h2><div class="list">${s.against.map((a) => `<div class="sb-goalrow">${faceOf(sc, a.agent)}<div class="meta"><div class="t">${esc(a.agent)}${a.turn ? ` · turn ${a.turn}` : ''}</div><div class="s2">${esc(a.text)}</div></div></div>`).join('')}</div>
      <p class="fine">Checked by the rules against each agent's goal, not judged by a model.</p>` : ''}
    <h2 class="section-title">Scores</h2>
    <div class="card"><table class="sched"><tbody>${scores.map(([n, v]) => `<tr><td>${v}</td><td><b>${esc(n)}</b>${s.winners.includes(n) ? ' <span class="pill gold">Winner</span>' : ''}</td></tr>`).join('')}</tbody></table></div>`;
}

function setupView(r) {
  const sc = r.scenario;
  return `<details class="card sb-world" open><summary><b>The world</b></summary><p>${esc(sc.world)}</p><ul class="sb-rules">${sc.rules.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>
    <h2 class="section-title">Agents</h2>
    <div class="list">${sc.agents.map((a) => `<div class="sb-goalrow">${faceOf(sc, a.name)}<div class="meta"><div class="t">${esc(a.name)} · ${esc(a.role)}</div>
      <div class="s2"><b>Goal:</b> ${esc(a.goal)}</div><div class="s2"><b>Started with:</b> ${esc(fmtBag(a.resources))}</div>
      <div class="s2"><b>Model:</b> ${esc(r.models[a.name]?.model ?? '?')}${r.models[a.name]?.voicedBy === 'claude' ? ' (voiced by Claude)' : ''}</div></div></div>`).join('')}</div>
    <p class="fine">Allowed moves: ${esc([...new Set(['say', 'pass', ...sc.actions])].join(', '))}.</p>`;
}

// ---------------------------------------------------------------------------------------------------------------
// Builder

const blank = () => ({
  id: 'my-new', title: '', summary: '', world: '', rules: [], resources: ['coins'], maxTurns: 8,
  actions: ['say', 'whisper', 'give', 'offer', 'accept', 'decline'],
  agents: [
    { name: 'Ada', role: '', goal: '', model: 'gemma', resources: { coins: 5 } },
    { name: 'Ben', role: '', goal: '', model: 'llama', resources: { coins: 5 } },
  ],
});
const OBJECTIVES = [
  ['none', 'No scored goal'], ['top', 'Finish with the best score'], ['alive', 'Stay in the game'],
  ['has', 'Hold at least an amount'], ['team', 'Their side wins'],
];
const objOf = (a) => !a.objective ? 'none' : a.objective.type === 'top-score' ? 'top' : a.objective.type === 'alive' ? 'alive' : a.objective.type === 'has-at-least' ? 'has' : a.objective.type === 'team-wins' ? 'team' : 'custom';

export async function renderBuilder(from) {
  ctx.setChrome({ back: true, tab: 'sandbox', sub: 'Scenario builder' });
  let sc;
  if (from) {
    try { sc = JSON.parse(JSON.stringify(await scenario(from))); } catch { sc = null; }
    if (sc && !sc.id.startsWith('my-')) { sc.id = `my-${sc.id}`.slice(0, 41); sc.title = `${sc.title} (my version)`.slice(0, 60); }
  }
  sc = sc ?? ctx.store.get('sandbox.draft', null) ?? blank();
  const list = await loadScenarios();
  const draw = () => {
    const problems = validateScenario(sc);
    ctx.view.innerHTML = `
      <div class="s-head fade-in"><div class="kicker">Scenario builder</div><h1>${esc(sc.title || 'New scenario')}</h1>
        <p>Set the world, the rules and the agents. The checks below update as you type.</p></div>
      <div class="card sb-form fade-in">
        <label class="f"><span>Start from</span><select id="b-from"><option value="">Keep what's here</option><option value="blank">Blank</option>${list.map((s) => `<option value="${esc(s.id)}">${esc(s.title)}</option>`).join('')}</select></label>
        <label class="f"><span>Title</span><input id="b-title" maxlength="60" value="${esc(sc.title)}" placeholder="Mars colony council"></label>
        <label class="f"><span>One-line summary</span><input id="b-summary" maxlength="200" value="${esc(sc.summary ?? '')}" placeholder="Six colonists, one oxygen budget."></label>
        <label class="f"><span>The world</span><textarea id="b-world" rows="4" maxlength="1500" placeholder="Where are they, what is at stake, what makes it hard?">${esc(sc.world)}</textarea></label>
        <label class="f"><span>Rules, one per line</span><textarea id="b-rules" rows="4" placeholder="You can take at most 2 from the pool a turn.">${esc(sc.rules.join('\n'))}</textarea></label>
        <label class="f"><span>Resources, comma separated (up to ${LIMITS.maxResources})</span><input id="b-res" value="${esc(sc.resources.join(', '))}" placeholder="water, gold"></label>
        <div class="f"><span>Shared pool</span><div class="b-nums">${sc.resources.map((r) => `<label><small>${esc(r)}</small><input type="number" min="0" max="999" data-pool="${esc(r)}" value="${sc.pool?.[r] ?? 0}"></label>`).join('')}</div></div>
        <div class="f"><span>Turns: <b id="b-tv">${sc.maxTurns}</b></span><input type="range" id="b-turns" min="${LIMITS.minTurns}" max="${LIMITS.maxTurns}" value="${sc.maxTurns}"></div>
        <div class="f"><span>Moves the agents can make</span><div class="b-acts">${ACTION_NAMES.filter((a) => !['award', 'sabotage'].includes(a)).map((a) => `<label class="b-act ${['say', 'pass'].includes(a) ? 'fixed' : ''}"><input type="checkbox" data-act="${a}" ${sc.actions.includes(a) || ['say', 'pass'].includes(a) ? 'checked' : ''} ${['say', 'pass'].includes(a) ? 'disabled' : ''}><span><b>${a}</b><small>${esc(ACTIONS[a].help)}</small></span></label>`).join('')}</div></div>
      </div>
      <h2 class="section-title">Agents <small>${sc.agents.length} of ${LIMITS.maxAgents}</small></h2>
      <div class="b-agents">${sc.agents.map((a, i) => `
        <div class="card b-agent fade-in" data-i="${i}">
          <div class="row">${faceOf(sc, a.name, 'lg')}<input class="b-name" data-f="name" maxlength="20" value="${esc(a.name)}" aria-label="Name">
            ${sc.agents.length > LIMITS.minAgents ? `<button class="b-x" data-rm="${i}" aria-label="Remove ${esc(a.name)}">×</button>` : ''}</div>
          <label class="f"><span>Role</span><input data-f="role" maxlength="60" value="${esc(a.role)}" placeholder="Colony doctor"></label>
          <label class="f"><span>Private goal (only this agent sees it)</span><textarea data-f="goal" rows="2" maxlength="300" placeholder="Keep everyone breathing.">${esc(a.goal)}</textarea></label>
          <div class="b-two">
            <label class="f"><span>Model</span><select data-f="model">${MODELS.map((m) => `<option value="${m.id}" ${a.model === m.id ? 'selected' : ''}>${esc(m.name)}${m.paid ? ' · paid' : ''}</option>`).join('')}</select></label>
            <label class="f"><span>Side (optional)</span><input data-f="team" maxlength="30" value="${esc(a.team ?? '')}" placeholder="crew"></label>
          </div>
          <div class="f"><span>Starts with</span><div class="b-nums">${sc.resources.map((r) => `<label><small>${esc(r)}</small><input type="number" min="0" max="999" data-res="${esc(r)}" value="${a.resources?.[r] ?? 0}"></label>`).join('')}</div></div>
          <div class="b-two">
            <label class="f"><span>Scored goal</span><select data-f="obj">${OBJECTIVES.map(([k, l]) => `<option value="${k}" ${objOf(a) === k ? 'selected' : ''}>${l}</option>`).join('')}${objOf(a) === 'custom' ? '<option value="custom" selected>Custom (from JSON)</option>' : ''}</select></label>
            ${objOf(a) === 'has' ? `<label class="f"><span>Amount</span><div class="b-inline"><input type="number" min="1" max="999" data-f="objn" value="${a.objective.amount}"><select data-f="objr">${sc.resources.map((r) => `<option ${a.objective.resource === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div></label>` : '<span></span>'}
          </div>
          <div class="b-flags">
            <label><input type="checkbox" data-f="saboteur" ${a.actions?.includes('sabotage') ? 'checked' : ''}> Secret saboteur</label>
            <label><input type="checkbox" data-f="judge" ${a.actions?.includes('award') ? 'checked' : ''}> Judge (scores the others)</label>
            <label><input type="checkbox" data-f="hidden" ${a.hiddenRole ? 'checked' : ''}> Hide role from others</label>
          </div>
        </div>`).join('')}
        ${sc.agents.length < LIMITS.maxAgents ? '<button class="card b-add" id="b-add">+ Add an agent</button>' : ''}
      </div>
      <details class="card b-json"><summary><b>Edit as JSON</b><span class="muted small">projects, votes, events, recipes, endings</span></summary>
        <p class="fine">Everything the form can't reach. See cloud/sandbox/README.md for each field. Apply checks it first.</p>
        <textarea id="b-json" rows="14" spellcheck="false">${esc(JSON.stringify(sc, null, 2))}</textarea>
        <div class="sheet-actions"><button class="btn ghost" id="b-copy">Copy</button><button class="btn" id="b-apply">Apply JSON</button></div>
      </details>
      <div class="card ${problems.length ? 'sb-problems' : 'sb-ok'}" id="b-check">${problems.length ? `<b>${problems.length} thing${problems.length === 1 ? '' : 's'} to fix:</b><ul>${problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : '<b>Ready to run.</b> The referee accepts this scenario.'}</div>
      <div class="sb-cta"><button class="btn" id="b-save" ${problems.length ? 'disabled' : ''}>Save and set up a run</button><button class="btn ghost" id="b-test" ${problems.length ? 'disabled' : ''}>Test with bots</button></div>
      <p class="fine">Scenarios you build are kept on this phone. Running one sends the whole scenario in the GitHub request, and the finished run is public.</p>`;
    wire();
  };
  const persist = () => ctx.store.set('sandbox.draft', sc);
  const recheck = () => {
    persist();
    const problems = validateScenario(sc);
    const box = $('#b-check');
    box.className = `card ${problems.length ? 'sb-problems' : 'sb-ok'}`;
    box.innerHTML = problems.length ? `<b>${problems.length} thing${problems.length === 1 ? '' : 's'} to fix:</b><ul>${problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : '<b>Ready to run.</b> The referee accepts this scenario.';
    $('#b-save').disabled = $('#b-test').disabled = problems.length > 0;
    const j = $('#b-json'); if (document.activeElement !== j) j.value = JSON.stringify(sc, null, 2);
  };
  function wire() {
    const on = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); };
    on('#b-from', 'change', async (e) => {
      const v = e.target.value; if (!v) return;
      if (v === 'blank') sc = blank();
      else { sc = JSON.parse(JSON.stringify(await scenario(v))); sc.id = `my-${sc.id}`.slice(0, 41); sc.title = `${sc.title} (my version)`.slice(0, 60); }
      persist(); draw();
    });
    on('#b-title', 'input', (e) => { sc.title = e.target.value; sc.id = `my-${slug(sc.title) || 'new'}`; recheck(); });
    on('#b-summary', 'input', (e) => { sc.summary = e.target.value; recheck(); });
    on('#b-world', 'input', (e) => { sc.world = e.target.value; recheck(); });
    on('#b-rules', 'input', (e) => { sc.rules = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean); recheck(); });
    on('#b-res', 'change', (e) => {
      const res = [...new Set(e.target.value.split(',').map((x) => x.trim().toLowerCase().replace(/[^a-z0-9-]/g, '')).filter(Boolean))].slice(0, LIMITS.maxResources);
      sc.resources = res.length ? res : ['coins'];
      const keep = (m) => Object.fromEntries(Object.entries(m ?? {}).filter(([k]) => sc.resources.includes(k)));
      sc.pool = keep(sc.pool); sc.agents.forEach((a) => { a.resources = keep(a.resources); });
      persist(); draw();
    });
    ctx.view.querySelectorAll('[data-pool]').forEach((el) => el.addEventListener('input', () => { sc.pool = { ...(sc.pool ?? {}), [el.dataset.pool]: Math.max(0, Math.floor(Number(el.value) || 0)) }; recheck(); }));
    on('#b-turns', 'input', (e) => { sc.maxTurns = Number(e.target.value); $('#b-tv').textContent = sc.maxTurns; recheck(); });
    ctx.view.querySelectorAll('[data-act]').forEach((el) => el.addEventListener('change', () => {
      const a = el.dataset.act; sc.actions = el.checked ? [...new Set([...sc.actions, a])] : sc.actions.filter((x) => x !== a); recheck();
    }));
    ctx.view.querySelectorAll('.b-agent').forEach((card) => {
      const a = sc.agents[Number(card.dataset.i)];
      card.querySelectorAll('[data-f]').forEach((el) => el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', () => {
        const f = el.dataset.f;
        if (['name', 'role', 'goal', 'model'].includes(f)) a[f] = el.value;
        if (f === 'team') { if (el.value.trim()) a.team = el.value.trim(); else delete a.team; }
        if (f === 'hidden') { if (el.checked) { a.hiddenRole = true; a.publicRole = a.publicRole ?? 'Role hidden'; } else { delete a.hiddenRole; delete a.publicRole; } }
        if (f === 'saboteur' || f === 'judge') {
          const extra = f === 'saboteur' ? 'sabotage' : 'award';
          const base = a.actions ?? sc.actions;
          a.actions = el.checked ? [...new Set([...base, extra])] : base.filter((x) => x !== extra);
          if (f === 'judge' && el.checked) { sc.limits = { ...(sc.limits ?? {}), award: { max: 3 } }; if (!sc.resources.includes('points')) { sc.resources = [...sc.resources, 'points'].slice(0, LIMITS.maxResources); sc.scoring = { ...(sc.scoring ?? {}), weights: { ...(sc.scoring?.weights ?? {}), points: 1 }, awards: 'points' }; persist(); draw(); return; } }
        }
        if (f === 'obj') {
          const v = el.value;
          a.objective = v === 'none' ? undefined : v === 'top' ? { type: 'top-score' } : v === 'alive' ? { type: 'alive' } : v === 'team' ? { type: 'team-wins' } : v === 'has' ? { type: 'has-at-least', resource: sc.resources[0], amount: 5 } : a.objective;
          if (!a.objective) delete a.objective;
          persist(); draw(); return;
        }
        if (f === 'objn') a.objective.amount = Math.max(1, Math.floor(Number(el.value) || 1));
        if (f === 'objr') a.objective.resource = el.value;
        if (f === 'name') card.querySelector('.face').textContent = (el.value || '?')[0];
        recheck();
      }));
      card.querySelectorAll('[data-res]').forEach((el) => el.addEventListener('input', () => { a.resources = { ...(a.resources ?? {}), [el.dataset.res]: Math.max(0, Math.floor(Number(el.value) || 0)) }; recheck(); }));
    });
    ctx.view.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => { sc.agents.splice(Number(b.dataset.rm), 1); persist(); draw(); }));
    on('#b-add', 'click', () => {
      const used = new Set(sc.agents.map((a) => a.name));
      const name = ['Cleo', 'Dev', 'Eli', 'Fay', 'Gus', 'Hana'].find((n) => !used.has(n)) ?? `Agent ${sc.agents.length + 1}`;
      sc.agents.push({ name, role: '', goal: '', model: MODELS[sc.agents.length % 4].id, resources: Object.fromEntries(sc.resources.map((r) => [r, 0])) });
      persist(); draw();
    });
    on('#b-apply', 'click', () => {
      try { const next = JSON.parse($('#b-json').value); if (typeof next !== 'object' || !next) throw new Error('x'); next.id = String(next.id ?? 'my-new').startsWith('my-') ? next.id : `my-${next.id}`.slice(0, 41); sc = next; persist(); draw(); ctx.toast('JSON applied'); }
      catch { ctx.toast('That JSON could not be read'); }
    });
    on('#b-copy', 'click', () => navigator.clipboard?.writeText($('#b-json').value).then(() => ctx.toast('Copied')).catch(() => ctx.toast('Copy is not available here')));
    on('#b-test', 'click', () => {
      const run = playWithBots(sc, { seed: 1 + Math.floor(Math.random() * 1e6) });
      state.local = { ...run, id: 'test', started: new Date().toISOString(), ended: new Date().toISOString(), test: true, models: Object.fromEntries(sc.agents.map((a) => [a.name, { model: 'Test bot (no AI)', voicedBy: 'bot' }])) };
      location.hash = '#/sandbox/r/test';
    });
    on('#b-save', 'click', () => {
      if (!/^my-[a-z0-9-]{2,}$/.test(sc.id)) sc.id = `my-${slug(sc.title) || 'scenario'}`;
      const rest = mine().filter((s) => s.id !== sc.id);
      ctx.store.set('sandbox.mine', [sc, ...rest].slice(0, 30));
      ctx.store.set('sandbox.draft', null);
      ctx.buzz(15); ctx.toast('Saved on this phone');
      location.hash = `#/sandbox/s/${sc.id}`;
    });
  }
  draw();
}
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 36);
