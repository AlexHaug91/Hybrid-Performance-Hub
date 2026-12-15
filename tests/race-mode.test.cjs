'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const r=require('../race-mode.js');
function plan(division='men-open'){return r.makePlan('p','Oslo','2027-01-19',division)}
function sim(format='full',division='men-open'){const snapshot=r.snapshot(plan(division));return {id:'s',planId:'p',workoutId:'w',date:'2026-12-11',format,snapshot,parts:r.makeParts(snapshot,format),roxGoal:format==='half'?150:300}}
function result(division='men-open'){return {id:'r',planId:'p',date:'2027-01-19',snapshot:r.snapshot(plan(division)),runs:Array(8).fill(360),stations:[270,270,300,330,270,150,270,360],rox:300,penalty:0,total:5400,note:''}}
function workout(s){let i=0;return r.makeWorkout(s,p=>p+'-'+(++i),5)}
function log(s){return {type:s.workoutId,exercises:workout(s).exercises.map(e=>({...e,sets:[{done:true,skipped:false,hyroxActual:{...e.hyrox.plan}}]})),liveTiming:{elapsedMs:r.simGoal(s)*1000,transitionMs:s.roxGoal*1000,phases:Object.fromEntries(s.parts.flatMap(p=>[p.runSeconds,p.stationSeconds]).map((t,i)=>[i,t*1000]))}}}
for(const [i,d] of r.divisions.entries())test('official station order and loads '+d,()=>{const p=r.preset(d);assert.deepEqual(p.map(x=>x.station),r.keys);assert.deepEqual(p.map(x=>x.meters),[1000,50,50,80,1000,200,100,null]);assert.equal(p[7].reps,100);for(const x of p)assert.equal(x.runMeters,1000);assert.deepEqual(p.map(x=>x.kg),[[null,102,78,null,null,16,10,4],[null,152,103,null,null,24,20,6],[null,152,103,null,null,24,20,6],[null,202,153,null,null,32,30,9]][i]);assert.equal(p[5].loadBasis,'per_hand')});
test('all three default budgets equal independent goals',()=>{for(const s of Object.values(plan().strategies))assert.equal(r.budget(s).delta,0);const p=plan();p.strategies.A.runs[0]+=10;assert.equal(r.budget(p.strategies.A).delta,10);assert.equal(r.budget(p.strategies.B).delta,0)});
test('time parser accepts seconds and clock syntax and preserves optional unknown',()=>{assert.equal(r.parseTime('1:30:00'),5400);assert.equal(r.parseTime('6:08'),368);assert.equal(r.parseTime('20'),20);assert.equal(r.parseTime('',true),null);assert.equal(r.parseTime('0:00',false,true),0);for(const x of ['','-1','1:60','1.5','2:3','0:00','13:00:00'])assert.throws(()=>r.parseTime(x))});
test('valid calendar dates, strategy values and divisions required',()=>{for(const [k,v] of [['date','2027-02-29'],['division','other'],['title',' '],['start','24:00'],['selected','D']])assert.throws(()=>r.validatePlan({...plan(),[k]:v}));});
test('snapshot immutable across edits to original competition',()=>{const p=plan(),s=r.snapshot(p);p.strategies.B.runs[0]=1;p.division='men-pro';assert.equal(s.targets.runs[0],360);assert.equal(s.division,'men-open')});
test('unknown actual splits stay null, official time can be known',()=>{const a=result();a.runs[0]=null;a.rox=null;a.penalty=null;const z=r.resultSummary(a);assert.equal(z.running,null);assert.equal(z.calculated,null);assert.equal(z.pace,null);assert.equal(z.total,5400);assert.equal(z.penalty,null)});
test('computed finish requires complete splits and explicit penalty',()=>{const a=result();a.total=null;assert.equal(r.resultSummary(a).total,5400);a.penalty=null;assert.throws(()=>r.resultSummary(a))});
test('official time remains source of truth; discrepancy and penalty separated',()=>{const a=result();a.penalty=30;a.total=5450;const z=r.resultSummary(a);assert.equal(z.calculated,5430);assert.equal(z.unallocated,20);assert.equal(z.delta,50)});
test('race comparison is same division only and missing splits stay unknown',()=>{const a=result(),b=result();b.runs[0]=null;b.stations[1]+=20;b.total+=20;assert.equal(r.compare(a,b).runs[0],null);assert.equal(r.compare(a,b).stations[1],20);assert.equal(r.compare(a,b).total,20);assert.equal(r.compare(a,result('men-pro')),null)});
test('full simulation uses eight rounds and targets but no actuals',()=>{const s=sim(),w=workout(s);assert.equal(w.hyroxRounds.rounds.length,8);assert.equal(w.exercises.length,16);assert.equal(w.programOnly,true);assert.ok(w.exercises.every(e=>!e.sets&&!e.hyroxActual));assert.equal(w.exercises[11].hyrox.plan.loadBasis,'per_hand')});
test('half keeps official loads but scales distance, reps, time',()=>{const s=sim('half');r.validateSimulation(s);assert.equal(s.parts[7].reps,50);assert.equal(s.parts[1].meters,25);assert.equal(s.parts[1].kg,152);assert.equal(s.parts[0].runMeters,500);assert.equal(r.simGoal(s),2700)});
test('custom can change quantities and remove rounds without changing original snapshot',()=>{const s=sim('custom');s.parts=s.parts.slice(2,5);s.parts[0].runMeters=600;s.parts[0].kg=20;r.validateSimulation(s);assert.equal(workout(s).exercises.length,6);assert.equal(s.snapshot.targets.runs.length,8);s.parts.reverse();assert.throws(()=>r.validateSimulation(s))});
test('full/half cannot silently alter official quantities',()=>{const s=sim();s.parts[0].runMeters=900;assert.throws(()=>r.validateSimulation(s))});
test('projection does not double count current phase or elapsed transition',()=>{const s=sim();assert.equal(r.estimate(s,0,60,0,60),5400);assert.equal(r.estimate(s,1,400,40),5400);assert.equal(r.estimate(s,0,400,0,400),5440);assert.equal(r.estimate(s,16,5555,120),5555)});
test('live projection withheld when skipped or out of sequence',()=>{const s=sim(),w=workout(s),list=w.exercises.map(e=>({item:e,entry:{done:false,skipped:false}})),state={mode:'hyrox',transition:false,transitionMs:0,elapsedMs:60000,phaseElapsedMs:60000,status:'paused',entryIndex:0,timings:{}};assert.equal(r.liveInfo(state,list,1,s).projection,5400);list[1].entry.done=true;assert.equal(r.liveInfo(state,list,1,s).projection,null);list[1].entry.done=false;list[0].entry.skipped=true;assert.equal(r.liveInfo(state,list,1,s).projection,null);list[0].entry.skipped=false;state.entryIndex=1;assert.equal(r.liveInfo(state,list,1,s).projection,null)});
test('live projection unavailable when existing workout is changed',()=>{const s=sim(),list=workout(s).exercises.map(e=>({item:e,entry:{done:false,skipped:false}}));list[0].item.hyrox.plan.meters=200;assert.equal(r.liveInfo({mode:'hyrox',transitionMs:0},list,0,s),null)});
test('simulation result requires matching snapshot, never uses planned values as actual',()=>{const s=sim(),l=log(s);l.exercises[0].sets[0].hyroxActual.seconds=null;l.exercises[1].sets[0].done=false;l.exercises[2].sets[0].hyroxActual.meters=null;const z=r.simulationResult(s,l);assert.equal(z.times[0],null);assert.equal(z.times[1],null);assert.equal(z.completed,15);assert.equal(z.targetsMet,false);l.exercises[1].hyrox.plan.kg=5;assert.equal(r.simulationResult(s,l),null)});
test('full simulation vs recent same class race only with confirmed quantity and known times',()=>{const s=sim(),l=log(s),a=result();assert.equal(r.compareSimulation(s,l,a).total,0);a.runs[2]=null;assert.equal(r.compareSimulation(s,l,a).runs[2],null);assert.equal(r.compareSimulation(s,l,result('women-open')),null);assert.equal(r.compareSimulation(sim('half'),log(sim('half')),a),null);l.exercises[0].sets[0].hyroxActual.meters=900;assert.equal(r.compareSimulation(s,l,a),null)});
test('additive backup roundtrip, optional legacy field and duplicate rejection',()=>{assert.doesNotThrow(()=>r.validateBackup({workouts:[]}));const x={version:1,plans:[plan()],results:[result()],simulations:[sim()]};assert.deepEqual(r.validateRace(JSON.parse(JSON.stringify(x))),x);assert.throws(()=>r.validateRace({...x,plans:[]}));assert.throws(()=>r.validateRace({...x,results:[result(),result()]}));assert.throws(()=>r.validateRace({...x,simulations:[sim(),{...sim(),id:'other'}]}));});
test('M16-001: partially timed or manually confirmed simulation never claims a full finish difference',()=>{
 const s=sim(),l=log(s),a=result();l.liveTiming.elapsedMs=60000;l.liveTiming.transitionMs=0;l.liveTiming.phases={0:60000};
 const z=r.simulationResult(s,l);assert.equal(z.total,60);assert.equal(z.comparableTotal,null);assert.equal(z.delta,null);
 assert.equal(r.compareSimulation(s,l,a).total,null);assert.equal(r.compareSimulation(s,l,a).rox,null);
 assert.equal(r.compareSimulation(s,l,a).runs[0],0);
});
test('M16-001: total comparisons require every entry timed with consistent measured and actual seconds',()=>{
 const s=sim(),l=log(s);assert.equal(r.simulationResult(s,l).comparableTotal,5400);l.exercises[0].sets[0].hyroxActual.seconds=365;
 assert.equal(r.simulationResult(s,l).comparableTotal,null);l.exercises[0].sets[0].hyroxActual.seconds=360;l.liveTiming.elapsedMs+=1000;
 assert.equal(r.simulationResult(s,l).comparableTotal,null);
});
test('M16-002: manual completions before Live cannot produce an impossibly optimistic projection',()=>{
 const s=sim(),list=workout(s).exercises.map((e,i)=>({item:e,entry:{done:i===0,skipped:false,hyroxInput:{meters:i===0?'1000':'',seconds:i===0?'6:00':'',reps:'',kg:'',note:''}}})),state={mode:'hyrox',transition:false,transitionMs:0,elapsedMs:0,phaseElapsedMs:0,status:'ready',entryIndex:1,timings:{}};
 assert.equal(r.liveInfo(state,list,1,s).projection,null);assert.equal(r.liveInfo(state,list,1,s).checkpoint,null);
 state.timings[0]=0;assert.equal(r.liveInfo(state,list,1,s).projection,null);
 state.timings[0]=360000;state.elapsedMs=360000;assert.equal(r.liveInfo(state,list,1,s).projection,5400);
});
test('M16-003: invalid backup simulation links rejected, archived and edited program-only template retained',()=>{
 const s=sim(),v={raceMode:{version:1,plans:[plan()],results:[],simulations:[s]},workouts:[]};
 assert.throws(()=>r.validateBackup(v));v.workouts=[{id:s.workoutId}];assert.throws(()=>r.validateBackup(v));
 v.workouts=[{...workout(s),archived:true}];assert.doesNotThrow(()=>r.validateBackup(v));
 assert.doesNotThrow(()=>r.validateBackup({workouts:[]}));
});

