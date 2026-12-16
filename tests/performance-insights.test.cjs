'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const A=require('../analytics.js'),R=require('../race-mode.js');
const today='2026-12-15',old='2026-10-10',recent='2026-12-14';
const entry=(value,qty,rest={})=>({done:true,skipped:false,value,qty,...rest});
const weight=(kg,reps,unit='kg',extra={})=>({name:'Benkpress',kind:'weight',unit,sets:[entry(kg,reps)],...extra});
const run=(m,t,extra={})=>({name:'Løping',kind:'interval',unit:'km',sets:[entry(m/1000,t/60,{actual:{meters:m,seconds:t}})],...extra});
const station=(station,m,reps,kg,seconds,basis='total')=>({name:station,kind:'hyrox',hyrox:{station,plan:{loadBasis:basis}},sets:[entry(null,null,{hyroxActual:{meters:m,reps,kg,seconds}})]});
const log=(id,date,exercises,extra={})=>({id,date,status:'complete',duration:null,rpe:null,exercises,...extra});
const perf=(source,days=30)=>A.performance(source,days,today,R);
const goal=(kind,key,target,extra={})=>({id:'goal-1',title:'Mål',kind,key,target,created:old,deadline:null,...extra});
const model=(...items)=>({version:1,items});
const plan=(division='men-open')=>R.makePlan('p-'+division,'Oslo','2026-12-15',division);
function race(id,date,division='men-open',extra={}){return {id,date,planId:'p-'+division,snapshot:R.snapshot(plan(division)),runs:Array(8).fill(360),stations:[270,270,300,330,270,150,270,360],rox:300,penalty:0,total:5400,note:'',...extra}}
function sim(id,format='full'){const snapshot=R.snapshot(plan());return {id,planId:'p-men-open',workoutId:'w-'+id,date:recent,format,snapshot,parts:R.makeParts(snapshot,format),roxGoal:format==='half'?150:300}}
function simulationLog(s,id='sim-log'){let n=0;const w=R.makeWorkout(s,p=>p+'-'+(++n),5);return log(id,recent,w.exercises.map(e=>({...e,sets:[entry(null,null,{hyroxActual:{...e.hyrox.plan}})]})),{type:s.workoutId,liveTiming:{elapsedMs:R.simGoal(s)*1000,transitionMs:s.roxGoal*1000,phases:Object.fromEntries(s.parts.flatMap(p=>[p.runSeconds,p.stationSeconds]).map((t,i)=>[i,t*1000]))}})}
test('M17 all-history PR uses latest completed log, excludes future partial and plans',()=>{const source={logs:[log('a',old,[run(5000,1800)]),log('b',recent,[run(5000,1550)]),log('b',recent,[run(5000,1400)],{updated:2,status:'partial'}),log('f','2026-12-16',[run(5000,1000)]),log('c',today,[run(5000,1600)])],workouts:[{title:'plan',exercises:[run(5000,1000)]}]};const before=JSON.stringify(source);const a=perf(source,7),r=a.book.find(x=>x.kind==='run');assert.equal(r.value,1600);assert.equal(r.previous.value,1800);assert.equal(r.improvement,200);assert.equal(a.newRecords.length,1);assert.equal(JSON.stringify(source),before)});
test('M17 ties do not create new PR; per-day best only',()=>{const a=perf({logs:[log('a',old,[run(1000,300),run(1000,290)]),log('b',recent,[run(1000,290)]),log('c',today,[run(1000,295)])]});const b=a.book.find(x=>x.kind==='run');assert.equal(b.date,old);assert.equal(b.previous,null);assert.equal(b.history.length,1);assert.equal(a.newRecords.length,0)});
test('M17 timed or skipped distance cannot create a PR',()=>{const t=run(5000,1500,{intervalPlan:{basis:'time'}}),s=run(5000,1400);s.sets[0].skipped=true;assert.equal(perf({logs:[log('t',recent,[t,s,run(4999,1200)])]}).book.filter(x=>x.kind==='run').length,0)});
test('M17 strength load conventions and rep counts are distinct',()=>{const a=perf({logs:[log('a',old,[weight(75,5),weight(20,8,'kg/hånd')]),log('b',recent,[weight(80,4),weight(75,6),weight(22,5,'kg/hånd')])]});assert.equal(a.book.filter(x=>x.kind==='load').length,2);const r=a.book.find(x=>x.kind==='load'&&x.point.unit==='kg');assert.equal(r.value,80);assert.equal(r.previous.value,75);assert.equal(a.book.filter(x=>x.kind==='reps'&&x.point.unit==='kg').length,2);assert.equal(a.book.find(x=>x.kind==='reps'&&x.point.kg===75).value,6)});
test('M17 estimated records require valid positive reps and <=10',()=>{const a=perf({logs:[log('a',recent,[weight(100,12),weight(80,5),weight(110,null)])]});assert.equal(a.book.find(x=>x.kind==='estimated').value,80*(1+5/30));assert.equal(a.book.find(x=>x.kind==='load').value,110)});
test('M17 station records preserve load basis, distances and unknown actuals',()=>{const a=perf({logs:[log('a',recent,[station('farmers',200,null,24,90,'per_hand'),station('farmers',200,null,24,80,'total'),station('farmers',100,null,24,40,'per_hand'),station('farmers',200,null,null,30,'per_hand')])]});assert.equal(a.book.filter(x=>x.kind==='station').length,3)});
test('M17 distribution counts each saved session once, hybrid not double counted',()=>{const a=perf({logs:[log('a',recent,[weight(80,5),run(1000,300)]),log('b',recent,[station('run',1000,null,null,350),station('row',1000,null,null,240)]),log('c',recent,[weight(80,5)]),log('d',recent,[run(1000,300)]),log('e',recent,[])]});assert.deepEqual(a.distribution,{strength:1,running:1,hyrox:1,mixed:1,other:1});assert.equal(Object.values(a.distribution).reduce((a,b)=>a+b),a.current.summary.sessions)});
test('M17 unconfirmed stations and exercise names do not override saved metadata',()=>{const x=station('row',1000,null,null,240);x.sets[0].done=false;assert.equal(A.sessionCategory(log('a',recent,[x,weight(80,5)])),'strength');assert.equal(A.sessionCategory(log('b',recent,[run(1000,300,{libraryId:'conditioning.row_erg',name:'Running'})])),'other')});
test('M17 sRPE uses paired data only and shows coverage',()=>{const a=perf({logs:[log('a',recent,[],{duration:40,rpe:6}),log('b',recent,[],{duration:25,rpe:8}),log('c',recent,[],{duration:30}),log('d',recent,[],{rpe:7}),log('e',recent,[],{duration:0,rpe:6})]});assert.deepEqual(a.load,{total:440,count:2,sessions:5});assert.equal(a.previousLoad.total,null)});
test('M17 week buckets include empty and partial weeks, local calendar Monday',()=>{const a=perf({logs:[log('a','2026-12-13',[run(5000,1600)]),log('b','2026-12-14',[run(1000,300)])]},7);assert.equal(a.weekly.length,2);assert.equal(a.weekly[0].start,'2026-12-09');assert.equal(a.weekly[0].end,'2026-12-13');assert.equal(a.weekly[1].start,'2026-12-14');assert.equal(a.weekly[1].end,today);assert.ok(a.weekly.every(w=>w.partial));assert.equal(a.weekly[0].meters,5000);assert.equal(a.weekly[1].meters,1000)});
test('M17 365-day trend contains all sessions, missing load remains null',()=>{const a=perf({logs:[log('a',old,[],{duration:30,rpe:7})]},365);assert.equal(a.weekly.reduce((n,w)=>n+w.sessions,0),1);assert.equal(a.weekly.filter(w=>w.load.total===null).length,a.weekly.length-1)});
test('M17 paired pace is weighted rather than average of segment pace',()=>{const a=perf({logs:[log('a',recent,[run(1000,300),run(5000,1500),run(1000,600)])]});assert.equal(a.weekly.at(-1).pace,2400/7)});
test('M17 goal model backward compatible, invalid values and duplicates rejected',()=>{assert.deepEqual(A.goalsModel({}),model());const g=goal('run',5000,1500);assert.deepEqual(A.validateGoals(model(g)),model(g));for(const bad of [{target:0},{key:123},{title:''},{kind:'other'},{deadline:'2026-01-01'},{id:'invalid /'}])assert.throws(()=>A.validateGoals(model({...g,...bad})));assert.throws(()=>A.validateGoals(model(g,g)))});
test('M17 goal time parsing requires valid hh:mm:ss or mm:ss',()=>{assert.equal(A.parseGoalTime('25:00'),1500);assert.equal(A.parseGoalTime('1:30:00'),5400);for(const x of ['25:60','1:60:00','1:3','-1:00','3.5',''])assert.equal(A.parseGoalTime(x),null)});
test('M17 running goals use historical measured result and distinguish missing from not achieved',()=>{const a=perf({logs:[log('a',old,[run(5000,1600)])],performanceGoals:model(goal('run',5000,1500),goal('run',1000,300,{id:'goal-2'}))},7);assert.equal(a.goals[0].actual,1600);assert.equal(a.goals[0].remaining,100);assert.equal(a.goals[0].achieved,false);assert.equal(a.goals[1].actual,null);assert.equal(a.goals[1].ratio,null)});
test('M17 strength goal unit identity and weekly goal current week only',()=>{const modelGoals=model(goal('load','name:benkpress|kg',100),goal('weekly',null,2,{id:'goal-2'}));const s={logs:[log('a',old,[weight(100,1)]),log('b',recent,[weight(120,1,'kg/hånd')]),log('c','2026-12-13',[]),log('d',today,[])],performanceGoals:modelGoals};const a=perf(s);assert.equal(a.goals[0].actual,100);assert.equal(a.goals[0].achieved,true);assert.equal(a.goals[1].actual,2);assert.equal(a.goals[1].achieved,true)});
test('M17 historical official race records separated by class and future results excluded',()=>{const s={logs:[],raceMode:{results:[race('a',old),race('b',recent,'men-open',{total:5200}),race('c',recent,'women-open',{total:5000}),race('f','2026-12-16','men-open',{total:4800})]},performanceGoals:model(goal('race',JSON.stringify(['men-open',R.RULEBOOK]),5300))};const a=perf(s);assert.equal(a.book.filter(x=>x.kind==='race').length,2);assert.equal(a.goals[0].actual,5200);assert.equal(a.goals[0].achieved,true);assert.equal(a.current.sessions.length,0)});
test('M17 race comparison retains unknown splits and uses actual plan snapshot',()=>{const r=race('b',recent,'men-open',{runs:[null,...Array(7).fill(390)],stations:[null,...Array(7).fill(300)],total:5800});const a=A.raceInsights({raceMode:{results:[race('a',old),r]}},today,R,'men-open');assert.equal(a.entry.r.id,'b');assert.equal(a.compare.total,400);assert.equal(a.runDeltas[0].delta,null);assert.equal(a.stationDeltas[0].delta,null);assert.equal(a.runFade,null)});
test('M17 latest race division uses chronological record rather than first appearance',()=>{const s={raceMode:{results:[race('a',old),race('b','2026-12-01','women-open'),race('c',recent)]}};assert.equal(A.raceInsights(s,today,R).selected,'men-open')});
test('M17 full simulation compare accepts matching measured quantities only and excludes partial and half',()=>{const full=sim('s'),half=sim('h','half'),l=simulationLog(full),h=simulationLog(half,'half'),bad=simulationLog(full,'bad'),partial=simulationLog(full,'partial');bad.exercises[0].sets[0].hyroxActual.meters=900;partial.status='partial';const s={logs:[l,h,bad,partial],raceMode:{results:[race('r',recent)],simulations:[full,half]}};const a=A.raceInsights(s,today,R,'men-open');assert.deepEqual(a.simulations.map(v=>v.id),['sim-log']);assert.equal(a.simulations[0].delta,0)});
test('M17 focus no invented decline when data is missing',()=>{const a=perf({logs:[]});assert.equal(A.focusInsight(a,null).kind,'neutral');const b=perf({logs:[log('a',recent,[])]});assert.equal(A.focusInsight(b,null).kind,'coverage')});
test('M17 goal malformed backup produces safe read-only state',()=>{const source={logs:[],performanceGoals:{version:2,items:[]}};assert.equal(perf(source).goalsError,true);assert.deepEqual(source.performanceGoals,{version:2,items:[]})});
test('M17 read-only goal projection preserves version 1 and unrelated data byte for byte',()=>{const source={version:1,logs:[log('a',recent,[weight(75,5)])],workouts:[{id:'w'}],draftsV4:{a:{text:'pending'}},nutrition:[{foo:2}],personal:{goal:'a'},performanceGoals:model(goal('load','name:benkpress|kg',80))};const before=JSON.stringify(source);perf(source);assert.equal(JSON.stringify(source),before)});

