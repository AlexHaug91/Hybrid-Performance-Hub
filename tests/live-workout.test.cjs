'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

const MAIN='hyrox_performance_hub_v1';
const DRAFTS='hyrox_performance_hub_v4_drafts';
const html=readFileSync(join(__dirname,'..','index.html'),'utf8');
const core=html.match(/<script>([\s\S]*)<\/script>/)[1].replace(/init\(\);\s*$/,'');
const live=readFileSync(join(__dirname,'..','live-workout.js'),'utf8');

function harness(saved=new Map(),bootstrap=false){
  let counter=0,now=Date.parse('2026-12-09T12:00:00Z'),interval=()=>{};
  const alerts=[],fields=new Map(),eventListeners=new Map(),blocked=new Set();
  const field=id=>({id,value:'',innerHTML:'',textContent:'',disabled:false,style:{setProperty(){}},
    dataset:{},classList:{add(){},remove(){},contains(){return false}},
    focus(){},scrollIntoView(){},setAttribute(){},listeners:{},querySelector(){return null},addEventListener(name,fn){this.listeners[name]=fn},showModal(){this.open=true},close(){this.open=false}});
  const body=field('liveBody');let dialog=null;
  const errorNode={hidden:true,set textContent(value){body.innerHTML=body.innerHTML.replace(/(<p class=\"live-error\"[^>]*>)[\s\S]*?(<\/p>)/,(_,start,end)=>start+value+end)}};
  const document={
    visibilityState:'visible',body:{appendChild(el){dialog=el}},
    getElementById(id){if(!fields.has(id))fields.set(id,field(id));return fields.get(id)},
    addEventListener(name,fn){eventListeners.set('document:'+name,fn)},
    querySelector(){return null},querySelectorAll(){return []},
    createElement(tag){
      const el=field(tag);el.listeners={};el.addEventListener=(name,fn)=>{el.listeners[name]=fn};
      el.querySelector=selector=>selector==='#liveBody'?body:selector==='.live-error'?errorNode:null;
      el.contains=()=>false;
      return el;
    }
  };
  const window={addEventListener(name,fn){eventListeners.set('window:'+name,fn)}};
  class Clock extends Date{static now(){return now}}
  const context=vm.createContext({document,window,Date:Clock,structuredClone,crypto:{randomUUID:()=>String(++counter)},
    localStorage:{getItem:key=>saved.get(key)??null,setItem:(key,val)=>{if(blocked.has(key))throw Error('Storage blocked');saved.set(key,val)},removeItem:key=>saved.delete(key)},
    setInterval(fn){interval=fn;return 1},clearInterval(){interval=()=>{}},requestAnimationFrame:fn=>fn(),
    alert:message=>alerts.push(message),confirm:()=>true,recordToast(){},console});
  vm.runInContext(core,context);
  const run=code=>vm.runInContext(code,context);
  run("nav=()=>{};toast=recordToast;renderAll=()=>{};renderLogUI=()=>{for(const [id,key] of [['logRpe','rpe'],['logDuration','duration'],['logNotes','notes']])document.getElementById(id).value=logState[key];logState.items.forEach((it,i)=>it.entries.forEach((entry,j)=>{for(const k of ['value','qty'])document.getElementById('l4-'+i+'-'+j+'-'+k).value=entry[k];if(entry.hyroxInput)for(const k of Object.keys(entry.hyroxInput))document.getElementById('hr-'+i+'-'+j+'-'+k).value=entry.hyroxInput[k]}));window.HybridLive?.syncManualFields()}");
  const snapshot=code=>JSON.parse(run('JSON.stringify('+code+')'));
  const load=(id='upper')=>{run("document.getElementById('logDate').value='2026-12-09';document.getElementById('logType').value="+JSON.stringify(id)+";renderLogFields()")};
  if(bootstrap)load('interval');
  vm.runInContext(live,context);
  const action=(name,index=run('logState.liveWorkout.entryIndex'))=>dialog.listeners.click({target:{closest:()=>({dataset:{liveAction:name,liveIndex:String(index)}})}});
  return {run,snapshot,load,action,alerts,saved,blocked,context,
    get dialog(){return dialog},get body(){return body},
    open(){return window.HybridLive.openFromLog()},
    setClock(t){now=t},gap(ms){now+=ms;interval()},advance(ms){for(let t=0;t<ms;t+=250){now+=Math.min(250,ms-t);interval()}},
    pagehide(){eventListeners.get('window:pagehide')?.()},
    unload(event){eventListeners.get('window:beforeunload')?.(event)},
    language(){eventListeners.get('window:hybrid:languagechange')?.()},
    visibility(hidden){document.visibilityState=hidden?'hidden':'visible';eventListeners.get('document:visibilitychange')?.()},
    window};
}

test('launch Live strength as an additive draft without completed sets or new history',()=>{
  const h=harness();h.load();
  assert.equal(h.open(),true);
  assert.equal(h.snapshot('logState.liveWorkout.mode'),'strength');
  assert.equal(h.snapshot('logState.liveWorkout.status'),'ready');
  assert.equal(h.snapshot('countLog().done'),0);
  assert.equal(h.snapshot('data.logs.length'),0);
  assert.equal(h.snapshot('Object.keys(logDrafts).length'),1);
  assert.equal(h.snapshot('prepareDataForPwaUpdate().reason'),'forms');
  assert.equal(h.snapshot('validateBackup({...data,draftsV4:logDrafts}).version'),1);
  assert.match(h.body.innerHTML,/LIVE WORKOUT/);
});

test('strength: explicitly confirm set, enter rest, pause, and save through the original partial logger',()=>{
  const h=harness();h.load();h.open();h.action('pause');
  h.action('done');
  assert.equal(h.snapshot('logState.items[0].entries[0].done'),true);
  assert.equal(h.snapshot('logState.liveWorkout.rest'),true);
  h.action('pause');
  assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');
  h.action('review');
  h.action('partial');
  assert.equal(h.snapshot('data.logs.length'),1);
  assert.equal(h.snapshot('data.logs[0].status'),'partial');
  assert.equal(h.snapshot('data.logs[0].exercises[0].sets[0].done'),true);
  assert.equal(h.saved.has(MAIN),true);
});

test('a failed localStorage write cannot record a done set, lose the old draft, or display false success',()=>{
  const h=harness();h.load();h.open();
  const key=h.run('logKey'),original=h.saved.get(DRAFTS);
  h.blocked.add(DRAFTS);h.action('done');
  assert.equal(h.snapshot('logState.items[0].entries[0].done'),false);
  assert.equal(h.saved.get(DRAFTS),original);
  assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),0);
  assert.match(h.body.innerHTML,/Kunne ikke lagre/);
  h.blocked.clear();h.action('done');
  assert.equal(h.snapshot('logState.items[0].entries[0].done'),true);
  assert.notEqual(h.saved.get(DRAFTS),original);
  assert.equal(h.snapshot('Object.keys(logDrafts).includes(logKey)'),true);
});

test('interval: timed phase advances, timer never marks a drag completed',()=>{
  const h=harness();h.load('interval');
  const support=h.snapshot('logState.items.map(i=>({kind:i.kind,basis:i.intervalPlan?.basis,seconds:i.intervalPlan?.seconds}))');
  if(support.some(x=>x.basis!=='time'))return;
  assert.equal(h.open(),true);
  h.run('logState.items[0].intervalPlan.seconds=1');
  h.action('pause');
  h.advance(1250);
  assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),1);
  assert.equal(h.snapshot('logState.items[0].entries[0].done'),false);
  assert.equal(h.snapshot('data.logs.length'),0);
});

test('backgrounding pauses the running timer; reopening a session never assumes background elapsed time',()=>{
  const h=harness();h.load();h.open();h.action('pause');
  h.advance(1000);h.visibility(true);
  assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');
  const elapsed=h.snapshot('logState.liveWorkout.elapsedMs');
  h.advance(10000);h.visibility(false);
  assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),elapsed);
});

