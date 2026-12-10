const {test}=require('node:test');
const assert=require('node:assert/strict');
const A=require('../analytics.js');
const today='2026-12-10', date='2026-12-07';
const entry=(value,qty,extra={})=>({done:true,skipped:false,value,qty,...extra});
const weight=(sets,extra={})=>({name:'Benkpress',kind:'weight',unit:'kg',sets,...extra});
const run=(meters,seconds,extra={})=>({name:'Intervall',kind:'interval',unit:'km',sets:[entry(999,999,{actual:{meters,seconds},...extra})]});
const hyrox=(station,actual,basis='total',extra={})=>({name:station,kind:'hyrox',hyrox:{station,plan:{loadBasis:basis,meters:999,kg:999}},sets:[entry(null,null,{hyroxActual:actual,...extra})]});
const log=(id,exercises=[],extra={})=>({id,date,status:'complete',duration:null,rpe:null,exercises,...extra});
const analyze=logs=>A.analyze({logs},7,today);
const cur=logs=>analyze(logs).current;
test('inclusive period and equal prior period, no overlap',()=>assert.deepEqual(A.ranges(7,today),{current:{start:'2026-12-04',end:today},previous:{start:'2026-11-27',end:'2026-12-03'}}));
test('calendar shifts work across leap day and year',()=>{assert.equal(A.ranges(7,'2024-03-02').current.start,'2024-02-25');assert.equal(A.ranges(7,'2026-01-02').current.start,'2025-12-27')});
test('all four periods',()=>{for(const n of [7,30,90,365]){const r=A.ranges(n,today);assert.equal((Date.parse(r.current.end)-Date.parse(r.current.start))/86400000,n-1)}assert.throws(()=>A.ranges(0,today))});
test('future, partial, invalid dates and outside periods excluded',()=>{const a=analyze([log('a'),log('b',[],{date:'2026-12-03'}),log('c',[],{date:'2026-12-11'}),log('d',[],{status:'partial'}),log('e',[],{date:'2026-11-26'}),log('f',[],{date:'2026-11-31'})]);assert.equal(a.current.summary.sessions,1);assert.equal(a.previous.summary.sessions,1)});
test('latest save for same id only',()=>assert.equal(cur([log('a',[],{updated:1}),log('a',[],{updated:2,status:'partial'})]).summary.sessions,0));
test('legacy saved and missing duration and RPE not zero',()=>{const a=cur([log('a',[],{status:undefined}),log('b',[],{duration:40,rpe:8}),log('c',[],{duration:null,rpe:0}),log('d',[],{duration:20,rpe:6})]).summary;assert.equal(a.sessions,4);assert.equal(a.duration,60);assert.equal(a.rpe,7);assert.equal(a.rpeCount,2);assert.equal(a.durationCount,2)});
test('empty dashboard has null metrics, zero sessions',()=>{const s=cur([]).summary;assert.equal(s.sessions,0);for(const k of ['duration','rpe','meters','pace','speed','volume','reps'])assert.equal(s[k],null)});
test('plans and drafts not used; source unchanged',()=>{const source={logs:[log('a',[weight([entry(75,5)])])],workouts:[{duration:200}],draftsV4:{a:{}}};const before=JSON.stringify(source);A.analyze(source,7,today);assert.equal(JSON.stringify(source),before)});
test('exact confirmed strength load, reps, volume, Epley',()=>{const a=cur([log('a',[weight([entry(75,5),entry(200,5,{done:false}),entry(250,5,{skipped:true})])])]);assert.equal(a.summary.volume,375);assert.equal(a.summary.reps,5);assert.equal(a.strength[0].kg,75);assert.equal(a.strength[0].estimated,87.5)});
test('missing reps, zero load, >10 reps and 1 rep',()=>{const a=cur([log('a',[weight([entry(80,null),entry(0,10),entry(90,12),entry(100,1)])])]);assert.deepEqual(a.strength.map(x=>x.estimated),[null,null,null,100]);assert.deepEqual(a.strength.map(x=>x.volume),[null,0,1080,100])});
test('per-hand and sled loads cannot contaminate total kg volumes or exercise identity',()=>{const a=cur([log('a',[weight([entry(20,5)],{unit:'kg/hånd'}),weight([entry(75,5)]),weight([entry(100,5)],{unit:'kg inkl. slede'})])]);assert.equal(a.summary.volume,375);assert.equal(A.groups(a.strength).size,3)});
test('reps-only bodyweight sets remain scoreable',()=>{const a=cur([log('a',[{name:'Push-ups',kind:'reps',unit:'reps',sets:[entry(12,null)]}])]);assert.equal(a.summary.reps,12);assert.equal(a.summary.volume,null)});
test('library identities keep matching name variants and separate unrelated names',()=>{const a=cur([log('a',[weight([entry(50,5)],{libraryId:'a'}),weight([entry(60,5)],{libraryId:'a',name:'Bench press'}),weight([entry(70,5)],{libraryId:'b'})])]);assert.equal(A.groups(a.strength).size,2)});
test('legacy max weight does not synthesize reps, 1RM, or volume',()=>{const a=cur([log('a',[{name:'Benkpress',value:80,unit:'kg',dose:'5 × 5',target:'99'}])]);assert.equal(a.strength[0].kg,80);assert.equal(a.summary.volume,null);assert.equal(a.strength[0].estimated,null)});
test('weighted running pace uses only matched actual distance and time',()=>{const a=cur([log('a',[run(1000,300),run(5000,1800),run(2000,null),run(null,30)])]);assert.equal(a.summary.meters,8000);assert.equal(a.summary.pace,350);assert.equal(a.summary.speed,3600/350);assert.equal(a.summary.matchedCount,2)});
test('skipped and unconfirmed running excluded, no plan fallback',()=>assert.equal(cur([log('a',[run(1000,200,{done:false}),run(2000,500,{skipped:true}),run(null,null)])]).summary.meters,null));
test('explicit run library ID recognizes long run',()=>{const e={name:'Langtur',libraryId:'running.long_run',kind:'amount',unit:'km',sets:[entry(8,null)]};assert.equal(cur([log('a',[e])]).summary.meters,8000)});
test('rest and non-running library interval excluded',()=>{const a=run(1000,300);a.name='Pause';const b=run(1000,300);b.libraryId='cardio.row';assert.equal(cur([log('a',[a,b])]).summary.meters,null)});
test('legacy interval with actual minutes and pace converted',()=>{const e={name:'Intervall',kind:'interval',unit:'min/km',sets:[entry(5,10)]};const a=cur([log('a',[e])]);assert.equal(a.summary.meters,2000);assert.equal(a.summary.pace,300)});
test('PR exact segment only: no extrapolated or combined distance',()=>{const a=cur([log('a',[run(2500,600),run(2500,600),run(10000,2400),run(5500,1200),run(5000,1400),run(5000,1300)])]);const r=A.records(a.runs);assert.equal(r.get(5000).seconds,1300);assert.equal(r.size,2);assert.equal(r.get(10000).seconds,2400)});
test('HYROX run included once in running distance',()=>{const a=cur([log('a',[hyrox('run',{meters:1000,seconds:320})])]);assert.equal(a.summary.meters,1000);assert.equal(a.hyrox.length,1)});
test('HYROX comparisons group actual distance and load not plan',()=>{const a=cur([log('a',[hyrox('push',{meters:50,seconds:80,kg:100}),hyrox('push',{meters:50,seconds:75,kg:100}),hyrox('push',{meters:25,seconds:45,kg:100}),hyrox('push',{meters:50,seconds:60,kg:120})])]);assert.equal(A.groups(a.hyrox).size,3);assert.ok(a.hyrox.every(x=>x.comparable))});
test('HYROX missing load or basis, wrong distance, missing time not comparable',()=>{const a=cur([log('a',[hyrox('push',{meters:50,seconds:80}),hyrox('push',{meters:50,seconds:80,kg:100},'unknown'),hyrox('push',{seconds:80,kg:100}),hyrox('wall',{reps:100,kg:6})])]);assert.ok(a.hyrox.every(x=>!x.comparable))});
test('HYROX wall reps and farmers per hand preserved',()=>{const a=cur([log('a',[hyrox('wall',{reps:100,seconds:220,kg:6}),hyrox('farmers',{meters:200,seconds:100,kg:24},'per_hand'),hyrox('farmers',{meters:200,seconds:100,kg:24},'total')])]);assert.ok(a.hyrox.every(x=>x.comparable));assert.equal(A.groups(a.hyrox).size,3);assert.equal(a.hyrox[1].basis,'per_hand')});
test('HYROX rest, custom, skipped excluded from station comparisons',()=>{const a=cur([log('a',[hyrox('rest',{seconds:30}),hyrox('custom',{seconds:30}),hyrox('row',{meters:500,seconds:120},'total',{skipped:true})])]);assert.equal(a.hyrox.length,0)});
test('saved duration 0 explicitly recorded is distinct from missing',()=>{const a=cur([log('a',[],{duration:0})]);assert.equal(a.summary.duration,0);assert.equal(a.summary.durationCount,1)});
test('derived time-based interval distance is not a distance PR',()=>{const e=run(5000,1500);e.intervalPlan={basis:'time'};assert.equal(A.records(cur([log('a',[e])]).runs).size,0)});
test('recovery run is not a rest role',()=>{const e=run(1000,400);e.name='Recovery run';e.libraryId='running.recovery_run';assert.equal(cur([log('a',[e])]).summary.meters,1000)});
test('render all categories, period controls, language, escaping and data edits',()=>{
 const elements=new Map(),host={html:'',querySelectorAll:()=>['overview','run','strength','hyrox'].map(k=>element('[data-analytics-tab="'+k+'"]',k)),querySelector:s=>element(s),set innerHTML(s){this.html=s},get innerHTML(){return this.html}};
 function element(selector,key){if(!elements.has(selector))elements.set(selector,{dataset:{analyticsTab:key},focus(){}});return elements.get(selector)}
 global.document={getElementById:()=>host};
 const d=new Date(),date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const data={logs:[log('a',[weight([entry(75,5)],{name:'<img src=x onerror=alert(1)>'}),run(5000,1500),hyrox('wall',{reps:100,kg:6,seconds:240})],{date,duration:30,rpe:7})]};
 try{
  A.render(data);assert.match(host.html,/Fullførte økter/);assert.match(host.html,/30 min/);
  element('[data-analytics-tab="run"]').onclick();assert.match(host.html,/5:00 \/km/);assert.match(host.html,/25:00/);
  element('[data-analytics-tab="strength"]').onclick();assert.match(host.html,/375 kg/);assert.match(host.html,/&lt;img/);assert.doesNotMatch(host.html,/<img/);
  element('[data-analytics-tab="hyrox"]').onclick();assert.match(host.html,/Wall Balls/);assert.match(host.html,/4:00/);assert.match(host.html,/analyticsStationGroup/);
  A.render(data,'en');assert.match(host.html,/Station results/);assert.match(host.html,/Comparable best times/);assert.doesNotMatch(host.html,/Sammenlignbare/);
  element('#analyticsPeriod').onchange({target:{value:'7'}});assert.match(host.html,/value="7" selected/);
  data.logs=[];A.render(data,'en');assert.match(host.html,/No recorded values/);assert.doesNotMatch(host.html,/Wall Balls/);
 }finally{delete global.document}
});

