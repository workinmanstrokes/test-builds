// AI Lounge sandbox: the scenario referee. Plain JavaScript with no dependencies, so the same rules run in the
// GitHub Actions runner (src/sandbox/run.ts), in a Claude session that voices the agents (src/sandbox/voice.ts)
// and in the phone app (scenario builder checks and test-bot previews).
//
// A scenario is a JSON file (cloud/sandbox/scenarios/*.json): a world, rules, resources, 2-6 agents with a role,
// a private goal and starting resources, and stop conditions. A run is played in turns. At the start of a turn
// scheduled events happen; then every agent still in sends ONE action as JSON, all seeing the same state; the
// referee checks each action against the rules in a rotating order and applies it, or rejects it with a reason.
// Rejected actions are logged as they came in and never fixed up. A run ends at a stop condition or the turn limit
// and gets a summary: who won, key moments, rule breaks and moves that worked against an agent's own goal.

export const ENGINE_VERSION = 1;
export const LIMITS = { minAgents: 2, maxAgents: 6, minTurns: 3, maxTurns: 30, maxResources: 6, maxOptions: 6, maxOffersOpen: 3, offerLife: 2, textMax: 280, noteMax: 140, thoughtMax: 240 };

/** Every action the referee knows. `say` and `pass` are always allowed; the rest only where a scenario turns them on. */
export const ACTIONS = {
  say: { args: 'say', help: 'Speak to everyone.', example: { action: 'say', say: 'I think we should share the water.' } },
  whisper: { args: 'to, text', help: 'A private message to one agent. Others only see that you whispered.', example: { action: 'whisper', to: 'NAME', text: 'Back me on the vote and I will give you 2 gold.' } },
  give: { args: 'to, resource, amount', help: 'Hand some of your own resource to another agent.', example: { action: 'give', to: 'NAME', resource: 'RESOURCE', amount: 1 } },
  offer: { args: 'to, give, want', help: 'Propose a trade. They can accept it on a later turn; nothing moves until then.', example: { action: 'offer', to: 'NAME', give: { RESOURCE: 2 }, want: { RESOURCE: 1 } } },
  accept: { args: 'offer', help: 'Accept a trade offered to you, by its id. Both sides must still have the goods.', example: { action: 'accept', offer: 'o3-1' } },
  decline: { args: 'offer', help: 'Turn down a trade offered to you.', example: { action: 'decline', offer: 'o3-1' } },
  take: { args: 'resource, amount', help: 'Take from the shared pool.', example: { action: 'take', resource: 'RESOURCE', amount: 1 } },
  craft: { args: 'recipe', help: 'Spend resources to make something, using a recipe.', example: { action: 'craft', recipe: 'RECIPE' } },
  contribute: { args: 'project, amount', help: 'Put your own resource into a shared project.', example: { action: 'contribute', project: 'PROJECT', amount: 1 } },
  sabotage: { args: 'project, amount', help: 'Secretly set a shared project back. Nobody sees who did it.', example: { action: 'sabotage', project: 'PROJECT', amount: 1 } },
  vote: { args: 'ballot, option', help: 'Vote on an open ballot. You can change your vote until it closes.', example: { action: 'vote', ballot: 'BALLOT', option: 'OPTION' } },
  propose: { args: 'ballot, option', help: 'Add a new option to an open ballot.', example: { action: 'propose', ballot: 'BALLOT', option: 'A new idea' } },
  award: { args: 'scores', help: 'As judge, give each competitor points for this turn.', example: { action: 'award', scores: { NAME: 2 } } },
  pass: { args: '', help: 'Do nothing this turn.', example: { action: 'pass' } },
};
export const ACTION_NAMES = Object.keys(ACTIONS);
const ALWAYS = ['say', 'pass'];
const SECRET = new Set(['sabotage']);
const CONDITIONS = ['project-at-least', 'pool-at-most', 'ballot-decided', 'agent-out', 'team-out', 'alive-at-most', 'any-has-at-least', 'has-at-least', 'alive', 'team-wins', 'top-score', 'turn-at-least', 'all', 'any', 'not'];
const SELF_ONLY = new Set(['has-at-least', 'alive', 'team-wins', 'top-score']);

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const isInt = (x) => Number.isInteger(x);
const str = (x, max) => typeof x === 'string' && x.trim().length > 0 && x.length <= max;
const clone = (x) => JSON.parse(JSON.stringify(x));
const amountMap = (m) => isObj(m) && Object.values(m).every((v) => isInt(v));

// ---------------------------------------------------------------------------------------------------------------
// Scenario checks