test('Live draft is included in existing version:1 JSON backups; invalid Live state is rejected',()=>{
  const h=harness();h.load();h.open();
  const backup=h.snapshot('({...data,draftsV4:logDrafts})');
  assert.equal(backup.version,1);
  const state=backup.draftsV4[Object.keys(backup.draftsV4)[0]].state;
  assert.equal(state.liveWorkout.version,1);
  state.liveWorkout.entryIndex=999999;
  assert.throws(()=>h.run('validateBackup('+JSON.stringify(backup)+')'),/Live Workout/);
});

test('legacy manual logging still works when no Live mode is started',()=>{
  const h=harness();h.load();
  assert.equal(h.run('logState.liveWorkout === undefined'),true);
  h.run("logState.items[0].entries[0].done=true;logState.items[0].entries[0].value='60';logState.items[0].entries[0].qty='8';renderLogUI();saveLog('partial')");
  assert.equal(h.snapshot('data.logs.length'),1);
  assert.equal(h.snapshot('data.logs[0].status'),'partial');
});

test('pause immediately updates Live status and presentation',()=>{
  const h=harness();h.load();h.open();h.action('pause');
  h.action('pause');
  assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');
  assert.match(h.body.innerHTML,/Pauset/);
  assert.match(h.body.innerHTML,/Start \/ fortsett/);
});

test('review can confirm previously unregistered interval phases without automatic completion',()=>{
  const h=harness();h.load('interval');
  const plans=h.snapshot('logState.items.map(i=>i.intervalPlan?.basis)');
  if(plans.some(p=>p!=='time'))return;
  h.open();h.action('review');
  assert.equal(h.snapshot('countLog().done'),0);
  assert.match(h.body.innerHTML,/live-review-list/);
  h.dialog.listeners.click({target:{closest:()=>({dataset:{liveAction:'review-done',liveIndex:'0'}})}});
  assert.equal(h.snapshot('logState.items[0].entries[0].done'),true);
  assert.equal(h.snapshot('logState.liveWorkout.status'),'review');
});

test('final Live workout completion writes exactly one historical result',()=>{
  const h=harness();h.load();h.open();h.action('done');
  h.action('review');h.action('complete');
  assert.equal(h.snapshot('data.logs.length'),1);
  assert.equal(h.snapshot('data.logs[0].status'),'complete');
  assert.equal(h.snapshot('data.logs[0].exercises[0].sets[0].done'),true);
});


test('M13-001: foreground timer survives multiple checkpoints and manual pause counts all time',()=>{
  const h=harness();h.load();h.open();h.action('pause');
  h.advance(13000);
  assert.equal(h.snapshot('logState.liveWorkout.status'),'active');
  assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),10000);
  h.advance(1500);h.action('pause');
  assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),14500);
  assert.equal(h.snapshot('countLog().done'),0);
});

test('M13-001: real ticker interruption pauses without counting the entire gap; resume works',()=>{
  const h=harness();h.load();h.open();h.action('pause');
  h.advance(4000);h.gap(10000);
  assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');
  assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),7000);
  h.action('pause');h.advance(6000);
  assert.equal(h.snapshot('logState.liveWorkout.status'),'active');
  h.action('pause');
  assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),13000);
});

test('M13-001: rest finishes automatically after more than three seconds without marking next set',()=>{
  const h=harness();h.load();h.open();h.action('pause');
  h.run('logState.liveWorkout.restSeconds=8');
  h.action('done');h.advance(8250);
  assert.equal(h.snapshot('logState.liveWorkout.status'),'active');
  assert.equal(h.snapshot('logState.liveWorkout.rest'),false);
  assert.equal(h.snapshot('countLog().done'),1);
});

test('M13-001: interval transition after more than three seconds does not confirm results',()=>{
  const h=harness();
  h.run("data.workouts.find(w=>w.id==='interval').exercises=[makeIntervalPart('Intervall',{basis:'time',seconds:8,meters:null,speedKmh:12,speedUnit:'km/t',distanceUnit:'km',timeUnit:'sec'}),makeIntervalPart('Pause',{basis:'time',seconds:8,meters:null,speedKmh:4,speedUnit:'km/t',distanceUnit:'km',timeUnit:'sec'})]");
  h.load('interval');
  assert.equal(h.open(),true);h.action('pause');h.advance(8000);
  assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),1);
  assert.equal(h.snapshot('countLog().done'),0);
});

test('M13-001: background after four active seconds preserves foreground time and stays paused',()=>{
  const h=harness();h.load();h.open();h.action('pause');
  h.advance(4000);h.visibility(true);
  assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');
  assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),4000);
  h.advance(10000);h.visibility(false);
  assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');
  assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),4000);
});

function timedPair(h){
  h.run("data.workouts.find(w=>w.id==='interval').exercises=[makeIntervalPart('Intervall',{basis:'time',seconds:4,meters:null,speedKmh:12,speedUnit:'km/t',distanceUnit:'km',timeUnit:'sec'}),makeIntervalPart('Pause',{basis:'time',seconds:8,meters:null,speedKmh:4,speedUnit:'km/t',distanceUnit:'km',timeUnit:'sec'})]");
  h.load('interval');assert.equal(h.open(),true);
}
function liveChange(h,field,value,index=0){
  h.dialog.listeners.change({target:{dataset:{liveField:field,liveIndex:String(index)},value}});
}

test('M13-002: Live actuals survive closing to ordinary logger and editing notes',()=>{
  const h=harness();h.load();h.open();
  liveChange(h,'value','75');liveChange(h,'qty','5');
  h.action('done');h.action('close');
  h.run("document.getElementById('logNotes').value='test';captureLogState()");
  assert.equal(h.snapshot('logState.items[0].entries[0].value'),'75');
  assert.equal(h.snapshot('logState.items[0].entries[0].qty'),'5');
  assert.equal(h.snapshot('countLog().done'),1);
});

test('M13-002: editing an interval actual removes only its outdated formatted text',()=>{
  const h=harness();timedPair(h);
  h.run("logState.items[0].entries[0].inputText={value:'12',qty:'0:04'}");
  liveChange(h,'value','13.25');
  assert.deepEqual(h.snapshot('logState.items[0].entries[0].inputText'),{qty:'0:04'});
  liveChange(h,'qty','0.125');
  assert.equal(h.run('logState.items[0].entries[0].inputText'),undefined);
  h.action('close');
  // Exercise the actual advanced-field renderer and its canonical-value reader.
  assert.match(h.run('advancedLogFields(logState.items[0],0,logState.items[0].entries[0],0)'),/value="13.25"/);
  assert.equal(h.run("readIntervalInput(logState.items[0].entries[0],'qty',{value:'0:08',dataset:{format:'duration'}})"),'0.125');
});

test('M13-002: failed pause persistence keeps Live open instead of closing an active session',()=>{
  const h=harness();h.load();h.open();h.action('pause');h.blocked.add(DRAFTS);
  h.action('close');assert.equal(h.dialog.open,true);
  assert.equal(h.snapshot('logState.liveWorkout.status'),'active');
  assert.match(h.body.innerHTML,/Kunne ikke lagre/);
  h.blocked.clear();h.action('close');assert.equal(h.dialog.open,false);
  assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');
});

test('M13-003: focused previous interval actual is written before automatic phase change, never to successor',()=>{
  const h=harness();timedPair(h);h.action('pause');
  h.dialog.contains=()=>true;
  h.run("document.activeElement={dataset:{liveField:'value',liveIndex:'0'},value:'13.5'}");
  h.advance(4000);
  assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),1);
  assert.equal(h.snapshot('logState.items[0].entries[0].value'),'13.5');
  assert.match(h.body.innerHTML,/AKTUELL DEL 2 AV 2/);
  assert.match(h.body.innerHTML,/data-live-field="value" data-live-index="1"/);
  const successor=h.snapshot('logState.items[1].entries[0].value');
  liveChange(h,'value','13.5',0);h.action('done',0);h.action('next',0);
  assert.equal(h.snapshot('logState.items[1].entries[0].value'),successor);
  assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),1);
  assert.equal(h.snapshot('countLog().done'),0);
  h.run('document.activeElement=null');liveChange(h,'value','4.5',1);
  assert.equal(h.snapshot('logState.items[1].entries[0].value'),'4.5');
});

