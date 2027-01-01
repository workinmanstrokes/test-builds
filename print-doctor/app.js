import {SYMPTOMS,getSymptom,searchSymptoms,REFERENCE,CHECKLIST,VERSION} from './data.js';
import {addEntry,listEntries,deleteEntry} from './log.js';
const $=q=>document.querySelector(q), main=$('#main');
const esc=t=>String(t??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const badge=s=>s.tested?'<span class="badge ok">Tested on a real Tina2S</span>':'<span class="badge">Untested on a real Tina2S</span>';
const card=s=>`<button class="card" data-id="${s.id}">${s.svg}<b>${s.name}</b><small>${s.desc}</small>${badge(s)}</button>`;
function picker(){main.innerHTML=`<h2>What does the print on your bed look like?</h2>
 <p class="look">Match the picture to what is on the build plate — you do not need the right words. Then follow the ranked fixes, one change at a time, and check the “what good looks like” step before printing again.</p>
 <input class="search" id="q" type="search" placeholder="Search faults, causes, settings… (works offline)" aria-label="Search symptoms">
 <div class="grid" id="grid">${SYMPTOMS.map(card).join('')}</div><p class="look" id="none" hidden>No fault matches that search. Try a word from the picture descriptions, like “hairs”, “corners” or “gaps”.</p>`;
 const grid=$('#grid');
 const wire=()=>grid.querySelectorAll('.card').forEach(b=>b.onclick=()=>location.hash='#/s/'+b.dataset.id);
 wire();
 $('#q').oninput=e=>{const r=searchSymptoms(e.target.value);grid.innerHTML=r.map(card).join('');$('#none').hidden=r.length>0;wire();};}
const verifyHtml=s=>`<section class="verify"><h3>Check the fix worked</h3><p><b>What good looks like:</b> ${s.good}</p><p><b>Still failing?</b> ${s.next}</p><p><a href="#/log/${s.id}">Log this fix and whether it worked</a></p></section>`;
function detail(id){const s=getSymptom(id);if(!s)return picker();
 main.innerHTML=`<a class="back" href="#/">‹ All symptoms</a><div class="hero">${s.svg}</div><h2>${s.name}</h2><p class="lead">${s.desc}</p>${badge(s)}
 <p class="look"><b>Match it by eye:</b> ${s.look}</p>
 <p class="note">Values are safe ranges for the <b>Tina2S phone app's slicer</b> (PLA assumed). Cura settings don't carry over. Change one thing at a time.</p>
 <div class="guide-btns"><button class="primary" id="guide">Guide me through the fixes, one at a time</button></div>
 <h3 class="sec">Likely causes, try them in order</h3><ol class="causes">${s.causes.map((c,i)=>`<li><span class="n">${i+1}</span><div><b>${c.cause}</b><p>${c.fix}</p>${c.setting?`<div class="val"><span>${c.setting}</span><b>${c.range}</b></div>`:''}</div></li>`).join('')}</ol>
 ${verifyHtml(s)}`;
 $('#guide').onclick=()=>location.hash=`#/guide/${s.id}/0`;}
function guide(id,step){const s=getSymptom(id);if(!s)return picker();
 if(step>=s.causes.length){main.innerHTML=`<a class="back" href="#/s/${s.id}">‹ ${s.name}</a><h2>Out of ranked fixes</h2><p class="look">You tried every listed cause for ${s.name}.</p>${verifyHtml(s)}`;return;}
 const c=s.causes[step];
 main.innerHTML=`<a class="back" href="#/s/${s.id}">‹ ${s.name}</a><h2>Fix ${step+1} of ${s.causes.length}: ${c.cause}</h2>${badge(s)}
 <p class="lead">${c.fix}</p>${c.setting?`<div class="val"><span>${c.setting}</span><b>${c.range}</b></div>`:''}
 <p class="look">Make only this change, print a small test, then answer:</p>
 <div class="guide-btns"><button class="primary" id="fixed">That fixed it</button><button id="still">Still failing — next fix</button><button id="skip">Doesn't match my print — skip</button></div>`;
 $('#fixed').onclick=()=>{main.innerHTML=`<a class="back" href="#/">‹ All symptoms</a><h2>Confirm it</h2>${verifyHtml(s)}`;};
 const next=()=>location.hash=`#/guide/${s.id}/${step+1}`;
 $('#still').onclick=next;$('#skip').onclick=next;}
function checklist(){let done=[];try{done=JSON.parse(localStorage.getItem('pd-checklist')||'[]');}catch{done=[];}
 main.innerHTML=`<h2>Pre-print checklist</h2><p class="look">Tick each item at the printer. It stays ticked on this device until you reset it for the next print.</p>
 <ul class="check">${CHECKLIST.map((c,i)=>`<li class="${done.includes(i)?'done':''}"><label><input type="checkbox" data-i="${i}" ${done.includes(i)?'checked':''}>${c}</label></li>`).join('')}</ul>
 <div class="guide-btns"><button id="reset">Reset for next print</button></div>`;
 main.querySelectorAll('input[type=checkbox]').forEach(b=>b.onchange=()=>{done=b.checked?[...new Set([...done,+b.dataset.i])]:done.filter(x=>x!==+b.dataset.i);localStorage.setItem('pd-checklist',JSON.stringify(done));checklist();});
 $('#reset').onclick=()=>{localStorage.removeItem('pd-checklist');checklist();};}
function reference(){main.innerHTML=`<h2>Tina2S quick reference</h2><p class="look">Print Doctor for Tina2S — 3D print troubleshooting, version ${VERSION}. Fully offline after install: no account, no backend, no tracking. It diagnoses the ${SYMPTOMS.length} faults below for one printer (Weedo Tina2S, PLA, Tina2S app slicer); it does not slice, control the printer, or cover other printers yet.</p>
 <table class="ref">${REFERENCE.map(r=>`<tr><th>${r.k}</th><td>${r.v}</td></tr>`).join('')}</table>
 <h3 class="sec">Every fault this app diagnoses</h3><ol class="causes">${SYMPTOMS.map(s=>`<li><div><b><a href="#/s/${s.id}">${s.name}</a></b> ${badge(s)}<p>${s.desc} Top cause: ${s.causes[0].cause} — ${s.causes[0].fix}</p></div></li>`).join('')}</ol>
 <h3 class="sec">Install</h3><p class="look"><b>PWA:</b> open the hosted page in Chrome on Android, menu ⋮ → “Install app” / “Add to Home screen”, open it once online, then it works in airplane mode. <b>Android APK:</b> install the sideloaded debug/release APK from the project releases, or build it with Capacitor (see README). Check the version above matches the release you installed.</p>
 <h3 class="sec">Scope and expansion</h3><p class="look">Single-printer scope is deliberate: Tina2S-specific values beat generic advice. Another printer is added only as its own tested data set (symptoms, ranges, reference), never by re-labelling Tina2S values. Until a fault shows “Tested”, its advice is unproven — see the test log in the repo (docs/TESTING.md).</p>`;}
async function log(preSymptom){const es=await listEntries();
 main.innerHTML=`<h2>Print log</h2><p class="look">Saved cases live only on this device. Log the fix you tried and whether it worked, so you can re-check it at the printer.</p><form id="f"><label>Photo <input type="file" name="photo" accept="image/*" capture="environment"></label>
 <label>Symptom <select name="symptom"><option value="">None</option>${SYMPTOMS.map(s=>`<option value="${s.id}" ${s.id===preSymptom?'selected':''}>${s.name}</option>`).join('')}</select></label>
 <label>Nozzle °C <input name="temp" type="number"></label><label>Offset mm <input name="offset" type="number" step="0.01"></label>
 <label>Speed mm/s <input name="speed" type="number"></label><label>Retraction mm <input name="retract" type="number" step="0.1"></label>
 <label>Result <select name="result"><option>Good</option><option>OK</option><option>Failed</option></select></label>
 <label>Notes <input name="notes"></label><button>Save</button></form>
 <ul class="log">${es.map(e=>`<li>${e.photo?`<img src="${e.photo}" alt="">`:''}<div><b>${esc(e.result)}</b> ${esc(getSymptom(e.symptom)?.name||'')} · ${new Date(e.date).toLocaleString()}<br>${esc(e.temp)}°C · ${esc(e.offset)}mm · ${esc(e.speed)}mm/s · ${esc(e.retract)}mm<br>${esc(e.notes)}</div><button data-del="${e.id}">✕</button></li>`).join('')||'<li>No prints logged yet.</li>'}</ul>`;
 $('#f').onsubmit=async ev=>{ev.preventDefault();const d=Object.fromEntries(new FormData(ev.target));const f=d.photo;d.photo=f&&f.size?await toData(f):'';await addEntry(d);log();};
 main.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{await deleteEntry(+b.dataset.del);log();});}
function toData(f){return new Promise(r=>{const img=new Image();img.onload=()=>{URL.revokeObjectURL(img.src);const k=Math.min(1,800/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=img.width*k;c.height=img.height*k;c.getContext('2d').drawImage(img,0,0,c.width,c.height);r(c.toDataURL('image/jpeg',.8));};img.onerror=()=>{URL.revokeObjectURL(img.src);r('');};img.src=URL.createObjectURL(f);});}
function route(){const h=location.hash;const tab=h.startsWith('#/log')?'log':h==='#/check'?'check':h==='#/ref'?'ref':'s';
 document.querySelectorAll('.tabs a').forEach(t=>t.toggleAttribute('aria-current',t.dataset.tab===tab));scrollTo(0,0);
 if(h.startsWith('#/guide/')){const[, ,id,step]=h.split('/');guide(id,+step||0);}
 else if(h.startsWith('#/s/'))detail(h.slice(4));
 else if(h.startsWith('#/log'))log(h.slice(6)||undefined);
 else if(h==='#/check')checklist();
 else if(h==='#/ref')reference();
 else picker();}
addEventListener('hashchange',route);route();
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js');