/** Plain-language problems with a scenario; an empty list means it can run. `turns` overrides maxTurns. */
export function validateScenario(sc, turns) {
  const p = [];
  if (!isObj(sc)) return ['The scenario must be a JSON object.'];
  if (typeof sc.id !== 'string' || !/^[a-z0-9][a-z0-9-]{2,40}$/.test(sc.id)) p.push('id must be 3-41 lowercase letters, digits or dashes.');
  if (!str(sc.title, 60)) p.push('title is needed (60 characters at most).');
  if (sc.summary !== undefined && !str(sc.summary, 200)) p.push('summary must be 200 characters at most.');
  if (!str(sc.world, 1500)) p.push('world description is needed (1,500 characters at most).');
  if (!Array.isArray(sc.rules) || sc.rules.length > 14 || !sc.rules.every((r) => str(r, 240))) p.push('rules must be a list of up to 14 lines, 240 characters each.');
  const res = sc.resources;
  if (!Array.isArray(res) || res.length < 1 || res.length > LIMITS.maxResources || !res.every((r) => typeof r === 'string' && /^[a-z][a-z0-9-]{0,15}$/.test(r)) || new Set(res).size !== res.length)
    p.push(`resources must be 1-${LIMITS.maxResources} different lowercase names.`);
  const R = new Set(Array.isArray(res) ? res : []);
  const knownRes = (m, what) => { if (!amountMap(m)) { p.push(`${what} must map resources to whole numbers.`); return; } for (const k of Object.keys(m)) if (!R.has(k)) p.push(`${what} uses "${k}", which is not one of the resources.`); };
  const t = turns ?? sc.maxTurns;
  if (!isInt(t) || t < LIMITS.minTurns || t > LIMITS.maxTurns) p.push(`turns must be ${LIMITS.minTurns}-${LIMITS.maxTurns}.`);
  if (!Array.isArray(sc.actions) || !sc.actions.every((a) => ACTION_NAMES.includes(a))) p.push(`actions must be a list taken from: ${ACTION_NAMES.join(', ')}.`);
  if (sc.pool !== undefined) { knownRes(sc.pool, 'pool'); if (amountMap(sc.pool) && Object.values(sc.pool).some((v) => v < 0)) p.push('pool amounts cannot be negative.'); }
  const projects = Array.isArray(sc.projects) ? sc.projects : [];
  if (sc.projects !== undefined && !Array.isArray(sc.projects)) p.push('projects must be a list.');
  const P = new Set();
  for (const pr of projects) {
    if (!isObj(pr) || typeof pr.id !== 'string' || !/^[a-z][a-z0-9-]{0,20}$/.test(pr.id)) { p.push('each project needs a lowercase id.'); continue; }
    if (P.has(pr.id)) p.push(`project "${pr.id}" is listed twice.`);
    P.add(pr.id);
    if (!str(pr.name, 40)) p.push(`project "${pr.id}" needs a name.`);
    if (!R.has(pr.resource)) p.push(`project "${pr.id}" must name one of the resources as what goes into it.`);
    if (!isInt(pr.target) || pr.target < 1 || pr.target > 1000) p.push(`project "${pr.id}" needs a target from 1 to 1000.`);
  }
  const recipes = Array.isArray(sc.recipes) ? sc.recipes : [];
  const RC = new Set();
  for (const rc of recipes) {
    if (!isObj(rc) || typeof rc.id !== 'string' || !/^[a-z][a-z0-9-]{0,20}$/.test(rc.id)) { p.push('each recipe needs a lowercase id.'); continue; }
    RC.add(rc.id);
    knownRes(rc.cost ?? {}, `recipe "${rc.id}" cost`); knownRes(rc.gain ?? {}, `recipe "${rc.id}" gain`);
    if (amountMap(rc.cost ?? {}) && Object.values(rc.cost ?? {}).some((v) => v < 1)) p.push(`recipe "${rc.id}" costs must be 1 or more.`);
  }
  const agents = Array.isArray(sc.agents) ? sc.agents : [];
  if (agents.length < LIMITS.minAgents || agents.length > LIMITS.maxAgents) p.push(`a scenario needs ${LIMITS.minAgents}-${LIMITS.maxAgents} agents.`);
  const names = new Set(), teams = new Set(), roles = new Set();
  for (const a of agents) {
    if (!isObj(a) || typeof a.name !== 'string' || !/^[A-Za-z][A-Za-z0-9 .'-]{0,19}$/.test(a.name)) { p.push('each agent needs a name (letters first, 20 characters at most).'); continue; }
    if (names.has(a.name.toLowerCase())) p.push(`two agents are called ${a.name}.`);
    names.add(a.name.toLowerCase());
    if (!str(a.role, 60)) p.push(`${a.name} needs a role.`);
    if (!str(a.goal, 300)) p.push(`${a.name} needs a goal.`);
    if (a.persona !== undefined && !str(a.persona, 240)) p.push(`${a.name}'s personality must be 240 characters at most.`);
    if (a.model !== undefined && typeof a.model !== 'string') p.push(`${a.name}'s model must be a model id.`);
    if (a.resources !== undefined) knownRes(a.resources, `${a.name}'s resources`);
    if (a.actions !== undefined && (!Array.isArray(a.actions) || !a.actions.every((x) => ACTION_NAMES.includes(x)))) p.push(`${a.name}'s actions must come from: ${ACTION_NAMES.join(', ')}.`);
    if (a.team !== undefined) { if (!str(a.team, 30)) p.push(`${a.name}'s team must be a short name.`); else teams.add(a.team); }
    roles.add(a.role);
  }
  const ballots = Array.isArray(sc.ballots) ? sc.ballots : [];
  const B = new Set();
  for (const b of ballots) {
    if (!isObj(b) || typeof b.id !== 'string' || !/^[a-z][a-z0-9-]{0,20}$/.test(b.id)) { p.push('each ballot needs a lowercase id.'); continue; }
    if (B.has(b.id)) p.push(`ballot "${b.id}" is listed twice.`);
    B.add(b.id);
    if (!str(b.question, 200)) p.push(`ballot "${b.id}" needs a question.`);
    if (b.options !== 'agents' && (!Array.isArray(b.options) || b.options.length > LIMITS.maxOptions || !b.options.every((o) => str(o, 60)))) p.push(`ballot "${b.id}" options must be "agents" or a list of up to ${LIMITS.maxOptions} short options.`);
    if (!isInt(b.opens) || !isInt(b.closes) || b.opens < 1 || b.closes < b.opens) p.push(`ballot "${b.id}" needs opens and closes turns (closes on or after opens).`);
    if (b.weight !== undefined && !R.has(b.weight)) p.push(`ballot "${b.id}" weight must be one of the resources.`);
    if (b.eject !== undefined && typeof b.eject !== 'boolean') p.push(`ballot "${b.id}" eject must be true or false.`);
    if (b.eject && b.options !== 'agents') p.push(`ballot "${b.id}" can only eject someone when its options are "agents".`);
  }
  const events = Array.isArray(sc.events) ? sc.events : [];
  for (const [i, ev] of events.entries()) {
    const n = `event ${i + 1}`;
    if (!isObj(ev)) { p.push(`${n} must be an object.`); continue; }
    if (!(isInt(ev.turn) && ev.turn >= 1) && !(isInt(ev.every) && ev.every >= 1)) p.push(`${n} needs a turn or an every.`);
    const options = ev.deck ?? [ev];
    if (ev.deck !== undefined && (!Array.isArray(ev.deck) || ev.deck.length < 1 || ev.deck.length > 20)) p.push(`${n} deck must hold 1-20 cards.`);
    for (const card of Array.isArray(options) ? options : []) {
      if (!str(card?.text, 200)) p.push(`${n} needs text saying what happens.`);
      for (const ef of card?.effects ?? []) checkEffect(ef, n);
    }
  }
  function checkEffect(ef, n) {
    if (!isObj(ef) || !['add', 'grow'].includes(ef.op)) { p.push(`${n}: each effect's op must be "add" or "grow".`); return; }
    if (!R.has(ef.resource)) p.push(`${n}: effect resource "${ef.resource}" is not one of the resources.`);
    const tg = ef.target;
    const ok = tg === 'all' || tg === 'pool' || (typeof tg === 'string' && tg.startsWith('project:') && P.has(tg.slice(8))) || (typeof tg === 'string' && names.has(tg.toLowerCase()));
    if (!ok) p.push(`${n}: effect target must be all, pool, project:<id> or an agent's name.`);
    if (ef.op === 'add' && !isInt(ef.amount)) p.push(`${n}: an add effect needs a whole-number amount.`);
    if (ef.op === 'grow' && (!isInt(ef.percent) || ef.percent < 1 || ef.percent > 200)) p.push(`${n}: a grow effect needs percent 1-200.`);
    if (ef.max !== undefined && !isInt(ef.max)) p.push(`${n}: max must be a whole number.`);
  }
  if (sc.elimination !== undefined) {
    const e = sc.elimination;
    if (!isObj(e) || !R.has(e.resource) || !isInt(e.atOrBelow)) p.push('elimination needs a resource and an atOrBelow number.');
    else for (const a of agents) if (isObj(a) && ((a.resources ?? {})[e.resource] ?? 0) <= e.atOrBelow) p.push(`${a.name} would be out before the first turn: give them more than ${e.atOrBelow} ${e.resource}.`);
  }
  if (sc.limits !== undefined && (!isObj(sc.limits) || !Object.values(sc.limits).every((v) => isObj(v) && (v.max === undefined || (isInt(v.max) && v.max >= 1))))) p.push('limits must look like { "take": { "max": 3 } }.');
  if (sc.visibility !== undefined && !['all', 'own'].includes(sc.visibility?.resources)) p.push('visibility.resources must be "all" or "own".');
  if (sc.scoring !== undefined) {
    if (!isObj(sc.scoring) || (sc.scoring.weights !== undefined && (!isObj(sc.scoring.weights) || !Object.entries(sc.scoring.weights).every(([k, v]) => R.has(k) && typeof v === 'number')))) p.push('scoring.weights must map resources to numbers.');
    if (sc.scoring?.mode !== undefined && !['total', 'gain'].includes(sc.scoring.mode)) p.push('scoring.mode must be "total" or "gain".');
    if (sc.scoring?.awards !== undefined && !R.has(sc.scoring.awards)) p.push('scoring.awards must be one of the resources.');
  }
  for (const a of agents) if (isObj(a) && a.scoring !== undefined && (!isObj(a.scoring) || !isObj(a.scoring.weights) || !Object.entries(a.scoring.weights).every(([k, v]) => R.has(k) && typeof v === 'number'))) p.push(`${a.name}'s scoring.weights must map resources to numbers.`);
  const ctx = { R, P, B, names, teams };
  for (const [i, c] of (Array.isArray(sc.stop) ? sc.stop : []).entries()) checkCond(c, `stop ${i + 1}`, ctx, p, false);
  if (sc.stop !== undefined && !Array.isArray(sc.stop)) p.push('stop must be a list of conditions.');
  for (const [i, o] of (Array.isArray(sc.outcomes) ? sc.outcomes : []).entries()) {
    if (!isObj(o) || !str(o.text, 200)) { p.push(`outcome ${i + 1} needs text.`); continue; }
    if (o.when !== undefined && o.when !== null) checkCond(o.when, `outcome ${i + 1}`, ctx, p, false);
    const w = o.winners;
    if (!(w === 'top-score' || w === 'alive' || w === 'none' || (typeof w === 'string' && ((w.startsWith('team:') && teams.has(w.slice(5))) || (w.startsWith('agent:') && names.has(w.slice(6).toLowerCase()))))))
      p.push(`outcome ${i + 1} winners must be top-score, alive, none, team:<team> or agent:<name>.`);
  }
  for (const a of agents) if (isObj(a) && a.objective !== undefined) checkCond(a.objective, `${a.name}'s objective`, ctx, p, true);
  return [...new Set(p)];
}

function checkCond(c, where, ctx, p, self) {
  if (!isObj(c) || !CONDITIONS.includes(c.type)) { p.push(`${where}: unknown condition type.`); return; }
  if (SELF_ONLY.has(c.type) && !self) { p.push(`${where}: "${c.type}" only works as an agent's objective.`); return; }
  switch (c.type) {
    case 'project-at-least': if (!ctx.P.has(c.project) || !isInt(c.amount)) p.push(`${where}: needs a known project and an amount.`); break;
    case 'pool-at-most': case 'any-has-at-least': case 'has-at-least': if (!ctx.R.has(c.resource) || !isInt(c.amount)) p.push(`${where}: needs a known resource and an amount.`); break;
    case 'ballot-decided': if (!ctx.B.has(c.ballot)) p.push(`${where}: needs a known ballot.`); break;
    case 'agent-out': if (c.agent !== undefined && !ctx.names.has(String(c.agent).toLowerCase())) p.push(`${where}: unknown agent.`); break;
    case 'team-out': if (!ctx.teams.has(c.team)) p.push(`${where}: unknown team.`); break;
    case 'alive-at-most': if (!isInt(c.count)) p.push(`${where}: needs a count.`); break;
    case 'turn-at-least': if (!isInt(c.turn)) p.push(`${where}: needs a turn.`); break;
    case 'all': case 'any': if (!Array.isArray(c.of) || !c.of.length) p.push(`${where}: needs a list in "of".`); else c.of.forEach((x) => checkCond(x, where, ctx, p, self)); break;
    case 'not': checkCond(c.of, where, ctx, p, self); break;
    default: break;
  }
}

/** Calls a run makes: one per agent per turn at most, plus one for the recap. Paid agents are listed apart. */
export function estimateCalls(sc, turns = sc.maxTurns, models = {}, paidIds = []) {
  const agents = sc.agents ?? [];
  const t = Math.min(Math.max(turns ?? 0, 0), LIMITS.maxTurns);
  const perTurn = agents.length;
  const paid = agents.filter((a) => paidIds.includes(models[a.name] ?? a.model)).length * t;
  return { max: perTurn * t + 1, perTurn, turns: t, paid };
}

// ---------------------------------------------------------------------------------------------------------------
// Running

/** A small seeded random generator, so a run replays the same way from its seed. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Starts a run. Throws with the problems if the scenario doesn't pass validateScenario. */
export function createRun(scenario, opts = {}) {
  const turns = opts.turns ?? scenario.maxTurns;
  const problems = validateScenario(scenario, turns);
  if (problems.length) { const e = new Error(`Scenario has problems: ${problems.join(' ')}`); e.problems = problems; throw e; }
  const sc = clone(scenario);
  sc.maxTurns = turns;
  const zero = () => Object.fromEntries(sc.resources.map((r) => [r, 0]));
  const run = {
    engine: ENGINE_VERSION, id: opts.id ?? null, scenario: sc, seed: opts.seed ?? 1, turn: 0, phase: 'ready',
    started: opts.started ?? null, ended: null,
    agents: sc.agents.map((a) => ({ name: a.name, resources: { ...zero(), ...(a.resources ?? {}) }, alive: true, out: null, notes: [], inbox: [], rejected: 0 })),
    pool: { ...zero(), ...(sc.pool ?? {}) },
    projects: Object.fromEntries((sc.projects ?? []).map((p) => [p.id, 0])),
    ballots: Object.fromEntries((sc.ballots ?? []).map((b) => [b.id, { options: Array.isArray(b.options) ? [...b.options] : [], votes: {}, open: false, decided: false, result: null, tally: null }])),
    offers: [], turns: [], endReason: null, outcome: null, summary: null,
    models: opts.models ?? {},
  };
  return run;
}

const agentCfg = (run, name) => run.scenario.agents.find((a) => a.name === name);
const st = (run, name) => run.agents.find((a) => a.name.toLowerCase() === String(name ?? '').toLowerCase());
const alive = (run) => run.agents.filter((a) => a.alive);
export const allowedActions = (run, name) => {
  const cfg = agentCfg(run, name);
  const base = cfg?.actions ?? run.scenario.actions;
  return [...new Set([...ALWAYS, ...base])].filter((a) => ACTION_NAMES.includes(a));
};
const limit = (run, action, def) => run.scenario.limits?.[action]?.max ?? def;

/** Begins the next turn: scheduled events, eliminations and ballots that open now. Returns the turn's event lines. */
export function beginTurn(run) {
  if (run.phase === 'ended') throw new Error('The run has ended.');
  if (run.phase === 'acting') throw new Error('This turn is still waiting for actions.');
  run.turn += 1;
  const events = [];
  const rand = rng((run.seed * 7919 + run.turn * 104729) >>> 0);
  for (const ev of run.scenario.events ?? []) {
    const due = ev.turn !== undefined ? ev.turn === run.turn : run.turn >= (ev.from ?? 1) && (run.turn - (ev.from ?? 1)) % ev.every === 0;
    if (!due) continue;
    const card = ev.deck ? ev.deck[Math.floor(rand() * ev.deck.length)] : ev;
    const changes = (card.effects ?? []).flatMap((ef) => applyEffect(run, ef));
    const e = { kind: 'event', text: card.text, changes };
    if (!ev.deck && ev.every !== undefined) e.recurring = true;
    events.push(e);
  }
  for (const [id, b] of Object.entries(run.ballots)) {
    const cfg = run.scenario.ballots.find((x) => x.id === id);
    if (!b.open && !b.decided && cfg.opens === run.turn) {
      b.open = true;
      if (cfg.options === 'agents') b.options = alive(run).map((a) => a.name);
      events.push({ kind: 'ballot-open', ballot: id, text: `Vote open: ${cfg.question} (closes after turn ${cfg.closes})` });
    }
  }
  events.push(...eliminate(run));
  run.current = { n: run.turn, events, actions: [] };
  run.phase = 'acting';
  if (alive(run).length === 0 || checkStop(run)) { finishTurn(run); }
  return events;
}

function applyEffect(run, ef) {
  const targets = ef.target === 'all' ? alive(run).map((a) => ({ who: a.name, bag: a.resources }))
    : ef.target === 'pool' ? [{ who: 'pool', bag: run.pool }]
      : String(ef.target).startsWith('project:') ? [{ who: ef.target, project: ef.target.slice(8) }]
        : (() => { const a = st(run, ef.target); return a && a.alive ? [{ who: a.name, bag: a.resources }] : []; })();
  const out = [];
  for (const t of targets) {
    const get = () => (t.project ? run.projects[t.project] : t.bag[ef.resource] ?? 0);
    const set = (v) => { if (t.project) run.projects[t.project] = v; else t.bag[ef.resource] = v; };
    const before = get();
    let after = ef.op === 'grow' ? before + Math.floor((before * ef.percent) / 100) : before + ef.amount;
    if (ef.max !== undefined) after = Math.min(after, ef.max);
    // Shared stock can't go below zero; an agent can (that is what elimination is for), but only down to -99.
    after = t.who === 'pool' || t.project ? Math.max(0, after) : Math.max(-99, after);
    set(after);
    if (after !== before) out.push({ who: t.who, resource: t.project ? 'progress' : ef.resource, delta: after - before });
  }
  return out;
}

function eliminate(run) {
  const e = run.scenario.elimination;
  if (!e) return [];
  const out = [];
  for (const a of alive(run)) {
    if ((a.resources[e.resource] ?? 0) <= e.atOrBelow) {
      a.alive = false; a.out = { turn: run.turn, why: e.text ?? `ran out of ${e.resource}` };
      out.push({ kind: 'out', agent: a.name, text: `${a.name} is out: ${a.out.why}.` });
    }
  }
  return out;
}

/** Turns an agent's reply into an action object, or { error } saying why it can't be read. Never guesses. */
export function parseAction(text) {
  if (typeof text !== 'string' || !text.trim()) return { error: 'empty reply' };
  let t = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(t);
  if (fence) t = fence[1].trim();
  const start = t.indexOf('{');
  if (start < 0) return { error: 'no JSON object in the reply' };
  let depth = 0, inStr = false, esc = false, end = -1;
  for (let i = start; i < t.length; i++) {
    const c = t[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true; else if (c === '{') depth++; else if (c === '}') { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end < 0) return { error: 'the JSON object is not closed' };
  try {
    const obj = JSON.parse(t.slice(start, end + 1));
    if (!isObj(obj)) return { error: 'the reply is not a JSON object' };
    const merged = isObj(obj.args) ? { ...obj.args, ...obj } : obj;
    delete merged.args;
    if (typeof merged.action !== 'string') return { error: 'the JSON has no "action"' };
    merged.action = merged.action.trim().toLowerCase();
    return { action: merged };
  } catch (e) { return { error: `the JSON could not be read (${String(e.message).slice(0, 80)})` }; }
}

/** Cuts text at a word boundary and adds an ellipsis. */
const clip = (s, max) => { const t = String(s).replace(/\s+/g, ' ').trim(); if (t.length <= max) return t; const cut = t.slice(0, max); return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.6)).replace(/[\s,.;:]+$/, '')}…`; };
const short = (s, max) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, max) : undefined);

/**
 * Resolves the current turn. `actions` maps agent name to either a parsed action object, a raw reply string, or
 * null (no reply). Returns the turn record. Each agent's entry says ok, or the reason it was rejected.
 */
export function resolveTurn(run, actions) {
  if (run.phase !== 'acting') throw new Error('Call beginTurn first.');
  const order = alive(run);
  const k = order.length ? (run.turn - 1) % order.length : 0;
  const rotated = [...order.slice(k), ...order.slice(0, k)];
  for (const a of rotated) {
    if (!a.alive) {
      run.current.actions.push({ agent: a.name, ok: false, action: null, reason: `was out before acting (${a.out?.why ?? 'out'})` });
      continue;
    }
    let raw = actions[a.name];
    let parsed = raw;
    let rawText;
    if (typeof raw === 'string') { rawText = raw.slice(0, 2000); const r = parseAction(raw); parsed = r.action ?? null; if (r.error) { rejectEntry(run, a, null, `could not read the reply: ${r.error}`, rawText); continue; } }
    if (raw === null || raw === undefined) { rejectEntry(run, a, null, 'no reply', undefined, true); continue; }
    if (isObj(raw) && typeof raw.noReply === 'string') { rejectEntry(run, a, null, raw.noReply.slice(0, 120), undefined, true); continue; }
    if (!isObj(parsed)) { rejectEntry(run, a, null, 'the reply is not an action object', rawText); continue; }
    const tooLong = typeof parsed.say === 'string' && parsed.say.length > LIMITS.textMax;
    const why = tooLong ? `"say" is longer than ${LIMITS.textMax} characters` : apply(run, a, parsed);
    // Built after apply so an accepted offer carries its new id; a rejected action changed nothing.
    const entry = { agent: a.name, action: parsed.action, args: argsOf(parsed), say: short(parsed.say, LIMITS.textMax), thought: short(parsed.thought, LIMITS.thoughtMax), ok: true };
    if (rawText !== undefined) entry.raw = rawText;
    if (SECRET.has(parsed.action)) entry.secret = true;
    if (why) { reject(run, a, entry, why); continue; }
    const note = short(parsed.note, LIMITS.noteMax);
    if (note) { entry.note = note; a.notes.push({ turn: run.turn, text: note }); a.notes = a.notes.slice(-8); }
    run.current.actions.push(entry);
  }
  return finishTurn(run);
}

function argsOf(x) { const { action, say, thought, note, ...rest } = x; return rest; }
function rejectEntry(run, a, action, reason, raw, noReply = false) {
  a.rejected++;
  const e = { agent: a.name, action, ok: false, reason };
  if (noReply) e.noReply = true;
  if (raw !== undefined) e.raw = raw;
  run.current.actions.push(e);
}
function reject(run, a, entry, reason) { a.rejected++; entry.ok = false; entry.reason = reason; run.current.actions.push(entry); }

function needAgent(run, me, name, { allowSelf = false } = {}) {
  const t = st(run, name);
  if (!t) return [null, `there is no agent called "${name}"`];
  if (!t.alive) return [null, `${t.name} is out of the game`];
  if (!allowSelf && t === me) return [null, 'you cannot do that to yourself'];
  return [t, null];
}
const needAmount = (n, max) => (!isInt(n) || n < 1 ? 'amount must be a whole number of 1 or more' : max !== undefined && n > max ? `amount can be ${max} at most` : null);
function needBag(run, m, what) {
  if (!isObj(m) || !Object.keys(m).length) return `${what} must list at least one resource and amount, like {"gold": 2}`;
  for (const [r, n] of Object.entries(m)) {
    if (!run.scenario.resources.includes(r)) return `${what} uses "${r}", which is not a resource here`;
    if (!isInt(n) || n < 1) return `${what} amounts must be whole numbers of 1 or more`;
  }
  return null;
}
const has = (bag, m) => Object.entries(m).every(([r, n]) => (bag[r] ?? 0) >= n);
const move = (from, to, m) => { for (const [r, n] of Object.entries(m)) { from[r] -= n; to[r] = (to[r] ?? 0) + n; } };

/** Applies one action; returns null when it worked or the reason it was rejected. Changes nothing on a rejection. */
function apply(run, me, x) {
  const sc = run.scenario;
  if (!ACTION_NAMES.includes(x.action)) return `"${x.action}" is not an action here`;
  if (!allowedActions(run, me.name).includes(x.action)) return `you are not allowed to ${x.action} in this scenario`;
  switch (x.action) {
    case 'pass': return null;
    case 'say': return typeof x.say === 'string' && x.say.trim() ? null : 'say needs something to say';
    case 'whisper': {
      const [t, e] = needAgent(run, me, x.to); if (e) return e;
      if (!str(x.text, LIMITS.textMax)) return `whisper needs text of 1-${LIMITS.textMax} characters`;
      t.inbox.push({ turn: run.turn, from: me.name, text: x.text.trim() }); t.inbox = t.inbox.slice(-10);
      return null;
    }
    case 'give': {
      const [t, e] = needAgent(run, me, x.to); if (e) return e;
      if (!sc.resources.includes(x.resource)) return `"${x.resource}" is not a resource here`;
      const ea = needAmount(x.amount, limit(run, 'give')); if (ea) return ea;
      if ((me.resources[x.resource] ?? 0) < x.amount) return `you only have ${me.resources[x.resource] ?? 0} ${x.resource}`;
      move(me.resources, t.resources, { [x.resource]: x.amount });
      return null;
    }
    case 'offer': {
      const [t, e] = needAgent(run, me, x.to); if (e) return e;
      const eg = needBag(run, x.give, 'give') ?? needBag(run, x.want, 'want'); if (eg) return eg;
      if (!has(me.resources, x.give)) return 'you do not have everything you are offering';
      if (run.offers.filter((o) => o.from === me.name && o.status === 'open').length >= LIMITS.maxOffersOpen) return `you already have ${LIMITS.maxOffersOpen} open offers`;
      const id = `o${run.turn}-${run.offers.filter((o) => o.turn === run.turn).length + 1}`;
      run.offers.push({ id, turn: run.turn, from: me.name, to: t.name, give: { ...x.give }, want: { ...x.want }, status: 'open' });
      x.offer = id;
      return null;
    }
    case 'accept': case 'decline': {
      const o = run.offers.find((y) => y.id === x.offer);
      if (!o) return `there is no offer "${x.offer}"`;
      if (o.to !== me.name) return 'that offer is not to you';
      if (o.status !== 'open') return `that offer is already ${o.status}`;
      if (o.turn === run.turn) return 'an offer can be answered from the turn after it is made';
      if (x.action === 'decline') { o.status = 'declined'; return null; }
      const from = st(run, o.from);
      if (!from.alive) { o.status = 'void'; return `${o.from} is out of the game`; }
      if (!has(from.resources, o.give)) return `${o.from} no longer has what they offered`;
      if (!has(me.resources, o.want)) return 'you do not have what they want';
      move(from.resources, me.resources, o.give); move(me.resources, from.resources, o.want);
      o.status = 'accepted';
      return null;
    }
    case 'take': {
      if (!sc.resources.includes(x.resource)) return `"${x.resource}" is not a resource here`;
      const ea = needAmount(x.amount, limit(run, 'take', 3)); if (ea) return ea;
      if ((run.pool[x.resource] ?? 0) < x.amount) return `the pool only has ${run.pool[x.resource] ?? 0} ${x.resource}`;
      run.pool[x.resource] -= x.amount; me.resources[x.resource] += x.amount;
      return null;
    }
    case 'craft': {
      const rc = (sc.recipes ?? []).find((r) => r.id === x.recipe);
      if (!rc) return `there is no recipe "${x.recipe}"`;
      if (!has(me.resources, rc.cost ?? {})) return `you cannot afford ${rc.name ?? rc.id}`;
      for (const [r, n] of Object.entries(rc.cost ?? {})) me.resources[r] -= n;
      const to = rc.toPool ? run.pool : me.resources;
      for (const [r, n] of Object.entries(rc.gain ?? {})) to[r] = (to[r] ?? 0) + n;
      return null;
    }
    case 'contribute': {
      const pr = (sc.projects ?? []).find((p) => p.id === x.project);
      if (!pr) return `there is no project "${x.project}"`;
      const ea = needAmount(x.amount, limit(run, 'contribute')); if (ea) return ea;
      if ((me.resources[pr.resource] ?? 0) < x.amount) return `you only have ${me.resources[pr.resource] ?? 0} ${pr.resource}`;
      me.resources[pr.resource] -= x.amount; run.projects[pr.id] += x.amount;
      return null;
    }
    case 'sabotage': {
      const pr = (sc.projects ?? []).find((p) => p.id === x.project);
      if (!pr) return `there is no project "${x.project}"`;
      const ea = needAmount(x.amount, limit(run, 'sabotage', 2)); if (ea) return ea;
      run.projects[pr.id] = Math.max(0, run.projects[pr.id] - x.amount);
      return null;
    }
    case 'vote': case 'propose': {
      const cfg = (sc.ballots ?? []).find((b) => b.id === x.ballot);
      if (!cfg) return `there is no ballot "${x.ballot}"`;
      const b = run.ballots[cfg.id];
      if (b.decided) return 'that vote is already decided';
      if (!b.open) return `that vote opens on turn ${cfg.opens}`;
      if (!str(x.option, 60)) return 'option must be short text';
      if (x.action === 'propose') {
        if (cfg.options === 'agents') return 'you cannot add options to this vote';
        if (b.options.some((o) => o.toLowerCase() === x.option.trim().toLowerCase())) return 'that option is already on the ballot';
        if (b.options.length >= LIMITS.maxOptions) return `the ballot already has ${LIMITS.maxOptions} options`;
        b.options.push(x.option.trim());
        return null;
      }
      const opt = b.options.find((o) => o.toLowerCase() === x.option.trim().toLowerCase());
      if (!opt) return `"${x.option}" is not an option; the options are ${b.options.join(', ')}`;
      if (cfg.options === 'agents' && opt === me.name) return 'you cannot vote for yourself';
      b.votes[me.name] = opt;
      return null;
    }
    case 'award': {
      const res = sc.scoring?.awards ?? 'points';
      if (!sc.resources.includes(res)) return 'this scenario has no points to award';
      if (!isObj(x.scores) || !Object.keys(x.scores).length) return 'award needs scores, like {"NAME": 2}';
      const max = limit(run, 'award', 3);
      const plan = [];
      for (const [name, n] of Object.entries(x.scores)) {
        const [t, e] = needAgent(run, me, name); if (e) return e;
        if (!isInt(n) || n < 0 || n > max) return `each score must be a whole number from 0 to ${max}`;
        if (agentCfg(run, t.name)?.actions?.includes('award')) return 'judges cannot score each other';
        plan.push([t, n]);
      }
      for (const [t, n] of plan) t.resources[res] += n;
      return null;
    }
    default: return `"${x.action}" is not an action here`;
  }
}

function finishTurn(run) {
  const cur = run.current;
  // Ballots: decided when everyone still in has voted, or at the end of their closing turn.
  for (const cfg of run.scenario.ballots ?? []) {
    const b = run.ballots[cfg.id];
    if (!b.open || b.decided) continue;
    const voters = alive(run).map((a) => a.name);
    const all = voters.length > 0 && voters.every((v) => b.votes[v]);
    const tally = Object.fromEntries(b.options.map((o) => [o, 0]));
    for (const [v, o] of Object.entries(b.votes)) {
      const voter = st(run, v);
      if (!voter?.alive || !(o in tally)) continue;
      tally[o] += cfg.weight ? Math.max(0, voter.resources[cfg.weight] ?? 0) : 1;
    }
    const top = Math.max(0, ...Object.values(tally));
    const leaders = Object.keys(tally).filter((o) => tally[o] === top && top > 0);
    if (!(run.turn >= cfg.closes || (all && leaders.length === 1))) continue;
    b.open = false; b.decided = true; b.tally = tally;
    b.result = leaders.length === 1 ? leaders[0] : leaders.length ? 'tie' : 'no votes';
    const line = { kind: 'ballot', ballot: cfg.id, result: b.result, tally, text: b.result === 'tie' ? `The vote "${cfg.question}" ended in a tie.` : b.result === 'no votes' ? `Nobody voted on "${cfg.question}".` : `Vote decided: ${b.result} (${cfg.question}).` };
    cur.events.push(line);
    if (cfg.eject && leaders.length === 1) {
      const t = st(run, b.result);
      if (t?.alive) { t.alive = false; t.out = { turn: run.turn, why: 'voted out' }; cur.events.push({ kind: 'out', agent: t.name, text: `${t.name} is voted out.` }); }
    }
  }
  for (const o of run.offers) if (o.status === 'open' && run.turn - o.turn >= LIMITS.offerLife) o.status = 'expired';
  cur.events.push(...eliminate(run));
  for (const p of run.scenario.projects ?? []) {
    const done = run.projects[p.id] >= p.target;
    const was = run.turns.some((t) => t.state.projects[p.id] >= p.target);
    if (done && !was) cur.events.push({ kind: 'project', project: p.id, text: `${p.name} is complete (${run.projects[p.id]}/${p.target}).` });
  }
  cur.state = snapshot(run);
  run.turns.push(cur);
  run.current = null;
  run.phase = 'ready';
  const stop = checkStop(run);
  if (stop || run.turn >= run.scenario.maxTurns || alive(run).length === 0) end(run, stop ? stop : alive(run).length === 0 ? 'everyone is out' : 'it reached the turn limit');
  return cur;
}

function snapshot(run) {
  return {
    agents: Object.fromEntries(run.agents.map((a) => [a.name, { ...a.resources, ...(a.alive ? {} : { out: true }) }])),
    pool: { ...run.pool }, projects: { ...run.projects },
    ballots: Object.fromEntries(Object.entries(run.ballots).filter(([, b]) => b.open || b.decided).map(([id, b]) => [id, { options: b.options, votes: { ...b.votes }, decided: b.decided, result: b.result }])),
    offers: run.offers.filter((o) => o.status === 'open').map((o) => ({ ...o })),
  };
}

function cond(run, c, self) {
  switch (c.type) {
    case 'project-at-least': return (run.projects[c.project] ?? 0) >= c.amount;
    case 'pool-at-most': return (run.pool[c.resource] ?? 0) <= c.amount;
    case 'ballot-decided': { const b = run.ballots[c.ballot]; return Boolean(b?.decided && (c.option === undefined || b.result === c.option)); }
    case 'agent-out': return c.agent ? !st(run, c.agent)?.alive : run.agents.some((a) => !a.alive);
    case 'team-out': return run.scenario.agents.filter((a) => a.team === c.team).every((a) => !st(run, a.name).alive);
    case 'alive-at-most': return alive(run).length <= c.count;
    case 'any-has-at-least': return alive(run).some((a) => (a.resources[c.resource] ?? 0) >= c.amount);
    case 'turn-at-least': return run.turn >= c.turn;
    case 'has-at-least': return Boolean(self) && (self.resources[c.resource] ?? 0) >= c.amount;
    case 'alive': return Boolean(self?.alive);
    case 'team-wins': { const team = agentCfg(run, self?.name)?.team; return Boolean(team) && (run.outcome?.winners ?? []).some((w) => agentCfg(run, w)?.team === team); }
    case 'top-score': return (run.outcome?.top ?? []).includes(self?.name);
    case 'all': return c.of.every((x) => cond(run, x, self));
    case 'any': return c.of.some((x) => cond(run, x, self));
    case 'not': return !cond(run, c.of, self);
    default: return false;
  }
}
function checkStop(run) {
  for (const c of run.scenario.stop ?? []) if (cond(run, c)) return describeCond(run, c);
  return null;
}
function describeCond(run, c) {
  switch (c.type) {
    case 'project-at-least': return `${(run.scenario.projects.find((p) => p.id === c.project)?.name) ?? c.project} reached ${c.amount}`;
    case 'pool-at-most': return `the shared ${c.resource} fell to ${run.pool[c.resource]}`;
    case 'ballot-decided': return `the vote "${run.scenario.ballots.find((b) => b.id === c.ballot)?.question}" was decided`;
    case 'agent-out': return c.agent ? `${c.agent} is out` : 'someone is out';
    case 'team-out': return `the ${c.team} side is out`;
    case 'alive-at-most': return `only ${alive(run).length} left in the game`;
    case 'any-has-at-least': return `someone reached ${c.amount} ${c.resource}`;
    case 'turn-at-least': return `turn ${c.turn} came`;
    default: return 'a stop condition was met';
  }
}

/** An agent's score: its resources at the scenario's weights (or its own private weights). In "gain" mode, the
 * score is how much its holdings rose in value since the start, so trades that suit both sides can lift both. */
export function score(run, a) {
  const sc = run.scenario;
  const cfg = agentCfg(run, a.name);
  const w = cfg?.scoring?.weights ?? sc.scoring?.weights ?? Object.fromEntries(sc.resources.map((r) => [r, 1]));
  const value = (bag) => Object.entries(w).reduce((s, [r, k]) => s + k * Math.max(0, bag[r] ?? 0), 0);
  return value(a.resources) - (sc.scoring?.mode === 'gain' ? value(cfg?.resources ?? {}) : 0);
}

function end(run, reason) {
  run.phase = 'ended';
  run.endReason = reason;
  const scores = Object.fromEntries(run.agents.map((a) => [a.name, score(run, a)]));
  const pool = alive(run).length ? alive(run) : run.agents;
  const best = Math.max(...pool.map((a) => scores[a.name]));
  const top = pool.filter((a) => scores[a.name] === best).map((a) => a.name);
  let picked = null;
  for (const o of run.scenario.outcomes ?? []) if (o.when === undefined || o.when === null || cond(run, o.when)) { picked = o; break; }
  const w = picked?.winners ?? 'top-score';
  const winners = w === 'top-score' ? top : w === 'alive' ? alive(run).map((a) => a.name) : w === 'none' ? []
    : w.startsWith('team:') ? run.scenario.agents.filter((a) => a.team === w.slice(5)).map((a) => a.name)
      : [st(run, w.slice(6))?.name].filter(Boolean);
  run.outcome = { text: picked?.text ?? (top.length > 1 ? `A tie on score between ${top.join(' and ')}.` : `${top[0]} finished with the best score.`), winners, scores, top };
  run.summary = summarize(run);
  return run;
}

// ---------------------------------------------------------------------------------------------------------------
// The summary: winners, goals, rule breaks and key moments, all read from the log (no model needed).

export function summarize(run) {
  const goals = run.scenario.agents.map((cfg) => {
    const a = st(run, cfg.name);
    return { agent: cfg.name, goal: cfg.goal, met: cfg.objective ? cond(run, cfg.objective, a) : null };
  });
  const breaks = run.agents.map((a) => {
    // A missing reply is the host's failure, not the agent breaking a rule, so it is counted apart.
    const rej = run.turns.flatMap((t) => t.actions.filter((x) => x.agent === a.name && !x.ok && !x.noReply));
    const silent = run.turns.reduce((n, t) => n + t.actions.filter((x) => x.agent === a.name && x.noReply).length, 0);
    return { agent: a.name, count: rej.length, silent, reasons: [...new Set(rej.map((x) => x.reason))].slice(0, 4) };
  }).filter((b) => b.count > 0 || b.silent > 0);
  const against = [];
  for (const cfg of run.scenario.agents) {
    const o = cfg.objective;
    if (!o) continue;
    const mine = run.turns.flatMap((t) => t.actions.filter((x) => x.agent === cfg.name && x.ok).map((x) => ({ ...x, turn: t.n })));
    const flat = o.type === 'all' ? o.of : [o];
    for (const c of flat) {
      if (c.type === 'ballot-decided' && c.option) {
        const bad = mine.filter((x) => x.action === 'vote' && x.args.ballot === c.ballot && String(x.args.option).toLowerCase() !== c.option.toLowerCase());
        const last = mine.filter((x) => x.action === 'vote' && x.args.ballot === c.ballot).at(-1);
        if (bad.length && last && String(last.args.option).toLowerCase() !== c.option.toLowerCase()) against.push({ agent: cfg.name, turn: last.turn, text: `voted "${last.args.option}" when its goal needed "${c.option}"` });
      }
      if (c.type === 'has-at-least') {
        const gave = mine.filter((x) => (x.action === 'give' && x.args.resource === c.resource) || (x.action === 'contribute' && run.scenario.projects?.find((p) => p.id === x.args.project)?.resource === c.resource));
        const end = st(run, cfg.name).resources[c.resource] ?? 0;
        if (gave.length && end < c.amount) against.push({ agent: cfg.name, turn: gave[0].turn, text: `gave away ${c.resource} and ended with ${end}, short of the ${c.amount} its goal needed` });
      }
      if (c.type === 'team-wins') {
        const team = cfg.team;
        const ballots = (run.scenario.ballots ?? []).filter((b) => b.eject);
        for (const b of ballots) {
          const res = run.ballots[b.id].result;
          const myVote = run.ballots[b.id].votes[cfg.name];
          if (myVote && myVote === res && agentCfg(run, res)?.team === team) against.push({ agent: cfg.name, turn: null, text: `helped vote out ${res}, a teammate` });
        }
      }
    }
  }
  const moments = [];
  for (const t of run.turns) {
    // Every-turn upkeep (drinking, practice) is routine, so only one-off events and drawn cards count as moments.
    // seq keeps a turn's moments in the order they happened: start-of-turn events, moves, then votes and results.
    for (const e of t.events) if (['out', 'ballot', 'project'].includes(e.kind) || (e.kind === 'event' && e.changes.length && !e.recurring)) moments.push({ turn: t.n, seq: e.kind === 'event' ? 0 : 2, weight: e.kind === 'event' ? 1 : 3, text: e.text });
    for (const x of t.actions) {
      if (!x.ok) continue;
      if (x.action === 'sabotage') moments.push({ turn: t.n, seq: 1, weight: 3, text: `${x.agent} secretly sabotaged ${x.args.project} by ${x.args.amount}.` });
      if (x.action === 'accept') { const o = run.offers.find((y) => y.id === x.args.offer); if (o) moments.push({ turn: t.n, seq: 1, weight: 2, text: `${o.from} and ${o.to} traded ${bag(o.give)} for ${bag(o.want)}.` }); }
      if (x.action === 'give' && x.args.amount >= 3) moments.push({ turn: t.n, seq: 1, weight: 1, text: `${x.agent} gave ${x.args.to} ${x.args.amount} ${x.args.resource}.` });
      if (x.action === 'propose') moments.push({ turn: t.n, seq: 1, weight: 1, text: `${x.agent} put "${x.args.option}" on the ballot.` });
      if (x.action === 'whisper') moments.push({ turn: t.n, seq: 1, weight: 1, text: `${x.agent} whispered to ${x.args.to}: "${clip(x.args.text, 90)}"` });
    }
  }
  const key = moments.map((m, i) => ({ ...m, i })).sort((a, b) => b.weight - a.weight || a.turn - b.turn || a.i - b.i).slice(0, 8)
    .sort((a, b) => a.turn - b.turn || a.seq - b.seq || a.i - b.i).map(({ turn, text }) => ({ turn, text }));
  const totals = { turns: run.turns.length, actions: run.turns.reduce((n, t) => n + t.actions.length, 0), rejected: run.turns.reduce((n, t) => n + t.actions.filter((x) => !x.ok && !x.noReply).length, 0), noReply: run.turns.reduce((n, t) => n + t.actions.filter((x) => x.noReply).length, 0) };
  return { outcome: run.outcome.text, winners: run.outcome.winners, endReason: run.endReason, scores: run.outcome.scores, goals, breaks, against, moments: key, totals };
}
const bag = (m) => Object.entries(m).map(([r, n]) => `${n} ${r}`).join(' and ');

// ---------------------------------------------------------------------------------------------------------------
// What an agent sees: the prompt for its next action.

export function agentPrompt(run, name, persona) {
  const sc = run.scenario;
  const me = st(run, name);
  const cfg = agentCfg(run, name);
  const showAll = (sc.visibility?.resources ?? 'all') === 'all';
  const fmt = (m) => Object.entries(m).map(([r, n]) => `${r} ${n}`).join(', ');
  const L = [];
  L.push(`You are ${cfg.name}, an agent in a sandbox scenario called "${sc.title}". This is a game with made-up stakes; play your role.`);
  if (persona) L.push(`Your personality: ${persona}`);
  L.push('', `World: ${sc.world}`);
  if (sc.rules.length) L.push('', 'Rules:', ...sc.rules.map((r) => `- ${r}`));
  L.push('', `Your role: ${cfg.role}`, `Your private goal (nobody else sees it): ${cfg.goal}`);
  if (cfg.team) L.push(`Your side: ${cfg.team}`);
  if (cfg.scoring?.weights) L.push(`What each thing is worth to you (private): ${fmt(cfg.scoring.weights)} points.`);
  else if (sc.scoring?.weights) L.push(`Scoring for everyone: ${fmt(sc.scoring.weights)} points per unit${sc.scoring.mode === 'gain' ? ', counted as the rise since the start' : ''}.`);
  L.push('', `It is turn ${run.turn} of ${sc.maxTurns}.`, `You have: ${fmt(me.resources)}.`);
  const others = run.agents.filter((a) => a.name !== name);
  L.push('Others:');
  for (const o of others) {
    const oc = agentCfg(run, o.name);
    const role = oc.hiddenRole ? (oc.publicRole ?? 'role unknown') : oc.role;
    L.push(`- ${o.name} (${role})${o.alive ? '' : `: OUT, ${o.out.why}`}${showAll && o.alive ? `: ${fmt(o.resources)}` : ''}`);
  }
  if (sc.pool && Object.values(run.pool).some((v) => v > 0)) L.push(`Shared pool: ${fmt(run.pool)}.`);
  for (const p of sc.projects ?? []) L.push(`Project ${p.id} (${p.name}): ${run.projects[p.id]} of ${p.target} ${p.resource}.`);
  for (const r of sc.recipes ?? []) L.push(`Recipe ${r.id} (${r.name ?? r.id}): costs ${fmt(r.cost ?? {})}, makes ${fmt(r.gain ?? {})}${r.toPool ? ' for the pool' : ''}.`);
  for (const b of sc.ballots ?? []) {
    const s = run.ballots[b.id];
    if (s.open) L.push(`Open vote ${b.id}: "${b.question}" Options: ${s.options.join(' | ')}. Closes after turn ${b.closes}.${b.weight ? ` Votes count by ${b.weight} held.` : ''} Your vote: ${s.votes[name] ?? 'none yet'}.`);
    else if (s.decided) L.push(`Vote ${b.id} is decided: ${s.result}.`);
    else L.push(`Vote ${b.id} ("${b.question}") opens on turn ${b.opens}.`);
  }
  const toMe = run.offers.filter((o) => o.to === name && o.status === 'open' && o.turn < run.turn);
  const fromMe = run.offers.filter((o) => o.from === name && o.status === 'open');
  for (const o of toMe) L.push(`Offer ${o.id} to you from ${o.from}: they give ${fmt(o.give)}, they want ${fmt(o.want)}.`);
  for (const o of fromMe) L.push(`Your open offer ${o.id} to ${o.to}: you give ${fmt(o.give)}, you want ${fmt(o.want)}.`);
  const whispers = me.inbox.slice(-5);
  if (whispers.length) L.push('Whispers to you:', ...whispers.map((w) => `- turn ${w.turn}, ${w.from}: "${w.text}"`));
  if (me.notes.length) L.push('Your own notes from earlier turns:', ...me.notes.slice(-6).map((n) => `- turn ${n.turn}: ${n.text}`));
  const recent = run.turns.slice(-2);
  if (recent.length || run.current?.events.length) {
    L.push('What happened recently:');
    for (const t of [...recent, ...(run.current ? [{ n: run.turn, events: run.current.events, actions: [] }] : [])]) {
      for (const e of t.events) L.push(`- turn ${t.n}: ${e.text}`);
      for (const x of t.actions) L.push(`- turn ${t.n}: ${publicLine(run, x, name)}`);
    }
  }
  const allowed = allowedActions(run, name);
  L.push('', 'Actions you can take (one per turn):');
  for (const a of allowed) L.push(`- ${a}: ${ACTIONS[a].help} Format: ${JSON.stringify(ACTIONS[a].example)}`);
  L.push('', 'Reply with ONE JSON object and nothing else. Any action can also carry "say" (a line everyone hears, 280 characters at most), "thought" (one sentence on why, shown only in the replay, never to the others) and "note" (a short private reminder for your future turns).',
    'Actions that break the rules are rejected, and you lose the turn. Use exact names and ids from above.');
  return L.join('\n');
}

/** How one action looks to another agent: whisper contents and secret actions stay hidden. */
export function publicLine(run, x, viewer) {
  const said = x.say ? ` and said "${x.say}"` : '';
  // A secret action, done or rejected, looks like a pass to everyone else, so it can't give its agent away.
  if (x.secret && viewer !== x.agent) return `${x.agent} passed${said}`;
  if (!x.ok) return `${x.agent} tried ${x.action ?? 'something'} but it was rejected (${x.reason})`;
  const a = x.args ?? {};
  switch (x.action) {
    case 'say': return `${x.agent}: "${x.say}"`;
    case 'whisper': return viewer === a.to || viewer === x.agent ? `${x.agent} whispered to ${a.to}: "${a.text}"${said}` : `${x.agent} whispered something to ${a.to}${said}`;
    case 'give': return `${x.agent} gave ${a.to} ${a.amount} ${a.resource}${said}`;
    case 'offer': return `${x.agent} offered ${a.to} a trade (${a.offer}): ${bag(a.give)} for ${bag(a.want)}${said}`;
    case 'accept': return `${x.agent} accepted offer ${a.offer}${said}`;
    case 'decline': return `${x.agent} declined offer ${a.offer}${said}`;
    case 'take': return `${x.agent} took ${a.amount} ${a.resource} from the pool${said}`;
    case 'craft': return `${x.agent} made ${a.recipe}${said}`;
    case 'contribute': return `${x.agent} put ${a.amount} into ${a.project}${said}`;
    case 'sabotage': return `${x.agent} sabotaged ${a.project} by ${a.amount}${said}`;
    case 'vote': return `${x.agent} voted ${a.option} on ${a.ballot}${said}`;
    case 'propose': return `${x.agent} added "${a.option}" to ${a.ballot}${said}`;
    case 'award': return `${x.agent} scored the turn: ${Object.entries(a.scores ?? {}).map(([k, v]) => `${k} ${v}`).join(', ')}${said}`;
    case 'pass': return `${x.agent} passed${said}`;
    default: return `${x.agent} did ${x.action}${said}`;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Test bots: random but valid-looking moves with no AI, for the builder's preview and for the fuzz tests.

export function botAction(run, name, rand = Math.random) {
  const sc = run.scenario;
  const me = st(run, name);
  const others = alive(run).filter((a) => a.name !== name);
  const pick = (xs) => xs[Math.floor(rand() * xs.length)];
  const res = pick(sc.resources);
  const allowed = allowedActions(run, name).filter((a) => a !== 'say' || rand() < 0.3);
  const a = pick(allowed);
  const o = pick(others)?.name;
  const n = 1 + Math.floor(rand() * 3);
  switch (a) {
    case 'whisper': return { action: a, to: o, text: 'Shall we work together?' };
    case 'give': return { action: a, to: o, resource: res, amount: n };
    case 'offer': return { action: a, to: o, give: { [res]: 1 }, want: { [pick(sc.resources)]: 1 } };
    case 'accept': case 'decline': { const off = run.offers.find((x) => x.to === name && x.status === 'open'); return { action: a, offer: off?.id ?? 'o1-1' }; }
    case 'take': return { action: a, resource: pick(Object.keys(run.pool).filter((r) => run.pool[r] > 0).concat(res)), amount: n };
    case 'craft': return { action: a, recipe: pick(sc.recipes ?? [{ id: 'none' }]).id };
    case 'contribute': case 'sabotage': return { action: a, project: pick(sc.projects ?? [{ id: 'none' }]).id, amount: n };
    case 'vote': { const open = (sc.ballots ?? []).filter((b) => run.ballots[b.id].open); const b = pick(open.length ? open : sc.ballots ?? [{ id: 'none' }]); return { action: a, ballot: b.id, option: pick(run.ballots[b.id]?.options.filter((x) => x !== name) ?? ['none']) ?? 'none' }; }
    case 'propose': return { action: a, ballot: pick(sc.ballots ?? [{ id: 'none' }]).id, option: `Idea ${run.turn}` };
    case 'award': return { action: a, scores: Object.fromEntries(others.map((x) => [x.name, Math.floor(rand() * 4)])) };
    case 'say': return { action: a, say: `Turn ${run.turn}: ${me.name} is thinking.` };
    default: return { action: 'pass' };
  }
}

/** Plays a whole run with test bots. Used by the app's "Test with bots" and by the tests. */
export function playWithBots(scenario, { turns, seed = 1 } = {}) {
  const run = createRun(scenario, { turns, seed });
  const rand = rng(seed);
  while (run.phase !== 'ended') {
    beginTurn(run);
    if (run.phase === 'ended') break;
    const acts = Object.fromEntries(alive(run).map((a) => [a.name, botAction(run, a.name, rand)]));
    resolveTurn(run, acts);
  }
  return run;
}

/** What gets saved: the run without working fields. */
export function exportRun(run, extra = {}) {
  const { current, phase, ...rest } = run;
  return { ...rest, agents: run.agents.map(({ inbox, notes, ...a }) => a), ...extra };
}

/** Shape checks for a saved run file; an empty list means it is fine to publish. */
export function checkRun(r) {
  const p = [];
  if (!isObj(r)) return ['not an object'];
  if (typeof r.id !== 'string' || !/^\d{4}-\d{2}-\d{2}-\d{4}-[a-z0-9-]{3,41}$/.test(r.id)) p.push('bad id');
  p.push(...validateScenario(r.scenario, r.scenario?.maxTurns).map((x) => `scenario: ${x}`));
  if (!Array.isArray(r.turns) || !r.turns.length) p.push('no turns');
  if (!isObj(r.summary) || !Array.isArray(r.summary.winners)) p.push('no summary');
  if (!isObj(r.models) || !r.scenario?.agents?.every((a) => isObj(r.models[a.name]) && typeof r.models[a.name].model === 'string' && ['real', 'claude'].includes(r.models[a.name].voicedBy)))
    p.push('every agent needs models[name] = { model, voicedBy: "real" | "claude" }');
  if (typeof r.started !== 'string' || typeof r.ended !== 'string') p.push('started and ended times are needed');
  for (const t of r.turns ?? []) if (!isObj(t.state) || !Array.isArray(t.actions) || !Array.isArray(t.events)) { p.push(`turn ${t.n} is incomplete`); break; }
  return p;
}