test('M13-003: invalid focused result pauses without recording or advancing',()=>{
  const h=harness();timedPair(h);h.action('pause');
  h.dialog.contains=()=>true;
  h.run("document.activeElement={dataset:{liveField:'value',liveIndex:'0'},value:'-5'}");
  h.advance(4000);
  assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),0);
  assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');
  assert.notEqual(h.snapshot('logState.items[0].entries[0].value'),'-5');
  assert.match(h.body.innerHTML,/korriger resultatet/);
  assert.equal(h.snapshot('countLog().done'),0);
});

test('M13-002: closing while a valid actual field is focused persists its pending edit',()=>{
  const h=harness();h.load();h.open();
  h.dialog.contains=()=>true;
  h.run("document.activeElement={dataset:{liveField:'value',liveIndex:'0'},value:'77.5'}");
  h.action('close');assert.equal(h.dialog.open,false);
  h.run('captureLogState()');
  assert.equal(h.snapshot('logState.items[0].entries[0].value'),'77.5');
});

test('M13-003: manual next while actual input remains focused saves it on the original interval',()=>{
  const h=harness();timedPair(h);
  h.dialog.contains=()=>true;
  h.run("document.activeElement={dataset:{liveField:'value',liveIndex:'0'},value:'15'}");
  h.action('next');
  assert.equal(h.snapshot('logState.items[0].entries[0].value'),'15');
  assert.notEqual(h.snapshot('logState.items[1].entries[0].value'),'15');
  assert.match(h.body.innerHTML,/AKTUELL DEL 2 AV 2/);
  assert.equal(h.snapshot('countLog().done'),0);
});

function liveInput(h,field,value,index=h.run('logState.liveWorkout.entryIndex')){
 h.dialog.listeners.input({target:{dataset:{liveField:field,liveIndex:String(index)},value}});
}
function focusLive(h,field,value,index=h.run('logState.liveWorkout.entryIndex')){
 h.dialog.contains=()=>true;h.context.focused={dataset:{liveField:field,liveIndex:String(index)},value};h.run('document.activeElement=focused');
}
function returnToLive(h,id){h.context.id=id;h.run('editSavedLog(id)');assert.equal(h.open(),true)}

