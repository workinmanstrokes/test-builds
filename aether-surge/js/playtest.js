/* Aether Surge — Dark Rift balance update: per-run playtest telemetry.
 * Logs what the Game Test Lab review (VEX, 5.0/10) asked to be proven with
 * data, not assertions: XP-to-level time, deaths by wave, and boss attempts,
 * plus real-device stress samples (FPS + live enemy count at maximum wave
 * density). Pure logic is Node-testable; storage is localStorage
 * ("as_playtest_v1", last 20 sessions) in the browser, an injected store in
 * tests. Run data only — no PII, no user IDs. Export with PT.download()
 * (also on the ?debug=1 overlay) and read the summary on the results screen. */
(function(root){
"use strict";
var AS=root.AS||(root.AS={});
var PT={KEY:"as_playtest_v1",MAX_SESSIONS:20,MAX_STRESS:600};
function r1(n){return Math.round(n*10)/10;}
function memStore(){var d={};return {getItem:function(k){return k in d?d[k]:null;},setItem:function(k,v){d[k]=String(v);},removeItem:function(k){delete d[k];}};}
var _mem=null,_store=null;
function ambient(){try{if(typeof localStorage!=="undefined"&&localStorage)return localStorage;}catch(e){}if(!_mem)_mem=memStore();return _mem;}
PT.store=function(s){if(s)_store=s;return _store||ambient();};
/* ---- pure helpers (no DOM, no storage) ---- */
/* Schedule-row index (0-based) active at runT; +1 in stored records = wave no. */
PT.waveAt=function(schedule,runT){var w=0;for(var i=0;i<schedule.length;i++)if(schedule[i].t<=runT)w=i;return w;};
/* Published wave table, derived from the live schedule + enemy XP values:
   one row per schedule step: time window, HP x, damage x, spawns/sec and
   mix-weighted average XP per kill. runLen = end of the last wave (AS.RUN_LEN).
   Must equal AS.WAVE_TABLE (data.js). */
PT.waveTable=function(schedule,etypes,runLen){
  var rows=[];
  for(var i=0;i<schedule.length;i++){var s=schedule[i],tot=0,xp=0,k;
    for(k in s.mix){tot+=s.mix[k];xp+=s.mix[k]*((etypes[k]||{}).xp||0);}
    rows.push({w:i+1,from:s.t,to:i+1<schedule.length?schedule[i+1].t:runLen,hp:s.hp,dmg:s.dmg,rate:s.rate,xp:tot?Math.round(xp/tot*10)/10:0});}
  return rows;};
PT.blank=function(){return {v:2,startedAt:0,endedAt:0,mode:"surge",won:false,levels:[],choices:[],bank:[],evos:[],deaths:[],bosses:[],stress:[],shards:0,hpEnd:null,build:null};};
PT.current=null;
PT.begin=function(mode){var s=PT.blank();s.mode=mode||"surge";try{s.startedAt=Date.now();}catch(e){s.startedAt=0;}PT.current=s;return s;};
PT.levelUp=function(lv,runT){if(!PT.current)return;PT.current.levels.push({lv:lv,t:r1(runT)});};
/* VEX 6.7 follow-up: choice timestamps, bank balance over time, evolutions
   (normal + apex), so build completion vs the ~20-choice budget and governor
   feel are measured per run, not guessed from simulation. */
PT.choice=function(kind,name,runT){if(!PT.current)return;PT.current.choices.push({t:r1(runT),kind:kind,name:name||null});};
PT.bank=function(balance,runT){if(!PT.current)return;var b=PT.current.bank;if(b.length>=240)return;b.push({t:r1(runT),bal:Math.round(balance)});};
PT.evo=function(id,runT,apex){if(!PT.current)return;PT.current.evos.push({id:id,t:r1(runT),apex:!!apex});};
PT.shard=function(){if(PT.current)PT.current.shards++;};
PT.death=function(runT,schedule){if(!PT.current)return;PT.current.deaths.push({t:r1(runT),wave:PT.waveAt(schedule||AS.SCHEDULE||[],runT)+1});};
PT.bossAttempt=function(key,runT){if(!PT.current)return;PT.current.bosses.push({boss:key,t:r1(runT),outcome:"spawned"});};
PT.bossOutcome=function(key,won,runT,hp){if(!PT.current)return;for(var i=PT.current.bosses.length-1;i>=0;i--){var b=PT.current.bosses[i];if(b.boss===key&&b.outcome==="spawned"){b.outcome=won?"slain":"escaped";b.endT=r1(runT);b.killT=won?r1(runT-b.t):null;if(hp!=null)b.hpLeft=Math.round(hp);return;}}};
PT.stress=function(fps,enemies,runT){if(!PT.current)return;var s=PT.current.stress;if(s.length>=PT.MAX_STRESS)return;s.push({t:r1(runT),fps:fps,e:enemies});};
PT.summaryText=function(s){s=s||PT.current;if(!s)return "No playtest data yet.";
  var lv=s.levels.map(function(l){return "Lv"+l.lv+" @ "+l.t+"s";}).join(", ")||"no level-ups";
  var de=s.deaths.length?s.deaths.map(function(d){return "wave "+d.wave+" @ "+d.t+"s";}).join(", "):"no deaths";
  var bo=s.bosses.length?s.bosses.map(function(b){return b.boss+" "+b.outcome+(b.killT!=null?" in "+b.killT+"s":"")+(b.hpLeft!=null?" ("+b.hpLeft+" HP left)":"");}).join(", "):"no boss fights";
  var ch=(s.choices&&s.choices.length)?s.choices.length+" choices, first @ "+s.choices[0].t+"s":"no choices logged";
  var ev=(s.evos&&s.evos.length)?s.evos.map(function(e){return (e.apex?"apex:":"")+e.id+" @ "+e.t+"s";}).join(", "):"no evolutions";
  var bk="bank peak 0";if(s.bank&&s.bank.length){var pk=0;for(var j=0;j<s.bank.length;j++)if(s.bank[j].bal>pk)pk=s.bank[j].bal;bk="bank peak "+pk;}
  var st="no stress samples";
  if(s.stress.length){var min=s.stress[0].fps,maxE=0;for(var i=0;i<s.stress.length;i++){if(s.stress[i].fps<min)min=s.stress[i].fps;if(s.stress[i].e>maxE)maxE=s.stress[i].e;}
    st="min FPS "+min+" @ "+maxE+" enemies ("+s.stress.length+" samples)";}
  return lv+" • "+ch+" • Evos: "+ev+" • "+bk+" • Deaths: "+de+" • Bosses: "+bo+" • Stress: "+st;};
PT.end=function(won,store,extra){if(!PT.current)return null;var s=PT.current;s.won=!!won;if(extra){if(extra.hp!=null)s.hpEnd=Math.round(extra.hp);if(extra.build)s.build=extra.build;}try{s.endedAt=Date.now();}catch(e){s.endedAt=0;}
  PT.current=null;var st=PT.store(store),list=PT.load(store);list.unshift(s);if(list.length>PT.MAX_SESSIONS)list.length=PT.MAX_SESSIONS;
  try{st.setItem(PT.KEY,JSON.stringify(list));}catch(e){}
  return s;};
PT.load=function(store){var st=PT.store(store),raw=null;try{raw=st.getItem(PT.KEY);}catch(e){}if(!raw)return [];
  try{var l=JSON.parse(raw);return Array.isArray(l)?l:[];}catch(e){return [];}};
PT.exportJSON=function(store){return JSON.stringify(PT.load(store),null,2);};
PT.download=function(store){if(typeof document==="undefined")return false;
  try{var blob=new Blob([PT.exportJSON(store)],{type:"application/json"}),a=document.createElement("a");
    a.href=URL.createObjectURL(blob);a.download="aether-surge-playtest.json";a.click();
    setTimeout(function(){URL.revokeObjectURL(a.href);},1000);return true;}catch(e){return false;}};
/* Five-run roll-up for the phone playtest: medians/rates across sessions so
   "log at least five runs" ends in numbers, not five raw exports. */
PT.aggregate=function(list){list=list||PT.load();function med(a){if(!a.length)return null;a=a.slice().sort(function(x,y){return x-y;});return a[Math.floor(a.length/2)];}
  var first=[],counts=[],evoRuns=0,apexRuns=0,kills=0,outlasts=0,bossRuns=0,minFps=null;
  list.forEach(function(s){if(s.choices&&s.choices.length){first.push(s.choices[0].t);counts.push(s.choices.length);}
    if(s.evos&&s.evos.some(function(e){return !e.apex;}))evoRuns++;
    if(s.evos&&s.evos.some(function(e){return e.apex;}))apexRuns++;
    (s.bosses||[]).forEach(function(b){if(b.boss!=="sentinel")return;bossRuns++;if(b.outcome==="slain")kills++;else if(b.outcome==="escaped")outlasts++;});
    (s.stress||[]).forEach(function(x){if(x.t>=360&&x.t<=480&&(minFps===null||x.fps<minFps))minFps=x.fps;});});
  return {runs:list.length,medianFirstChoiceT:med(first),medianChoices:med(counts),
    evoRunRate:list.length?evoRuns/list.length:0,apexRunRate:list.length?apexRuns/list.length:0,
    sentinel:{attempts:bossRuns,kills:kills,outlasts:outlasts},minFps360to480:minFps};};
AS.playtest=PT;
if(typeof module!=="undefined"&&module.exports){module.exports=PT;}
})(typeof window!=="undefined"?window:globalThis);