test('M17 UI goal editor saves, preserves on failure, updates and removes without training mutation',()=>{
 let source={logs:[log('a',recent,[weight(80,5)])],workouts:[],version:1};const originalLogs=JSON.stringify(source.logs),nodes=new Map();
 const make=(selector,key)=>{if(!nodes.has(selector))nodes.set(selector,{dataset:{analyticsTab:key},value:'',focus(){},textContent:''});return nodes.get(selector)};
 const tabs=['overview','run','strength','hyrox','records','goals'];const host={innerHTML:'',querySelectorAll:s=>s==='[data-analytics-tab]'?tabs.map(k=>make('tab-'+k,k)):[],querySelector:s=>make(s)};
 global.document={getElementById:()=>host};global.HybridRace=R;global.confirm=()=>true;let fail=true;
 global.savePerformanceGoals=m=>{if(fail)return null;source={...source,performanceGoals:m};return source};
 const click=(attrs={},dataset={})=>host.onclick({target:{closest:()=>({dataset,hasAttribute:k=>!!attrs[k]})}});
 try{
  A.render(source,'nb');make('tab-goals').onclick();assert.match(host.innerHTML,/Ingen mål opprettet/);
  click({'data-insights-goal-new':true});assert.equal(A.goalDirty(),true);assert.match(host.innerHTML,/insightsGoalForm/);
  make('#insightsGoalTitle').value='5 km <script>';make('#insightsGoalKey').value='5000';make('#insightsGoalTarget').value='25:00';make('#insightsGoalDeadline').value='';
  const submit=()=>make('#insightsGoalForm').onsubmit({preventDefault(){}});
  submit();assert.match(make('#insightsGoalMessage').textContent,/kunne ikke lagres/);assert.equal(A.goalDirty(),true);assert.equal(source.performanceGoals,undefined);
  fail=false;submit();assert.equal(A.goalDirty(),false);assert.equal(source.performanceGoals.items[0].target,1500);assert.equal(source.performanceGoals.items[0].key,5000);assert.match(host.innerHTML,/5 km &lt;script&gt;/);assert.doesNotMatch(host.innerHTML,/<script>/);
  const id=source.performanceGoals.items[0].id;click({}, {insightsGoalEdit:id});make('#insightsGoalTitle').value='Ny 5 km';make('#insightsGoalTarget').value='24:30';submit();assert.equal(source.performanceGoals.items[0].target,1470);assert.equal(source.performanceGoals.items[0].id,id);
  click({}, {insightsGoalDelete:id});assert.equal(source.performanceGoals.items.length,0);assert.equal(JSON.stringify(source.logs),originalLogs);assert.equal(source.version,1);
  make('tab-overview').onclick();assert.match(host.innerHTML,/Ukentlig treningsbelastning/);make('tab-records').onclick();assert.match(host.innerHTML,/Personlige rekorder/);A.render(source,'en');assert.match(host.innerHTML,/Personal records/);make('tab-overview').onclick();
 }finally{A.closeGoalEditor();delete global.document;delete global.HybridRace;delete global.confirm;delete global.savePerformanceGoals;}
});

