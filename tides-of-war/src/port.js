// The harbour screens: story, market, shipwright, tavern, captain and logbook. DOM only; every rule
// it applies comes from rpg.js so the numbers match the sea.
import {
  FISH, REGIONS, REGION_ORDER, UPGRADES, UP_ORDER, UP_PORT_MAX, SKILLS, SKILL_MAX, STORY, FOES,
  boatStats, sellPrice, sell, upgradeCost, canUpgrade, buyUpgrade, repairCost, repair, fillContracts,
  contractReady, turnIn, inHold, chapterReady, completeChapter, xpFor, legendOf, fishIn,
} from './rpg.js';

const ICON = {
  harbour: '<path d="M12 2a3 3 0 0 0-1 5.8V10H7v2h4v7.9A7 7 0 0 1 5.1 14H7l-3-4-3 4h2.1A9 9 0 0 0 12 22a9 9 0 0 0 8.9-8H23l-3-4-3 4h1.9a7 7 0 0 1-5.9 5.9V12h4v-2h-4V7.8A3 3 0 0 0 12 2zm0 2a1 1 0 1 1 0 2 1 1 0 0 1 0-2z"/>',
  market: '<path d="M2 12c3-4.5 7-6 11-6 3 0 5.5 1.3 7 3l2-2v10l-2-2c-1.5 1.7-4 3-7 3-4 0-8-1.5-11-6zm14-1.5a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z"/>',
  wright: '<path d="M14.7 2.3 12 5l1.6 1.6-9.9 9.9a2 2 0 0 0 2.8 2.8l9.9-9.9L18 11l2.7-2.7a4 4 0 0 0-6-6z"/><path d="M3 21h8v-2H3z" opacity=".6"/>',
  tavern: '<path d="M5 4h11v3h2a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3h-2v2a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zm11 5v5h2a1 1 0 0 0 1-1v-3a1 1 0 0 0-1-1zM7 7v11h7V7z"/>',
  captain: '<path d="M12 2 9.5 8.5 3 9.3l5 4.4L6.6 21 12 17.3 17.4 21 16 13.7l5-4.4-6.5-.8z"/>',
  log: '<path d="M4 3h9a3 3 0 0 1 3 3v15a2.5 2.5 0 0 0-2.5-2.5H4zm16 0v15.5h-2V6a3 3 0 0 0-1-2.2V3z"/>',
};
const TABS = [['harbour', 'Harbour'], ['market', 'Market'], ['wright', 'Shipwright'], ['tavern', 'Tavern'], ['captain', 'Captain'], ['log', 'Logbook']];
const coin = '<svg class="coin" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 6.5v11M9 9.5h4.5a1.8 1.8 0 0 1 0 3.5h-3a1.8 1.8 0 0 0 0 3.5H15" fill="none" stroke="#1b1408" stroke-width="1.8" stroke-linecap="round"/></svg>';
const db = (n) => `<span class="db">${coin}${Math.round(n).toLocaleString()}</span>`;
const pips = (n, of = 4) => `<span class="pips">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;

export function createPort({ root, getSave, sfx, buzz, onSail, onChange, dialog, menu }) {
  let tab = 'harbour', region = 'shallows';
  const $ = (sel) => root.querySelector(sel);
  root.innerHTML = `
    <header class="phead">
      <div class="pname"><b id="pTitle"></b><small id="pSub"></small></div>
      <div class="pstat"><span id="pGold"></span><span id="pLvl" class="lvl"></span></div>
      <button class="primary" id="pSail">SET SAIL</button>
      <button class="iconBtn" id="pMenu" aria-label="Menu"><svg viewBox="0 0 24 24"><path d="M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z"/></svg></button>
    </header>
    <nav class="prail">${TABS.map(([k, n]) => `<button data-tab="${k}"><svg viewBox="0 0 24 24">${ICON[k]}</svg><span>${n}</span><em></em></button>`).join('')}</nav>
    <main class="pbody" id="pBody"></main>`;
  root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { if (tab !== b.dataset.tab) { tab = b.dataset.tab; sfx.click(); render(true); } }));
  $('#pSail').addEventListener('click', () => { sfx.click(); onSail(region); });
  $('#pMenu').addEventListener('click', () => { sfx.click(); menu(); });

  const act = (fn) => (e) => { const b = e.currentTarget; fn(b); onChange(); render(); };

  function header(s) {
    const R = REGIONS[region];
    $('#pTitle').textContent = R.port;
    $('#pSub').textContent = R.name;
    $('#pGold').innerHTML = db(s.gold);
    $('#pLvl').innerHTML = `Lv ${s.level}${s.sp ? `<i>+${s.sp}</i>` : ''}`;
    // Badges: something to do on that tab.
    const badge = {
      harbour: chapterReady(s) || (STORY[s.chapter]?.pay && s.gold >= STORY[s.chapter].pay),
      market: s.hold.length > 0, tavern: s.contracts.some((c) => contractReady(s, c)), captain: s.sp > 0,
      wright: UP_ORDER.some((k) => canUpgrade(s, k, region) === 'ok'),
    };
    root.querySelectorAll('[data-tab]').forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.classList.toggle('badge', !!badge[b.dataset.tab]); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  }

  // ------------------------------------------------------------ harbour
  function harbour(s) {
    const st = boatStats(s), ch = STORY[s.chapter], R = REGIONS[region];
    let story;
    if (!ch) {
      story = `<div class="pcard story won"><small>THE ISLES ARE FREE</small><h3>Captain of the Saltwind Isles</h3>
        <p>Rook is gone. Keep fishing every sea, fill your logbook, and land all four legends.</p>
        <div class="kv"><span>Legends landed</span><b>${s.stats.legends ? new Set(Object.keys(s.log).filter((k) => FISH[k].legend)).size : 0} / 4</b></div></div>`;
    } else {
      const ready = chapterReady(s);
      let prog = '', btn = '';
      if (ch.pay) { prog = bar(Math.min(s.gold, ch.pay) / ch.pay, `${Math.min(s.gold, ch.pay)} / ${ch.pay}`); btn = `<button class="primary sm" id="stBtn" ${ready ? '' : 'disabled'}>PAY ${ch.pay} ${coin}</button>`; }
      else if (ch.sink) { prog = bar(s.prog / ch.sink, `${s.prog} / ${ch.sink} sunk`); btn = ready ? '<button class="primary sm" id="stBtn">CLAIM THE BOUNTY</button>' : ''; }
      else { prog = bar(s.prog, s.prog ? 'Sunk' : 'Still at large'); btn = ready ? '<button class="primary sm" id="stBtn">REPORT THE NEWS</button>' : ''; }
      const where = ch.region !== region ? `<p class="hint">Sail to ${REGIONS[ch.region].name} for this.</p>` : '';
      story = `<div class="pcard story"><small>CHAPTER ${s.chapter + 1} · ${ch.who.toUpperCase()}</small><h3>${ch.title}</h3>
        <p>${ch.text}</p><div class="goal"><b>${ch.goal}</b>${prog}</div>${where}${btn}</div>`;
    }
    const need = st.hp - s.hp, cost = repairCost(s);
    const hull = `<div class="pcard"><h4>Hull</h4>${bar(s.hp / st.hp, `${Math.round(s.hp)} / ${st.hp}`, s.hp / st.hp < 0.35 ? 'low' : 'hp')}
      ${need > 0 ? `<button class="ghost sm" id="repBtn" ${s.gold < 2 ? 'disabled' : ''}>Repair ${cost > s.gold ? 'what you can afford' : 'fully'} · ${db(Math.min(cost, s.gold))}</button>` : '<p class="ok">Sound and watertight.</p>'}</div>`;
    const charts = `<div class="pcard"><h4>Charts</h4><div class="charts">${REGION_ORDER.map((r) => {
      const has = s.charts.includes(r), here = r === region, G = REGIONS[r];
      return `<button class="chart ${here ? 'here' : ''}" data-sail="${r}" ${has ? '' : 'disabled'}>
        <b>${has ? G.name : 'Uncharted waters'}</b><small>${has ? `${G.port} · danger ${pips(G.danger)}` : 'Earn this chart in the story'}</small>
        <em>${has ? (here ? 'SAIL OUT' : 'VOYAGE') : ''}</em></button>`;
    }).join('')}</div></div>`;
    $('#pBody').innerHTML = `<div class="cols"><div>${story}</div><div><p class="blurb">${R.portBlurb}</p>${hull}${charts}</div></div>`;
    const sb = $('#stBtn');
    if (sb) sb.addEventListener('click', () => {
      const r = completeChapter(s); if (!r) return;
      sfx.fanfare(); buzz([20, 30, 40]); onChange();
      dialog({ over: `CHAPTER ${s.chapter} COMPLETE`, title: r.ch.title, text: r.ch.done,
        extra: [r.ch.reward.gold ? `+${r.ch.reward.gold} doubloons` : '', `+${r.ch.reward.xp} xp`, r.ch.reward.chart ? `New chart: ${REGIONS[r.ch.reward.chart].name}` : '', r.ups ? `Level up! Lv ${s.level}` : ''].filter(Boolean),
        then: () => { if (STORY[s.chapter]) dialog({ over: `CHAPTER ${s.chapter + 1}`, title: STORY[s.chapter].title, who: STORY[s.chapter].who, text: STORY[s.chapter].text, extra: [STORY[s.chapter].goal] }); } });
      render();
    });
    const rb = $('#repBtn');
    if (rb) rb.addEventListener('click', act(() => { if (repair(s) > 0) { sfx.creak(); sfx.coin(2); } }));
    root.querySelectorAll('[data-sail]').forEach((b) => b.addEventListener('click', () => { sfx.click(); onSail(b.dataset.sail); }));
  }
  function bar(f, label, cls = 'gold') { return `<div class="pbar ${cls}"><i style="width:${Math.max(0, Math.min(1, f)) * 100}%"></i><span>${label}</span></div>`; }

  // ------------------------------------------------------------ market
  function market(s) {
    const groups = {};
    s.hold.forEach((h, i) => { (groups[h.id] = groups[h.id] || []).push(i); });
    const wanted = s.wanted[region];
    const needs = {}; for (const c of s.contracts) if (c.kind === 'deliver') needs[c.fish] = (needs[c.fish] || 0) + c.n;
    const total = s.hold.reduce((a, h) => a + sellPrice(s, region, h), 0);
    const rows = Object.entries(groups).sort((a, b) => FISH[b[0]].price - FISH[a[0]].price).map(([id, idx]) => {
      const f = FISH[id], each = idx.map((i) => sellPrice(s, region, s.hold[i])), sum = each.reduce((a, b) => a + b, 0);
      const kg = idx.reduce((a, i) => a + s.hold[i].kg, 0);
      return `<div class="mrow ${wanted === id ? 'want' : ''}"><i class="sw" style="background:${f.hue}"></i>
        <div class="mname"><b>${f.name}${f.legend ? ' <em class="leg">LEGEND</em>' : ''}</b><small>${idx.length} in hold · ${kg.toFixed(1)} kg${needs[id] ? ` · <span class="need">a contract wants ${needs[id]}</span>` : ''}</small></div>
        <button class="ghost sm" data-sell="${id}">Sell ${db(sum)}</button></div>`;
    }).join('');
    const w = wanted && FISH[wanted] ? `<div class="wanted">${REGIONS[region].port} is short of <b>${FISH[wanted].name}</b> today: they pay half as much again.</div>` : '';
    $('#pBody').innerHTML = `${w}<div class="pcard"><div class="mhead"><h4>Your catch <small>${s.hold.length} / ${boatStats(s).cap} barrels</small></h4>
      ${s.hold.length ? `<button class="primary sm" id="sellAll">SELL ALL ${db(total)}</button>` : ''}</div>
      ${rows || '<p class="empty">The hold is empty. Find a shoal (look for gulls and rippling water) and cast your net.</p>'}</div>
      <p class="hint">Prices drop a little for each fish of a kind you sell here, and recover while you're at sea. Fish from other seas fetch more.</p>`;
    const sellIds = (ids) => { let got = 0; for (const i of ids.sort((a, b) => b - a)) got += sell(s, region, i); if (got) { sfx.coin(Math.ceil(got / 40)); buzz(12); } return got; };
    root.querySelectorAll('[data-sell]').forEach((b) => b.addEventListener('click', act(() => sellIds(s.hold.map((h, i) => [h, i]).filter(([h]) => h.id === b.dataset.sell).map(([, i]) => i)))));
    const sa = $('#sellAll'); if (sa) sa.addEventListener('click', act(() => sellIds(s.hold.map((_, i) => i))));
  }

  // ------------------------------------------------------------ shipwright
  function wright(s) {
    const st = boatStats(s);
    const now = { hull: `${st.hp} hull`, sails: `${Math.round(st.speed * 100)}% speed`, hold: `${st.cap} barrels`, tackle: `${Math.round(st.zone * 100)}% net zone`, guns: `${st.volley} guns a side` };
    const next = (k, l) => ({ hull: `${UPGRADES.hull.hp[l]} hull`, sails: `${Math.round(UPGRADES.sails.speed[l] * 100)}% speed`, hold: `${UPGRADES.hold.cap[l]} barrels`, tackle: `${Math.round(UPGRADES.tackle.zone[l] * 100)}% zone, rarer fish`, guns: `${UPGRADES.guns.volley[l]} guns, ${UPGRADES.guns.reload[l]}s reload` })[k];
    const where = (l) => REGION_ORDER.find((r) => UP_PORT_MAX[r] >= l);
    $('#pBody').innerHTML = `<div class="ups">${UP_ORDER.map((k) => {
      const U = UPGRADES[k], l = s.up[k], c = upgradeCost(s, k), can = canUpgrade(s, k, region);
      const btn = can === 'max' ? '<span class="maxed">FINEST IN THE ISLES</span>'
        : can === 'port' ? `<span class="lock">Sold at ${REGIONS[where(l + 1)].port}</span>`
          : `<button class="${can === 'ok' ? 'primary' : 'ghost'} sm" data-up="${k}" ${can === 'ok' ? '' : 'disabled'}>${db(c)}</button>`;
      return `<div class="up"><div class="uhead"><b>${U.name}</b>${pips(l + 1)}</div><small>${U.lv[l]} · ${now[k]}</small>
        ${l < 3 ? `<p>Next: <b>${U.lv[l + 1]}</b>, ${next(k, l + 1)}</p>` : `<p>${U.what}</p>`}${btn}</div>`;
    }).join('')}</div>`;
    root.querySelectorAll('[data-up]').forEach((b) => b.addEventListener('click', act(() => { if (buyUpgrade(s, b.dataset.up, region)) { sfx.creak(); sfx.sting(); buzz([15, 20, 15]); } })));
  }

  // ------------------------------------------------------------ tavern
  function tavern(s) {
    fillContracts(s); onChange();
    const rows = s.contracts.map((c) => {
      const ready = contractReady(s, c);
      const what = c.kind === 'deliver' ? `Bring ${c.n} ${FISH[c.fish].name}` : `Sink ${c.n} pirate ship${c.n > 1 ? 's' : ''} in ${REGIONS[c.region].name}`;
      const prog = c.kind === 'deliver' ? `${Math.min(inHold(s, c.fish), c.n)} / ${c.n} in your hold` : `${c.got} / ${c.n} sunk`;
      return `<div class="contract ${ready ? 'ready' : ''}"><div><b>${what}</b><small>${prog}</small></div>
        <div class="rew">${db(c.gold)}<small>+${c.xp} xp</small></div>
        <button class="${ready ? 'primary' : 'ghost'} sm" data-turn="${c.id}" ${ready ? '' : 'disabled'}>${ready ? 'HAND IN' : 'OPEN'}</button></div>`;
    }).join('');
    $('#pBody').innerHTML = `<div class="pcard"><h4>Contracts on the board</h4>${rows}</div><div class="pcard rumour"><h4>Overheard</h4><p>${rumour(s)}</p></div>`;
    root.querySelectorAll('[data-turn]').forEach((b) => b.addEventListener('click', act(() => {
      const c = s.contracts.find((x) => String(x.id) === b.dataset.turn); if (!c) return;
      const ups = turnIn(s, c); if (ups === false) return;
      sfx.coin(4); buzz([15, 25]); fillContracts(s);
      if (ups) dialog({ over: 'LEVEL UP', title: `Captain level ${s.level}`, text: 'You have a new skill point to spend in the Captain tab.' });
    })));
  }
  function rumour(s) {
    const lines = [];
    const leg = legendOf(region);
    if (!s.log[leg]) lines.push(`\u201cThey say ${FISH[leg].name} swims in these waters. Look for the shoal where the gulls are golden.\u201d ${FISH[leg].lore}`);
    const ch = STORY[s.chapter];
    if (ch && ch.boss) lines.push(`\u201c${FOES[ch.boss].captain}\u2019s ship was sighted in ${REGIONS[ch.region].name}. She carries ${FOES[ch.boss].volley} guns a side, so don\u2019t go out under-gunned.\u201d`);
    lines.push('\u201cPirates won\u2019t follow you under the harbour guns. Run for port if a fight goes badly.\u201d');
    lines.push('\u201cSail slowly into a shoal before you cast. A fast boat scares the fish.\u201d');
    return lines[Math.floor(Date.now() / 20000) % lines.length];
  }

  // ------------------------------------------------------------ captain
  function captain(s) {
    const need = xpFor(s.level);
    $('#pBody').innerHTML = `<div class="cols"><div class="pcard"><h4>Captain, level ${s.level}</h4>${bar(s.xp / need, `${s.xp} / ${need} xp`)}
      <p class="hint">${s.sp ? `<b class="sp">${s.sp} skill point${s.sp > 1 ? 's' : ''} to spend.</b>` : 'Earn xp by landing fish, sinking pirates and finishing contracts.'}</p>
      ${Object.entries(SKILLS).map(([k, S]) => `<div class="skill"><div><b>${S.name}</b><small>${S.what}</small></div>${pips(s.skills[k], SKILL_MAX)}
        <button class="plus" data-sk="${k}" ${s.sp && s.skills[k] < SKILL_MAX ? '' : 'disabled'} aria-label="Raise ${S.name}">+</button></div>`).join('')}</div>
      <div class="pcard"><h4>Your record</h4>
        <div class="kv"><span>Fish landed</span><b>${s.stats.fish}</b></div><div class="kv"><span>Pirates sunk</span><b>${s.stats.sunk}</b></div>
        <div class="kv"><span>Doubloons earned</span><b>${s.stats.earned.toLocaleString()}</b></div><div class="kv"><span>Voyages</span><b>${s.stats.voyages}</b></div>
        <div class="kv"><span>Species in the logbook</span><b>${Object.keys(s.log).length} / ${Object.keys(FISH).length}</b></div></div></div>`;
    root.querySelectorAll('[data-sk]').forEach((b) => b.addEventListener('click', act(() => { const k = b.dataset.sk; if (s.sp > 0 && s.skills[k] < SKILL_MAX) { s.sp--; s.skills[k]++; sfx.blip(); buzz(12); } })));
  }

  // ------------------------------------------------------------ logbook
  function log(s) {
    $('#pBody').innerHTML = REGION_ORDER.map((r) => {
      const ids = [...fishIn(r), legendOf(r)], known = s.charts.includes(r);
      return `<h4 class="lhead">${known ? REGIONS[r].name : 'Uncharted waters'} <small>${ids.filter((i) => s.log[i]).length} / ${ids.length}</small></h4><div class="logs">${ids.map((id) => {
        const f = FISH[id], l = s.log[id];
        return l ? `<div class="fish ${f.legend ? 'leg' : ''}"><svg viewBox="0 0 48 24"><path fill="${f.hue}" d="M2 12c6-8 16-10 26-8 4 1 8 3 11 6l7-6v16l-7-6c-3 3-7 5-11 6C18 22 8 20 2 12z"/><circle cx="10" cy="10" r="1.6" fill="#0b1620"/></svg>
          <b>${f.name}</b><small>${l.n} caught · best ${l.best} kg</small></div>`
          : `<div class="fish unk"><svg viewBox="0 0 48 24"><path fill="currentColor" d="M2 12c6-8 16-10 26-8 4 1 8 3 11 6l7-6v16l-7-6c-3 3-7 5-11 6C18 22 8 20 2 12z"/></svg><b>${f.legend ? 'A legend' : '???'}</b><small>${known ? `worth about ${f.price}` : ''}</small></div>`;
      }).join('')}</div>`;
    }).join('');
  }

  const VIEWS = { harbour, market, wright, tavern, captain, log };
  function render(reset) {
    const s = getSave(), body = $('#pBody');
    // Only a tab change animates in; a sale or a refit redraws in place without a flicker.
    body.classList.toggle('in', !!reset);
    header(s); VIEWS[tab](s);
    if (reset) body.scrollTop = 0;
  }
  return {
    open(r, t = 'harbour') { region = r; tab = t; render(true); },
    render,
    get tab() { return tab; },
  };
}