test('M13-005: input persists 75 kg / 5 reps immediately without replacing the body or requiring blur',()=>{
 const h=harness();h.load();h.open();const before=h.body.innerHTML;
 liveInput(h,'value','75');liveInput(h,'qty','5');
 assert.equal(h.body.innerHTML,before);
 const entry=JSON.parse(h.saved.get(DRAFTS))[h.run('logKey')].state.items[0].entries[0];assert.equal(entry.value,'75');assert.equal(entry.qty,'5');assert.equal(entry.done,false);
 h.action('done');h.action('review');h.action('partial');assert.equal(h.snapshot('data.logs[0].exercises[0].sets[0].value'),75);assert.equal(h.snapshot('data.logs[0].exercises[0].sets[0].qty'),5);
});
test('M13-005: first done click captures a focused field and confirms exactly the intended set',()=>{
 const h=harness();h.load();h.open();focusLive(h,'value','72,5');h.action('done');
 assert.equal(h.snapshot('logState.items[0].entries[0].value'),'72.5');assert.equal(h.snapshot('countLog().done'),1);assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),1);
});
for(const field of ['value','qty'])test('M13-005: stale '+field+' input cannot change the next interval',()=>{
 const h=harness();timedPair(h);h.action('next');const before=h.snapshot('logState.items[1].entries[0]');liveInput(h,field,'999',0);assert.deepEqual(h.snapshot('logState.items[1].entries[0]'),before);
});
for(const event of ['background','pagehide','beforeunload'])test('M13-006: '+event+' saves a focused value without blur and restores it paused',()=>{
 const h=harness();h.load();h.open();h.action('pause');focusLive(h,'value','88.5');
 if(event==='background')h.visibility(true);if(event==='pagehide')h.pagehide();if(event==='beforeunload')h.unload({preventDefault(){throw Error('Valid stored draft must not block reload')}});
 const key=h.run('logKey'),stored=JSON.parse(h.saved.get(DRAFTS))[key].state;assert.equal(stored.items[0].entries[0].value,'88.5');assert.equal(stored.liveWorkout.status,'paused');
 const reload=harness(new Map(h.saved));reload.load();assert.equal(reload.open(),true);assert.equal(reload.snapshot('logState.items[0].entries[0].value'),'88.5');assert.equal(reload.snapshot('logState.liveWorkout.status'),'paused');assert.equal(reload.snapshot('countLog().done'),0);
});
for(const raw of ['-','-5','88.','not a number','<img src=x onerror=alert(1)>'])test('M13-006: unfinished raw input survives restart safely: '+raw,()=>{
 const h=harness();h.load();h.open();liveInput(h,'value','75');liveInput(h,'value',raw);
 assert.equal(h.snapshot('logState.items[0].entries[0].value'),'75');assert.equal(h.snapshot('logState.liveWorkout.inputs.value'),raw);assert.equal(h.snapshot('window.HybridLive.hasPendingInputs()'),true);
 assert.equal(h.snapshot('validateBackup({...data,draftsV4:logDrafts}).version'),1);
 const reload=harness(new Map(h.saved));reload.load();reload.open();assert.equal(reload.snapshot('logState.liveWorkout.inputs.value'),raw);assert.ok(!reload.body.innerHTML.includes('<img src=x'));
 reload.action('done');assert.equal(reload.snapshot('countLog().done'),0);reload.action('close');assert.equal(reload.dialog.open,false);assert.equal(reload.snapshot('logState.liveWorkout.inputs.value'),raw);assert.equal(reload.run('document.getElementById("l4-0-0-value").value'),raw);reload.open();
 liveInput(reload,'value','80,5');assert.equal(reload.run('logState.liveWorkout.inputs'),undefined);reload.action('done');assert.equal(reload.snapshot('logState.items[0].entries[0].value'),'80.5');
});
test('M13-006: a failed input write keeps new values in memory, blocks completion and retries safely',()=>{
 const h=harness();h.load();h.open();const old=h.saved.get(DRAFTS);h.blocked.add(DRAFTS);liveInput(h,'value','88.5');liveInput(h,'qty','5');
 assert.equal(h.saved.get(DRAFTS),old);assert.equal(h.snapshot('logState.items[0].entries[0].value'),'88.5');assert.equal(h.snapshot('logState.items[0].entries[0].qty'),'5');assert.match(h.body.innerHTML,/Ikke lukk appen/);
 h.action('done');assert.equal(h.snapshot('countLog().done'),0);let prevented=false;h.unload({preventDefault(){prevented=true},returnValue:null});assert.equal(prevented,true);
 h.blocked.clear();h.action('done');assert.equal(h.snapshot('countLog().done'),1);h.action('review');h.action('partial');assert.equal(h.snapshot('data.logs[0].exercises[0].sets[0].value'),88.5);assert.equal(h.snapshot('data.logs[0].exercises[0].sets[0].qty'),5);
});
test('M13-006: ordinary logging cannot silently save while restored Live input is unfinished',()=>{
 const h=harness();h.load();h.open();liveInput(h,'value','-5');assert.equal(h.run('saveLog("partial")'),undefined);assert.equal(h.snapshot('data.logs.length'),0);assert.match(h.alerts.at(-1),/Rett uferdige Live-felt/);
});
test('M13-006: raw rest input is retained without prematurely shortening an active rest timer',()=>{
 const h=harness();h.load();h.open();h.action('pause');h.action('done');liveInput(h,'restSeconds','1');assert.equal(h.snapshot('logState.liveWorkout.restSeconds'),90);assert.equal(h.snapshot('logState.liveWorkout.inputs.restSeconds'),'1');liveChange(h,'restSeconds','120');assert.equal(h.snapshot('logState.liveWorkout.restSeconds'),120);assert.equal(h.run('logState.liveWorkout.inputs'),undefined);
});
for(const inputs of [null,[],{entryIndex:1,value:'1'},{entryIndex:0,value:1},{entryIndex:0,value:'x'.repeat(33)},{entryIndex:0,unknown:'1'},{entryIndex:0}])test('M13-006: imported raw-input schema rejects '+JSON.stringify(inputs).slice(0,55),()=>{
 const h=harness();h.load();h.open();h.context.inputs=inputs;assert.throws(()=>h.run('validateBackup({...data,draftsV4:{[logKey]:{...logDrafts[logKey],state:{...logState,liveWorkout:{...logState.liveWorkout,inputs}}}}})'),/Live Workout/);
});
test('M13-007: previous part resets its clock while retaining exact total time',()=>{
 const h=harness();timedPair(h);h.run('logState.items.forEach(it=>it.intervalPlan.seconds=30)');h.action('pause');h.advance(2000);h.action('next');h.advance(3000);h.action('prev');
 assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),0);assert.equal(h.snapshot('logState.liveWorkout.phaseElapsedMs'),0);assert.equal(h.run('logState.liveWorkout.clockAt'),h.run('Date.now()'));assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),5000);assert.match(h.body.innerHTML,/>00:30</);
 h.advance(4000);assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),0);h.action('pause');assert.equal(h.snapshot('logState.liveWorkout.phaseElapsedMs'),4000);assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),9000);assert.equal(h.snapshot('countLog().done'),0);
});
test('M13-007: previous from review remains paused without completing any phase',()=>{const h=harness();timedPair(h);h.action('review');h.action('prev');assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');assert.equal(h.snapshot('logState.liveWorkout.phaseElapsedMs'),0);assert.equal(h.snapshot('countLog().done'),0)});
for(const status of ['partial','complete'])test('M13-008: re-saving an existing partial as '+status+' closes Live and preserves the same unique ID',()=>{
 const h=harness();h.load();h.open();liveInput(h,'value','75');liveInput(h,'qty','5');h.action('done');h.action('review');h.action('partial');const saved=h.snapshot('data.logs[0]');
 returnToLive(h,saved.id);liveInput(h,'value','77.5');h.action('review');h.action(status);
 assert.equal(h.dialog.open,false);assert.equal(h.snapshot('data.logs.length'),1);assert.equal(h.snapshot('data.logs[0].id'),saved.id);assert.equal(h.snapshot('data.logs[0].created'),saved.created);assert.equal(h.snapshot('data.logs[0].status'),status);assert.equal(h.snapshot('data.logs[0].exercises[0].sets[0].value'),77.5);
});
for(const status of ['partial','complete'])test('M13-008: failed '+status+' re-save keeps dialog, draft, old record and unique ID until retry',()=>{
 const h=harness();h.load();h.open();h.action('done');h.action('review');h.action('partial');const before=h.snapshot('data.logs[0]'),raw=h.saved.get(MAIN);
 returnToLive(h,before.id);liveInput(h,'value','80');h.action('review');h.blocked.add(MAIN);h.action(status);
 assert.equal(h.dialog.open,true);assert.equal(h.saved.get(MAIN),raw);assert.deepEqual(h.snapshot('data.logs[0]'),before);assert.equal(h.snapshot('data.logs.length'),1);
 h.blocked.clear();h.action(status);assert.equal(h.dialog.open,false);assert.equal(h.snapshot('data.logs.length'),1);assert.equal(h.snapshot('data.logs[0].id'),before.id);
});
test('M13-008: validation failure cannot be mistaken for successful saving',()=>{const h=harness();h.load();h.open();h.action('done');h.run('logState.rpe="99"');h.action('review');h.action('partial');assert.equal(h.dialog.open,true);assert.equal(h.snapshot('data.logs.length'),0);assert.match(h.alerts.at(-1),/RPE/)});
test('M13-009: English labels, errors and review preserve user text and all training data',()=>{
 const h=harness();h.load();h.run('data.workouts.find(w=>w.id==="upper").title="Min styrke Løping";logState.items[0].name="Egen øvelse <img>";uiLanguage="en"');h.open();
 assert.match(h.body.innerHTML,/Live strength/);assert.match(h.body.innerHTML,/Start \/ resume/);assert.match(h.body.innerHTML,/Min styrke Løping/);assert.match(h.body.innerHTML,/Egen øvelse &lt;img&gt;/);assert.doesNotMatch(h.body.innerHTML,/Klar til å starte|Tilbake til vanlig logging|Standard hvile/);
 liveInput(h,'qty','1.5');assert.match(h.body.innerHTML,/whole number/);liveInput(h,'qty','5');h.action('review');assert.match(h.body.innerHTML,/Save ongoing/);assert.match(h.body.innerHTML,/Complete workout/);assert.equal(h.snapshot('data.logs.length'),0);
});
test('M13-009: changing language with unfinished input preserves it and updates the error',()=>{const h=harness();h.load();h.open();liveInput(h,'value','-5');h.run('uiLanguage="en"');h.language();assert.equal(h.snapshot('logState.liveWorkout.inputs.value'),'-5');assert.match(h.body.innerHTML,/non-negative/);assert.match(h.body.innerHTML,/Live strength/);h.run('uiLanguage="nb"');h.language();assert.equal(h.snapshot('logState.liveWorkout.inputs.value'),'-5');assert.match(h.body.innerHTML,/Live styrke/)});
test('M13-006: ordinary logging can explicitly correct restored unfinished Live input',()=>{
 const h=harness();h.load();h.open();liveInput(h,'value','75');liveInput(h,'value','-5');
 const reload=harness(new Map(h.saved));reload.load();reload.run('document.getElementById("l4-0-0-value").value="80";captureLogState()');
 assert.equal(reload.run('logState.liveWorkout.inputs'),undefined);assert.equal(reload.snapshot('logState.items[0].entries[0].value'),'80');reload.run('toggleLogEntry(0,0,"done");saveLog("partial")');assert.equal(reload.snapshot('data.logs[0].exercises[0].sets[0].value'),80);
});
test('M13-006: legacy Live JSON without raw-input fields still imports and resumes unchanged',()=>{
 const h=harness();h.load();h.open();const old=h.snapshot('({...data,draftsV4:logDrafts})');assert.ok(!Object.hasOwn(old.draftsV4[h.run('logKey')].state.liveWorkout,'inputs'));h.context.old=old;assert.equal(h.run('validateBackup(old).version'),1);
 const reload=harness(new Map(h.saved));reload.load();reload.open();assert.equal(reload.run('logState.liveWorkout.inputs'),undefined);assert.equal(reload.snapshot('logState.liveWorkout.entryIndex'),0);
});
test('M13-006: background pause updates visible status and controls while the result field remains focused',()=>{
 const h=harness();h.load();h.open();h.action('pause');focusLive(h,'value','88.5');h.visibility(true);
 assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');assert.match(h.body.innerHTML,/Live styrke · Pauset/);assert.match(h.body.innerHTML,/Start \/ fortsett/);assert.match(h.body.innerHTML,/value="88.5"/);
});

for(const event of ['background','pagehide','beforeunload'])test('M13-010: '+event+' pauses in memory despite blocked storage and never resumes on recovery',()=>{
 const h=harness();h.load();h.open();h.action('pause');h.advance(6000);h.blocked.add(DRAFTS);focusLive(h,'value','88.5');const stored=h.saved.get(DRAFTS);
 if(event==='background')h.visibility(true);if(event==='pagehide')h.pagehide();let prevented=false;if(event==='beforeunload')h.unload({preventDefault(){prevented=true},returnValue:null});
 assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');assert.equal(h.run('logState.liveWorkout.clockAt'),null);assert.equal(h.snapshot('logState.items[0].entries[0].value'),'88.5');assert.equal(h.saved.get(DRAFTS),stored);assert.equal(h.run('logSaveStates.get(logKey).memoryOnly'),true);if(event==='beforeunload')assert.equal(prevented,true);
 const elapsed=h.snapshot('logState.liveWorkout.elapsedMs'),phase=h.snapshot('logState.liveWorkout.phaseElapsedMs');h.advance(10000);h.blocked.clear();h.advance(8000);
 assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),elapsed);assert.equal(h.snapshot('logState.liveWorkout.phaseElapsedMs'),phase);assert.equal(h.snapshot('countLog().done'),0);
 h.visibility(false);assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');assert.equal(JSON.parse(h.saved.get(DRAFTS))[h.run('logKey')].state.liveWorkout.status,'paused');h.advance(5000);assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),elapsed);
 h.action('pause');assert.equal(h.snapshot('logState.liveWorkout.status'),'active');h.advance(1000);h.action('pause');assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),elapsed+1000);
});
for(const mode of ['interval','rest'])test('M13-010: blocked background pause freezes '+mode+' without auto phase completion',()=>{
 const h=harness();if(mode==='interval'){timedPair(h);h.run('logState.items.forEach(it=>it.intervalPlan.seconds=2)')}else{h.load();h.open();h.run('logState.liveWorkout.restSeconds=2')}
 h.action('pause');if(mode==='rest')h.action('done');h.advance(1000);h.blocked.add(DRAFTS);h.visibility(true);
 const state=h.snapshot('logState.liveWorkout'),done=h.snapshot('countLog().done');assert.equal(state.status,'paused');h.advance(15000);h.blocked.clear();h.visibility(false);h.advance(8000);
 const after=h.snapshot('logState.liveWorkout');for(const key of ['entryIndex','elapsedMs','phaseElapsedMs','restElapsedMs','rest','status','clockAt'])assert.equal(after[key],state[key],key);assert.equal(h.snapshot('countLog().done'),done);
 h.action('pause');h.advance(1250);if(mode==='interval')assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),1);else assert.equal(h.snapshot('logState.liveWorkout.rest'),false);assert.equal(h.snapshot('countLog().done'),done);
});
test('M13-010: a missed background event still pauses on a ticker interruption while storage is blocked',()=>{
 const h=harness();h.load();h.open();h.action('pause');h.advance(4000);h.blocked.add(DRAFTS);h.gap(10000);assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');const elapsed=h.snapshot('logState.liveWorkout.elapsedMs');h.blocked.clear();h.advance(15000);assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),elapsed);
});
test('M13-010: a queued resume action cannot start the timer while the document is hidden',()=>{
 const h=harness();h.load();h.open();h.action('pause');h.visibility(true);h.action('pause');assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');assert.equal(h.run('logState.liveWorkout.clockAt'),null);h.visibility(false);h.action('pause');assert.equal(h.snapshot('logState.liveWorkout.status'),'active');
});
for(const raw of ['-','88.','<img src=x onerror=alert(1)>'])test('M13-011: return to ordinary logging keeps raw '+raw+' separate from results until corrected',()=>{
 const h=harness();h.load();h.open();liveInput(h,'value','75');liveInput(h,'value',raw);h.action('close');assert.equal(h.dialog.open,false);
 assert.equal(h.run('document.getElementById("l4-0-0-value").value'),raw);assert.equal(h.run('document.getElementById("l4-0-0-value").type'),'text');assert.equal(h.snapshot('logState.items[0].entries[0].value'),'75');assert.equal(h.snapshot('logState.liveWorkout.inputs.value'),raw);
 h.run('document.getElementById("logNotes").value="Notes must not discard unfinished input";captureLogState()');assert.equal(h.snapshot('logState.liveWorkout.inputs.value'),raw);assert.equal(h.snapshot('logState.items[0].entries[0].value'),'75');assert.equal(h.run('validateBackup({...data,draftsV4:logDrafts}).version'),1);
 for(const status of ['partial','complete']){h.context.status=status;h.run('saveLog(status)');assert.equal(h.snapshot('data.logs.length'),0);assert.match(h.alerts.at(-1),/Rett uferdige Live-felt/)}
 h.run('document.getElementById("l4-0-0-value").value="80.5";captureLogState()');assert.equal(h.run('logState.liveWorkout.inputs'),undefined);assert.equal(h.snapshot('logState.items[0].entries[0].value'),'80.5');h.run('toggleLogEntry(0,0,"done");saveLog("partial")');assert.equal(h.snapshot('data.logs[0].exercises[0].sets[0].value'),80.5);
});
test('M13-011: ordinary raw editing must not silently reinterpret 88. as valid result 88',()=>{
 const h=harness();h.load();h.open();liveInput(h,'value','75');liveInput(h,'value','-');h.action('close');h.run('document.getElementById("l4-0-0-value").value="88.";captureLogState()');assert.equal(h.snapshot('logState.liveWorkout.inputs.value'),'88.');assert.equal(h.snapshot('logState.items[0].entries[0].value'),'75');h.run('saveLog("partial")');assert.equal(h.snapshot('data.logs.length'),0);
});
test('M13-011: clearing unfinished text is explicit and preserves an unknown result rather than creating zero',()=>{
 const h=harness();h.load();h.open();liveInput(h,'value','-');h.action('close');h.run('document.getElementById("l4-0-0-value").value="";captureLogState();toggleLogEntry(0,0,"done");saveLog("partial")');assert.equal(h.run('logState.liveWorkout?.inputs'),undefined);assert.equal(h.snapshot('data.logs[0].exercises[0].sets[0].value'),null);
});
for(const field of ['value','qty'])test('M13-011: unfinished interval '+field+' retains Live decimal units in ordinary logging',()=>{
 const h=harness();timedPair(h);h.context.field=field;liveInput(h,field,'-');h.action('close');assert.equal(h.dialog.open,false);assert.equal(h.run('document.getElementById("l4-0-0-"+field).value'),'-');h.run('document.getElementById("l4-0-0-"+field).value=field==="qty"?"0.5":"13.5";captureLogState()');assert.equal(h.run('logState.liveWorkout.inputs'),undefined);assert.equal(h.snapshot('logState.items[0].entries[0][field]'),field==='qty'?'0.5':'13.5');h.run('toggleLogEntry(0,0,"done");saveLog("partial")');if(field==='qty')assert.equal(h.snapshot('data.logs[0].exercises[0].sets[0].actual.seconds'),30);else assert.equal(h.snapshot('data.logs[0].exercises[0].sets[0].actual.speedKmh'),13.5);
});
test('M13-011: rest text stays visible in the ordinary notice and can be corrected by reopening Live',()=>{
 const h=harness();h.load();h.open();liveInput(h,'restSeconds','-');h.action('close');assert.equal(h.dialog.open,false);assert.equal(h.snapshot('logState.liveWorkout.inputs.restSeconds'),'-');assert.match(h.run('document.getElementById("logLivePending").textContent'),/Uferdig hviletid: -/);h.run('saveLog("partial")');assert.equal(h.snapshot('data.logs.length'),0);h.open();liveChange(h,'restSeconds','120');h.action('close');assert.equal(h.snapshot('logState.liveWorkout.restSeconds'),120);assert.equal(h.run('logState.liveWorkout.inputs'),undefined);
});
test('M13-011: correcting a pending field in an existing historical draft updates only that same ID',()=>{
 const h=harness();h.load();h.open();liveInput(h,'value','75');h.action('done');h.action('review');h.action('partial');const saved=h.snapshot('data.logs[0]');returnToLive(h,saved.id);liveInput(h,'value','-');h.action('close');h.run('document.getElementById("l4-0-0-value").value="82.5";captureLogState();saveLog("partial")');assert.equal(h.snapshot('data.logs.length'),1);assert.equal(h.snapshot('data.logs[0].id'),saved.id);assert.equal(h.snapshot('data.logs[0].created'),saved.created);assert.equal(h.snapshot('data.logs[0].exercises[0].sets[0].value'),82.5);
});
test('M13-011: ordinary pending text and notice use English without changing the saved raw value',()=>{
 const h=harness();h.load();h.open();h.run('uiLanguage="en"');liveInput(h,'value','-');h.action('close');assert.match(h.run('document.getElementById("logLivePending").textContent'),/Unfinished Live draft/);assert.equal(h.run('document.getElementById("l4-0-0-value").value'),'-');assert.equal(h.snapshot('logState.liveWorkout.inputs.value'),'-');
});
test('M13-011: deferred Live bootstrap restores unfinished text in the initial ordinary logger without a redraw',()=>{
 const h=harness();timedPair(h);liveInput(h,'qty','0.');h.action('close');h.run('persist()');
 const reload=harness(new Map(h.saved),true);
 assert.equal(reload.run('document.getElementById("l4-0-0-qty").value'),'0.');assert.equal(reload.run('document.getElementById("logLivePending").hidden'),false);assert.equal(reload.snapshot('logState.liveWorkout.inputs.qty'),'0.');assert.equal(reload.snapshot('logState.items[0].entries[0].qty'),h.snapshot('logState.items[0].entries[0].qty'));assert.equal(reload.saved.get(DRAFTS),h.saved.get(DRAFTS));
});