function liveFixture(s,count=0){
 const list=workout(s).exercises.map((item,i)=>({item,entry:{done:i<count,skipped:false,hyroxInput:{meters:item.hyrox.plan.meters===null?'':String(item.hyrox.plan.meters),reps:item.hyrox.plan.reps===null?'':String(item.hyrox.plan.reps),kg:item.hyrox.plan.kg===null?'':String(item.hyrox.plan.kg),seconds:r.format(item.hyrox.plan.seconds),note:''}}}));
 const timings=Object.fromEntries(list.slice(0,count).map((p,i)=>[i,p.item.hyrox.plan.seconds*1000]));
 const state={mode:'hyrox',transition:false,transitionMs:0,elapsedMs:Object.values(timings).reduce((a,b)=>a+b,0),phaseElapsedMs:0,status:count===list.length?'review':'paused',entryIndex:count,timings};
 return {list,state};
}
for(const format of ['full','half','custom'])test('M16-005: '+format+' live projection rejects a confirmed run shorter than its target',()=>{
 const s=sim(format),{list,state}=liveFixture(s,1);list[0].entry.hyroxInput.meters='100';const before=JSON.stringify({s,list,state});
 const z=r.liveInfo(state,list,1,s);assert.equal(z.projection,null);assert.equal(z.checkpoint,null);assert.ok(z.remaining>=0);assert.equal(JSON.stringify({s,list,state}),before);
});
for(const raw of ['', '1001','1.'])test('M16-005: missing, excessive or unfinished confirmed distance '+JSON.stringify(raw)+' cannot imply the full planned course',()=>{
 const s=sim(),{list,state}=liveFixture(s,1);list[0].entry.hyroxInput.meters=raw;assert.equal(r.liveInfo(state,list,1,s).projection,null);assert.equal(r.liveInfo(state,list,1,s).checkpoint,null);
});
test('M16-005: confirmed load and repetition differences suppress projection including the final checkpoint',()=>{
 const s=sim(),{list,state}=liveFixture(s,4);list[3].entry.hyroxInput.kg='151';assert.equal(r.liveInfo(state,list,1,s).projection,null);
 const end=liveFixture(s,16);end.list[15].entry.hyroxInput.reps='99';assert.equal(r.liveInfo(end.state,end.list,1,s).projection,null);assert.equal(r.liveInfo(end.state,end.list,1,s).checkpoint,null);
});
test('M16-005: valid confirmed quantities in km and decimal-comma kg remain comparable',()=>{
 const s=sim(),{list,state}=liveFixture(s,4);list[0].item.hyrox.plan.distanceUnit='km';list[0].entry.hyroxInput.meters='1';list[3].entry.hyroxInput.kg='152,0';assert.equal(r.liveInfo(state,list,1,s).projection,5400);assert.equal(r.liveInfo(state,list,1,s).checkpoint,0);
});
for(const format of ['full','half','custom'])test('M16-005: '+format+' saved actual quantity mismatch preserves measured time but has no plan finish difference',()=>{
 const s=sim(format),l=log(s);l.exercises[0].sets[0].hyroxActual.meters=100;const z=r.simulationResult(s,l);
 assert.equal(z.total,r.simGoal(s));assert.equal(z.targetsMet,false);assert.equal(z.comparableTotal,null);assert.equal(z.delta,null);
});
for(const index of [3,11])test('M16-006: changed total/per-hand load basis at part '+index+' invalidates the live course comparison',()=>{
 const s=sim(),{list,state}=liveFixture(s);list[index].item.hyrox.plan.loadBasis=list[index].item.hyrox.plan.loadBasis==='total'?'per_hand':'total';assert.equal(r.liveInfo(state,list,1,s),null);
});