test('M14-001: confirmed repetitions survive an unknown load without inventing volume or 1RM',()=>{
 const a=cur([log('a',[weight([entry(null,5),entry(75,null),entry(null,null)])])]);
 assert.equal(a.summary.reps,5);assert.equal(a.summary.volume,null);
 assert.equal(a.strength.length,2);assert.equal(a.strength[0].kg,null);
 assert.equal(a.strength[0].estimated,null);assert.equal(a.strength[1].kg,75);
});
for(const unit of ['kg','kg/hånd','kg inkl. slede'])test('M14-001: explicit zero repetitions remain zero for '+unit,()=>{
 const a=cur([log('a',[weight([entry(75,0)],{unit})])]);
 assert.equal(a.summary.reps,0);assert.equal(a.strength[0].volume,0);
 assert.equal(a.strength[0].estimated,null);assert.equal(a.summary.volume,unit==='kg'?0:null);
});
test('M14-001: zero bodyweight repetitions differ from missing and fractional repetitions',()=>{
 const a=cur([log('a',[{name:'Push-ups',kind:'reps',unit:'reps',sets:[entry(0,null),entry(null,null),entry(1.5,null)]}])]);
 assert.equal(a.summary.reps,0);assert.equal(a.strength.length,1);
});
for(const station of ['burpees','lunges'])test('M14-002: '+station+' compares recorded reps or meters without mixing groups',()=>{
 const kg=station==='lunges'?20:null;
 const a=cur([log('a',[
  hyrox(station,{reps:20,seconds:60,kg}),hyrox(station,{reps:20,seconds:50,kg}),
  hyrox(station,{reps:30,seconds:80,kg}),hyrox(station,{meters:20,seconds:50,kg}),
  hyrox(station,{seconds:30,kg}),hyrox(station,{reps:0,seconds:30,kg})
 ])]);
 assert.deepEqual(a.hyrox.map(p=>p.comparable),[true,true,true,true,false,false]);
 assert.equal(A.groups(a.hyrox.filter(p=>p.comparable)).size,3);
 if(station==='lunges')assert.equal(cur([log('b',[hyrox(station,{reps:20,seconds:60})])]).hyrox[0].comparable,false);
});
for(const station of ['row','ski','push','strength','custom','rest'])test('M14-003: a '+station+' station renamed Running never counts as running',()=>{
 const actual={meters:['strength','rest'].includes(station)?null:1000,seconds:300,kg:['push','strength','custom'].includes(station)?20:null,reps:['strength','custom'].includes(station)?10:null,note:''};
 const e=hyrox(station,actual);e.name='Running';
 const a=cur([log('a',[e])]);assert.equal(a.runs.length,0);assert.equal(a.summary.meters,null);assert.equal(a.summary.pace,null);assert.equal(A.records(a.runs).size,0);
});
test('M14-003: explicit non-running library metadata overrides a misleading running name',()=>{
 const e=run(5000,1500);e.name='Løping';e.libraryId='hyrox.row';e.librarySnapshot={hyroxStation:'row'};
 assert.equal(cur([log('a',[e])]).summary.meters,null);
});
test('M14-003: running IDs and saved station metadata still identify renamed real runs',()=>{
 const renamed=run(1000,300);renamed.name='Min egen øvelse';renamed.libraryId='running.easy_run';
 const station=hyrox('run',{meters:1000,seconds:300});station.name='SkiErg';
 const a=cur([log('a',[renamed,station])]);assert.equal(a.summary.meters,2000);assert.equal(a.summary.pace,300);
});
test('M14-004: old structured strength logs without kind keep recorded weight, reps and volume',()=>{
 const e=weight([entry(75,5)],{kind:undefined});const source={logs:[log('a',[e],{status:undefined})]};
 const before=JSON.stringify(source),a=A.analyze(source,7,today).current;
 assert.equal(a.summary.volume,375);assert.equal(a.summary.reps,5);assert.equal(a.strength[0].estimated,87.5);assert.equal(JSON.stringify(source),before);
});
test('M14-004: old bodyweight sets without kind retain explicit zero repetitions',()=>{
 const a=cur([log('a',[{name:'Push-ups',unit:'reps',sets:[entry(0,null),entry(5,null)]}])]);assert.equal(a.summary.reps,5);assert.equal(a.strength.length,2);
});
test('M14-004: old interval logs without kind use saved speed and minutes without plan fallback',()=>{
 const a=cur([log('a',[{name:'Intervall',unit:'km/t',dose:'99',target:'99',sets:[entry(12,5)]}],{type:'interval',status:undefined})]);
 assert.equal(a.summary.meters,1000);assert.equal(a.summary.pace,300);assert.equal(A.records(a.runs).size,0);
});