function m15Mixed(h){
 h.run("data.workouts.find(w=>w.id==='interval').exercises=[makeIntervalPart('Oppvarming',{basis:'time',seconds:5,meters:null,speedKmh:8,speedUnit:'km/t',distanceUnit:'km',timeUnit:'sec'}),makeIntervalPart('Intervall',{basis:'distance',seconds:null,meters:1000,speedKmh:12,speedUnit:'km/t',distanceUnit:'km',timeUnit:'sec'}),makeIntervalPart('Pause',{basis:'time',seconds:3,meters:null,speedKmh:null,speedUnit:'km/t',distanceUnit:'km',timeUnit:'sec'})]");h.load('interval');assert.equal(h.open(),true);
}
function m15Hyrox(h){
 h.run("(()=>{const w=data.workouts.find(w=>w.id==='hyrox');w.mode='hyrox_rounds';w.hyroxRounds={rounds:[{id:'r1'},{id:'r2'}],restSeconds:3};w.exercises=[];for(const id of ['r1','r2']){const run=newHyroxPart(id,'run');run.hyrox.plan.meters=1000;const wall=newHyroxPart(id,'wall');wall.hyrox.plan.reps=20;wall.hyrox.plan.kg=6;w.exercises.push(run,wall)}})()");
 h.load('hyrox');assert.equal(h.open(),true);
}
test('M15: hybrid mixed intervals preview the next planned distance',()=>{const h=harness();m15Mixed(h);assert.match(h.body.innerHTML,/NESTE DEL/);assert.match(h.body.innerHTML,/Intervall/);assert.match(h.body.innerHTML,/1 km/);assert.equal(h.snapshot('countLog().done'),0)});
test('M15: time phase catches up in background and stops at manual distance gate',()=>{
 const h=harness();m15Mixed(h);h.action('pause');h.advance(1000);h.visibility(true);h.gap(9000);h.visibility(false);
 assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),1);assert.equal(h.snapshot('logState.liveWorkout.phaseElapsedMs'),5000);assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),10000);assert.equal(h.snapshot('countLog().done'),0);
 h.visibility(true);h.gap(30000);h.visibility(false);assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),1);assert.equal(h.snapshot('logState.liveWorkout.phaseElapsedMs'),35000);
});
test('M15: distance confirm records only actual value and measured time, then timed rest',()=>{
 const h=harness();m15Mixed(h);h.action('pause');h.advance(5000);h.advance(30000);
 liveInput(h,'value','');h.action('done');assert.equal(h.snapshot('countLog().done'),0);assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),1);
 liveInput(h,'value','0.85');h.action('done');assert.equal(h.snapshot('logState.items[1].entries[0].done'),true);assert.equal(h.snapshot('logState.items[1].entries[0].value'),'0.85');assert.equal(h.snapshot('logState.items[1].entries[0].qty'),'0.5');assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),2);h.advance(3000);assert.equal(h.snapshot('logState.liveWorkout.status'),'review');assert.equal(h.snapshot('countLog().done'),1);
});
test('M15: manual pause excludes background time on intervals',()=>{const h=harness();m15Mixed(h);h.action('pause');h.advance(2000);h.action('pause');h.visibility(true);h.gap(60000);h.visibility(false);assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),2000);assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');h.action('pause');h.advance(3000);assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),1)});
test('M15: timed phases can reconcile multiple boundaries without marking anything',()=>{
 const h=harness();timedPair(h);h.action('pause');h.visibility(true);h.gap(15000);h.visibility(false);assert.equal(h.snapshot('logState.liveWorkout.status'),'review');assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),12000);assert.equal(h.snapshot('countLog().done'),0)
});
test('M15: HYROX fields and next station are visible, no targets persisted automatically',()=>{
 const h=harness();m15Hyrox(h);assert.equal(h.snapshot('logState.liveWorkout.mode'),'hyrox');assert.match(h.body.innerHTML,/Wall Balls/);assert.match(h.body.innerHTML,/hyrox-meters/);assert.equal(h.snapshot('logState.items[0].entries[0].hyroxInput.meters'),'');assert.equal(h.snapshot('countLog().done'),0)
});
test('M15: HYROX lock duration counts in station, total, then separate transition and explicit next start',()=>{
 const h=harness();m15Hyrox(h);h.action('pause');h.advance(2000);h.visibility(true);h.gap(10000);h.visibility(false);
 assert.equal(h.snapshot('logState.liveWorkout.phaseElapsedMs'),12000);assert.equal(h.snapshot('countLog().done'),0);liveInput(h,'hyrox-meters','950');h.action('done');
 assert.equal(h.snapshot('logState.items[0].entries[0].hyroxInput.seconds'),'0:12');assert.equal(h.snapshot('logState.items[0].entries[0].hyroxInput.meters'),'950');assert.equal(h.snapshot('logState.liveWorkout.transition'),true);assert.equal(h.snapshot('logState.liveWorkout.timings[0]'),12000);
 h.visibility(true);h.gap(5000);h.visibility(false);assert.equal(h.snapshot('logState.liveWorkout.transitionMs'),5000);assert.equal(h.snapshot('logState.liveWorkout.phaseElapsedMs'),0);
 h.action('start-next');assert.equal(h.snapshot('logState.liveWorkout.transitions[1]'),5000);assert.equal(h.snapshot('logState.liveWorkout.transition'),false);assert.match(h.body.innerHTML,/hyrox-reps/);assert.match(h.body.innerHTML,/hyrox-kg/);
 h.advance(4000);liveInput(h,'hyrox-reps','18');liveInput(h,'hyrox-kg','6');h.action('done');assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),2);assert.equal(h.snapshot('logState.liveWorkout.transition'),false);h.advance(3000);assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),3);assert.equal(h.snapshot('countLog().done'),2);assert.equal(h.snapshot('logState.liveWorkout.transition'),true);
});
test('M15: active HYROX draft reload reconciles timestamp without duplicate elapsed or completion',()=>{
 const h=harness();m15Hyrox(h);h.action('pause');h.advance(2000);liveInput(h,'hyrox-meters','800');h.pagehide();const copy=harness(new Map(h.saved));copy.load('hyrox');copy.setClock(Date.parse('2026-12-09T12:00:10Z'));assert.equal(copy.open(),true);
 assert.equal(copy.snapshot('logState.liveWorkout.elapsedMs'),10000);assert.equal(copy.snapshot('logState.items[0].entries[0].hyroxInput.meters'),'800');assert.equal(copy.snapshot('countLog().done'),0);copy.visibility(false);assert.equal(copy.snapshot('logState.liveWorkout.elapsedMs'),10000)
});
test('M15: invalid HYROX raw value survives background and prevents marking',()=>{
 const h=harness();m15Hyrox(h);h.action('pause');liveInput(h,'hyrox-seconds','5:');h.visibility(true);h.gap(5000);h.visibility(false);h.action('done');assert.equal(h.snapshot('countLog().done'),0);assert.equal(h.snapshot('logState.items[0].entries[0].hyroxInput.seconds'),'5:');liveInput(h,'hyrox-seconds','0:07');h.action('done');assert.equal(h.snapshot('countLog().done'),1);assert.equal(h.snapshot('logState.items[0].entries[0].hyroxInput.seconds'),'0:07')
});
test('M15: HYROX partial save keeps measured time and actual fields, JSON validation',()=>{
 const h=harness();m15Hyrox(h);h.action('pause');h.advance(5000);liveInput(h,'hyrox-meters','950');h.action('done');h.advance(2000);h.action('review');h.action('use-duration');h.action('partial');
 const rec=h.snapshot('data.logs[0]');assert.equal(rec.status,'partial');assert.equal(rec.exercises[0].sets[0].hyroxActual.meters,950);assert.equal(rec.exercises[0].sets[0].hyroxActual.seconds,5);assert.equal(rec.liveTiming.elapsedMs,7000);assert.equal(rec.liveTiming.transitionMs,2000);assert.equal(h.run('validateBackup({...data,draftsV4:logDrafts}).version'),1);
});
test('M15: invalid timing metadata fails backup validation',()=>{const h=harness();m15Hyrox(h);h.run('logState.liveWorkout.timings[999]=123;logDraftPersist()');assert.throws(()=>h.run('validateBackup({...data,draftsV4:logDrafts})'),/Live Workout/)});
test('M15: backward or unreasonably long clock jump pauses without confirming work',()=>{const h=harness();m15Mixed(h);h.action('pause');h.setClock(Date.parse('2026-12-09T11:59:00Z'));h.visibility(false);assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');assert.equal(h.snapshot('countLog().done'),0)});
test('M15: background storage failure pauses in memory and retains raw HYROX fields',()=>{const h=harness();m15Hyrox(h);h.action('pause');h.advance(2000);h.blocked.add(DRAFTS);liveInput(h,'hyrox-meters','875');h.visibility(true);assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');assert.equal(h.snapshot('logState.items[0].entries[0].hyroxInput.meters'),'875');h.blocked.clear();h.visibility(false);assert.equal(h.snapshot('countLog().done'),0);assert.equal(h.snapshot('logState.liveWorkout.status'),'paused')});
test('M15: English HYROX next and timer labels',()=>{const h=harness();m15Hyrox(h);h.run('uiLanguage="en"');h.language();assert.match(h.body.innerHTML,/NEXT PART/);assert.match(h.body.innerHTML,/Background time is reconciled on return/);assert.match(h.body.innerHTML,/Confirm result/);assert.match(h.body.innerHTML,/Wall Balls/)});
test('M15: review editing restores measured time and can confirm actual distance without restarting',()=>{
 const h=harness();m15Hyrox(h);h.action('pause');h.advance(5000);h.action('review');h.action('review-edit',0);assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');assert.equal(h.snapshot('logState.liveWorkout.phaseElapsedMs'),5000);liveInput(h,'hyrox-meters','900');h.action('done');assert.equal(h.snapshot('logState.items[0].entries[0].hyroxInput.seconds'),'0:05');assert.equal(h.snapshot('countLog().done'),1)
});
test('M15: invalid timed field after a long background gap pauses at the known boundary',()=>{
 const h=harness();m15Mixed(h);h.action('pause');liveInput(h,'qty','-');h.visibility(true);h.gap(15000);h.visibility(false);assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');assert.equal(h.snapshot('logState.liveWorkout.phaseElapsedMs'),5000);assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),0);assert.equal(h.snapshot('countLog().done'),0)
});
test('M15 QA: review cannot confirm an invalid result in a different HYROX row',()=>{
 const h=harness();m15Hyrox(h);h.action('review');h.run('logState.items[1].entries[0].hyroxInput.reps="3.5"');h.action('review-done',1);assert.equal(h.snapshot('logState.items[1].entries[0].done'),false);assert.equal(h.snapshot('countLog().done'),0)
});
test('M15 QA: reviewing during a transition includes measured transition in its round',()=>{
 const h=harness();m15Hyrox(h);h.action('pause');h.advance(5000);liveInput(h,'hyrox-meters','900');h.action('done');h.advance(3000);h.action('review');assert.match(h.body.innerHTML,/Runde 1<\/span><strong>00:08<\/strong>/);assert.equal(h.snapshot('window.HybridLive.timingSnapshot().transitions[1]'),3000)
});
test('M15 QA: partial HYROX save resumes first unconfirmed station and same log ID',()=>{
 const h=harness();m15Hyrox(h);h.action('pause');h.advance(5000);liveInput(h,'hyrox-meters','900');h.action('done');h.advance(3000);h.action('review');h.action('partial');const id=h.snapshot('data.logs[0].id');returnToLive(h,id);assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),1);assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),8000);assert.equal(h.snapshot('logState.liveWorkout.transitionMs'),3000);h.action('pause');h.advance(2000);liveInput(h,'hyrox-reps','18');h.action('done');h.action('review');h.action('partial');assert.equal(h.snapshot('data.logs.length'),1);assert.equal(h.snapshot('data.logs[0].id'),id);assert.equal(h.snapshot('data.logs[0].liveTiming.elapsedMs'),10000)
});
test('M15 QA: failed pagehide write after suspended timed phase never accrues more than the phase boundary',()=>{
 const h=harness();m15Mixed(h);h.action('pause');h.visibility(true);h.gap(15000);h.blocked.add(DRAFTS);h.pagehide();assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');assert.equal(h.snapshot('logState.liveWorkout.phaseElapsedMs'),5000);assert.equal(h.snapshot('countLog().done'),0)
});
for(const failAt of [1,2])test('M15-004: HYROX rest rollback caps elapsed time when draft write '+failAt+' fails',()=>{
 const h=harness();m15Hyrox(h);h.action('pause');h.advance(1000);h.action('done');h.action('start-next');h.advance(1000);h.action('done');h.advance(1000);h.visibility(true);h.gap(15000);
 const original=h.context.localStorage.setItem;let writes=0;h.context.localStorage.setItem=(key,value)=>{if(key===DRAFTS&&++writes>=failAt)throw Error('quota');original(key,value)};
 h.visibility(false);assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),2);assert.equal(h.snapshot('logState.liveWorkout.phaseElapsedMs'),3000);assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),5000);assert.equal(h.snapshot('logState.liveWorkout.transitionMs'),0);assert.equal(h.snapshot('countLog().done'),2);
 h.context.localStorage.setItem=original;h.visibility(false);h.advance(10000);assert.equal(h.snapshot('logState.liveWorkout.status'),'paused');assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),5000);assert.equal(h.run('validateBackup({...data,draftsV4:logDrafts}).version'),1);
 h.action('pause');h.advance(250);assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),3);assert.equal(h.snapshot('logState.liveWorkout.transition'),true);assert.equal(h.snapshot('countLog().done'),2);
});
test('M15-004: normal HYROX rest catch-up still assigns excess background time to the transition',()=>{
 const h=harness();m15Hyrox(h);h.action('pause');h.advance(1000);h.action('done');h.action('start-next');h.advance(1000);h.action('done');h.visibility(true);h.gap(15000);h.visibility(false);
 assert.equal(h.snapshot('logState.liveWorkout.entryIndex'),3);assert.equal(h.snapshot('logState.liveWorkout.elapsedMs'),17000);assert.equal(h.snapshot('logState.liveWorkout.transitionMs'),12000);assert.equal(h.snapshot('logState.liveWorkout.timings[2]'),3000);assert.equal(h.snapshot('countLog().done'),2);
});
test('M15-005: a saved strength snapshot remains eligible for Live after its current template becomes interval',()=>{
 const h=harness();h.load();h.open();h.action('done');h.action('review');h.action('partial');const record=h.snapshot('data.logs[0]');
 h.run(`data.workouts.find(w=>w.id==='upper').mode='interval';data.workouts.find(w=>w.id==='upper').exercises=[makeIntervalPart('Intervall',{basis:'time',seconds:30,meters:null,speedKmh:12,speedUnit:'km/t',distanceUnit:'km',timeUnit:'sec'})];editSavedLog(${JSON.stringify(record.id)})`);
 assert.equal(h.open(),true);assert.equal(h.snapshot('logState.liveWorkout.mode'),'strength');assert.deepEqual(h.snapshot('data.logs[0]'),record);assert.equal(h.run('validateBackup({...data,draftsV4:logDrafts}).version'),1);
 h.action('review');h.action('partial');assert.equal(h.snapshot('data.logs.length'),1);assert.equal(h.snapshot('data.logs[0].id'),record.id);assert.deepEqual(h.snapshot('data.logs[0].exercises'),record.exercises);
});
test('M15-005: saved interval snapshots stay intervals after changing the current template to mixed',()=>{
 const h=harness();m15Mixed(h);h.action('review');h.action('review-done',0);h.action('partial');const record=h.snapshot('data.logs[0]');
 h.run(`data.workouts.find(w=>w.id==='interval').mode='mixed';data.workouts.find(w=>w.id==='interval').exercises=[{name:'Benkpress',dose:'1 × 5',target:'75',unit:'kg'}];editSavedLog(${JSON.stringify(record.id)})`);
 assert.equal(h.open(),true);assert.equal(h.snapshot('logState.liveWorkout.mode'),'interval');assert.deepEqual(h.snapshot('data.logs[0]'),record);
});

