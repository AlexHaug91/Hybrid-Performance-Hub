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

function harness(saved=new Map()){
  let counter=0,now=Date.parse('2026-12-09T12:00:00Z'),interval=()=>{};
  const alerts=[],fields=new Map(),eventListeners=new Map(),blocked=new Set();
  const field=id=>({id,value:'',innerHTML:'',textContent:'',disabled:false,style:{setProperty(){}},
    dataset:{},classList:{add(){},remove(){},contains(){return false}},
    focus(){},scrollIntoView(){},setAttribute(){},addEventListener(){},showModal(){this.open=true},close(){this.open=false}});
  const body=field('liveBody');let dialog=null;
  const document={
    visibilityState:'visible',body:{appendChild(el){dialog=el}},
    getElementById(id){if(!fields.has(id))fields.set(id,field(id));return fields.get(id)},
    addEventListener(name,fn){eventListeners.set('document:'+name,fn)},
    querySelector(){return null},querySelectorAll(){return []},
    createElement(tag){
      const el=field(tag);el.listeners={};el.addEventListener=(name,fn)=>{el.listeners[name]=fn};
      el.querySelector=selector=>selector==='#liveBody'?body:null;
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
  vm.runInContext(live,context);
  const run=code=>vm.runInContext(code,context);
  run("nav=()=>{};toast=recordToast;renderAll=()=>{};renderLogUI=()=>{for(const [id,key] of [['logRpe','rpe'],['logDuration','duration'],['logNotes','notes']])document.getElementById(id).value=logState[key];logState.items.forEach((it,i)=>it.entries.forEach((entry,j)=>{for(const k of ['value','qty'])document.getElementById('l4-'+i+'-'+j+'-'+k).value=entry[k]}))}");
  const snapshot=code=>JSON.parse(run('JSON.stringify('+code+')'));
  const load=(id='upper')=>{run("document.getElementById('logDate').value='2026-12-09';document.getElementById('logType').value="+JSON.stringify(id)+";renderLogFields()")};
  const action=(name,index=run('logState.liveWorkout.entryIndex'))=>dialog.listeners.click({target:{closest:()=>({dataset:{liveAction:name,liveIndex:String(index)}})}});
  return {run,snapshot,load,action,alerts,saved,blocked,context,
    get dialog(){return dialog},get body(){return body},
    open(){return window.HybridLive.openFromLog()},
    setClock(t){now=t},gap(ms){now+=ms;interval()},advance(ms){for(let t=0;t<ms;t+=250){now+=Math.min(250,ms-t);interval()}},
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

test('interval: only time-based exercises are supported, timer never marks a drag completed',()=>{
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