test('M17 comparable time review requires three distinct days in both periods and no claimed cause',()=>{
 const days=['2026-11-10','2026-11-11','2026-11-12','2026-12-10','2026-12-11','2026-12-12'];
 const logs=days.map((d,i)=>log('run'+i,d,[run(1000,i<3?300:310)],{duration:20,rpe:5}));
 const a=perf({logs},30),b=perf({logs:logs.slice(1)},30);
 assert.equal(A.focusInsight(a,null).kind,'reviewTime');assert.equal(A.focusInsight(a,null).current,310);assert.equal(A.focusInsight(b,null).kind,'neutral');
});
for(const unit of ['kg','kg/hånd','kg inkl. slede'])test('M17-001: zero-rep attempts cannot become load records or achieve goals in '+unit,()=>{
 const source={logs:[log('a',old,[weight(80,5,unit)]),log('failed',recent,[weight(200,0,unit)])],performanceGoals:model(goal('load','name:benkpress|'+unit,100))},before=JSON.stringify(source);
 const a=perf(source),record=a.book.find(p=>p.kind==='load');
 assert.equal(record.value,80);assert.equal(record.date,old);assert.equal(a.goals[0].actual,80);assert.equal(a.goals[0].achieved,false);assert.equal(a.newRecords.filter(p=>p.kind==='load').length,0);
 assert.equal(a.current.strength.find(p=>p.logId==='failed').kg,200);assert.equal(a.current.strength.find(p=>p.logId==='failed').reps,0);assert.equal(JSON.stringify(source),before);
});
test('M17-001: only zero-rep attempts leave load progress unknown rather than inventing a best lift',()=>{
 const a=perf({logs:[log('failed',recent,[weight(200,0)])],performanceGoals:model(goal('load','name:benkpress|kg',100))});
 assert.equal(a.book.filter(p=>p.kind==='load').length,0);assert.equal(a.goals[0].actual,null);assert.equal(a.goals[0].ratio,null);assert.equal(a.goals[0].achieved,false);
});
test('M17-001: successful single reps and legacy unknown reps still provide recorded-load records',()=>{
 const a=perf({logs:[log('legacy',old,[weight(90,null)]),log('success',recent,[weight(100,1)])],performanceGoals:model(goal('load','name:benkpress|kg',100))});
 const record=a.book.find(p=>p.kind==='load');assert.equal(record.value,100);assert.equal(record.previous.value,90);assert.equal(a.goals[0].achieved,true);
});
test('M17-001: deleting, correcting and reopening a result recalculates records and goals without cached success',()=>{
 const source={logs:[log('a',old,[weight(80,5)]),log('attempt',recent,[weight(200,0)])],performanceGoals:model(goal('load','name:benkpress|kg',100))};
 assert.equal(perf(source).goals[0].actual,80);source.logs.shift();assert.equal(perf(source).goals[0].actual,null);
 source.logs[0].exercises[0].sets[0].qty=1;assert.equal(perf(source).goals[0].actual,200);assert.equal(perf(source).goals[0].achieved,true);
 source.logs[0].status='partial';assert.equal(perf(source).goals[0].actual,null);assert.equal(source.performanceGoals.items[0].target,100);
});