test('M16 race simulation uses existing HYROX Live, retains one log and passes core JSON validation',()=>{
 const r=require('../race-mode.js'),h=harness(),p=r.makePlan('p','Test race','2027-01-19','men-open'),snapshot=r.snapshot(p);
 const s={id:'s',planId:'p',workoutId:'race-w',date:'2026-12-09',format:'full',snapshot,parts:r.makeParts(snapshot,'full'),roxGoal:300};let i=0;
 h.context.raceWorkout=r.makeWorkout(s,p=>p+'-'+(++i),3);h.context.raceData={version:1,plans:[p],results:[],simulations:[s]};h.window.HybridRace={validateBackup:r.validateBackup};
 h.run('data.workouts.push(raceWorkout);data.raceMode=raceData');assert.equal(h.run('validateBackup(data).version'),1);
 h.load(s.workoutId);assert.equal(h.open(),true);assert.equal(h.snapshot('logState.items.length'),16);assert.equal(h.snapshot('countLog().done'),0);
 h.action('pause');h.advance(5000);h.action('done');assert.equal(h.snapshot('logState.items[0].entries[0].done'),true);
 h.action('review');h.action('partial');assert.equal(h.snapshot('data.logs.length'),1);assert.equal(h.run('validateBackup({...data,draftsV4:logDrafts}).version'),1);
 const result=r.simulationResult(s,h.snapshot('data.logs[0]'));assert.ok(result);assert.equal(result.completed,1);assert.equal(result.times[0],5);assert.equal(result.times[1],null);assert.equal(result.targetsMet,false);
 assert.equal(h.snapshot('data.raceMode.results.length'),0);
 h.run('data.raceMode.results.push({id:"broken"})');assert.throws(()=>h.run('validateBackup(data)'));
});

test('M16 race controller creates and saves a plan via UI; write failure preserves form; simulation starts existing Live',()=>{
 const h=harness(),race=readFileSync(join(__dirname,'..','race-mode.js'),'utf8');
 vm.runInContext(race,h.context);
 const host=h.context.document.getElementById('raceMode');
 const click=(action,key,id)=>host.listeners.click({target:{closest:()=>({dataset:{raceAction:action,key,id}})}});
 const input=(key,value)=>host.listeners.input({target:{dataset:{raceField:key},value,type:'text'}});
 click('new');input('title','Oslo <race>');input('date','2027-01-19');input('division','women-pro');
 assert.equal(h.window.HybridRace.dirty(),true);
 assert.equal(h.snapshot('prepareDataForPwaUpdate().reason'),'forms');
 h.blocked.add(MAIN);click('save');assert.equal(h.window.HybridRace.dirty(),true);assert.equal(h.run('data.raceMode'),undefined);
 h.blocked.clear();click('save');assert.equal(h.snapshot('data.raceMode.plans.length'),1);assert.match(host.innerHTML,/Oslo &lt;race&gt;/);assert.equal(h.window.HybridRace.dirty(),false);
 click('simulation','half');click('save');assert.equal(h.snapshot('data.raceMode.simulations.length'),1);assert.equal(h.snapshot('logState.items.length'),16);assert.equal(h.snapshot('countLog().done'),0);assert.match(h.body.innerHTML,/RACE SIMULATION/);
 assert.equal(h.run('validateBackup({...data,draftsV4:logDrafts}).version'),1);
 h.action('pause');h.advance(5000);h.action('done');h.action('review');h.action('partial');
 assert.equal(h.snapshot('data.logs.length'),1);
 assert.equal(h.snapshot('data.raceMode.results.length'),0);
 assert.equal(h.snapshot('data.raceMode.plans[0].division'),'women-pro');
 const id=h.snapshot('data.logs[0].id'),simId=h.snapshot('data.raceMode.simulations[0].id');
 click('resume-sim',null,simId);assert.equal(h.snapshot('logEditingId'),id);
 assert.equal(h.snapshot('countLog().done'),1);assert.match(h.body.innerHTML,/RACE SIMULATION/);
 h.action('review');h.action('partial');
 assert.equal(h.snapshot('data.logs.length'),1);assert.equal(h.snapshot('data.logs[0].id'),id);
});

test('M16-007/008: Race form isolates metadata fields and labels every run/station segment in all simulation formats',()=>{
 const h=harness();vm.runInContext(readFileSync(join(__dirname,'..','race-mode.js'),'utf8'),h.context);
 const host=h.context.document.getElementById('raceMode');
 const click=(action,key)=>host.listeners.click({target:{closest:()=>({dataset:{raceAction:action,key}})}});
 const input=(key,value)=>host.listeners.input({target:{dataset:{raceField:key},value,type:'text'}});
 click('new');assert.match(host.innerHTML,/class="race-grid race-plan-fields"/);
 for(const k of ['title','date','start','division','selected'])assert.match(host.innerHTML,new RegExp('data-race-field="'+k+'"'));
 input('title','Layout regression');input('date','2027-01-19');input('start','10:00');input('division','women-pro');click('save');
 assert.equal(h.snapshot('data.raceMode.plans[0].start'),'10:00');
 for(const mode of ['full','half','custom']){
  click('simulation',mode);
  assert.equal((host.innerHTML.match(/data-race-segment="run"/g)||[]).length,8);
  assert.equal((host.innerHTML.match(/data-race-segment="station"/g)||[]).length,8);
  assert.match(host.innerHTML,/<strong>Løping<\/strong>/);assert.match(host.innerHTML,/<strong>SkiErg<\/strong>/);
  assert.match(host.innerHTML,/data-race-field="runSeconds0"/);assert.match(host.innerHTML,/data-race-field="stationSeconds0"/);
  if(mode==='custom'){assert.match(host.innerHTML,/data-race-field="runMeters0"/);assert.match(host.innerHTML,/data-race-field="meters0"/)}
  else assert.match(host.innerHTML,new RegExp('<strong>Løping</strong><p class="muted">'+(mode==='half'?500:1000)+' m</p>'));
  click('cancel');
 }
 assert.equal(h.snapshot('data.raceMode.simulations.length'),0);
 assert.equal(h.snapshot('data.logs.length'),0);
});
