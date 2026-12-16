/* Performance Analytics: read-only calculations from saved records. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else {root.HybridAnalytics=api;if(typeof data!=='undefined')api.render(data,typeof uiLanguage==='undefined'?'nb':uiLanguage);}
})(typeof window==='undefined'?globalThis:window,function(){
 'use strict';
 const periods=[7,30,90,365];
 const positive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
 const nonnegative=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
 const integer=n=>positive(n)&&Number.isInteger(n);
 const repetitions=n=>nonnegative(n)&&Number.isInteger(n);
 const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
 const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const shift=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
 function ranges(days,today=dateKey(new Date())){
  if(!periods.includes(days)||!validDate(today))throw Error('Invalid analytics period');
  return {current:{start:shift(today,1-days),end:today},previous:{start:shift(today,1-2*days),end:shift(today,-days)}};
 }
 const sum=xs=>xs.length?xs.reduce((a,b)=>a+b,0):null;
 const mean=xs=>xs.length?sum(xs)/xs.length:null;
 const max=xs=>xs.length?Math.max(...xs):null;
 const min=xs=>xs.length?Math.min(...xs):null;
 const norm=s=>String(s??'').trim().toLowerCase().replace(/\s+/g,' ');
 const identity=e=>e.libraryId?'id:'+e.libraryId:'name:'+norm(e.name);
 const confirmed=e=>Array.isArray(e.sets)?e.sets.filter(s=>s?.done===true&&s.skipped!==true):[];
 const running=e=>{
  // Saved station/library identities take precedence over editable display names.
  if(e.hyrox)return e.hyrox.station==='run';
  if(e.librarySnapshot?.hyroxStation!=null)return e.librarySnapshot.hyroxStation==='run';
  if(e.libraryId)return e.libraryId.startsWith('running.')||e.libraryId==='hyrox.run';
  return /^(løp(?:ing)?|rolig løp|jogg(?:ing)?|nedjogging|tredemølle(?:løp)?|run(?:ning)?|easy run|treadmill(?: run)?)(?:\b|$)/i.test(e.name||'');
 };
 const runRole=e=>/^(oppvarming|warm[ -]?up|intervall|interval|nedjogging|cool[ -]?down|drag|work)(?:\b|$)/i.test(e.name||'');
 const restRole=e=>/^(pause|rest|recovery|hvile)(?:\s+\d+)?$/i.test((e.name||'').trim());
 const stations={ski:['SkiErg','SkiErg'],push:['Sled Push','Sled Push'],pull:['Sled Pull','Sled Pull'],burpees:['Burpee Broad Jumps','Burpee Broad Jumps'],row:['Row','Row'],farmers:['Farmers Carry','Farmers Carry'],lunges:['Sandbag Lunges','Sandbag Lunges'],wall:['Wall Balls','Wall Balls'],run:['Løping','Running']};
 const loaded=new Set(['push','pull','farmers','lunges','wall']);
 function runPoint(e,s,kind){
  const a=s.hyroxActual||s.actual;
  if(a)return {meters:positive(a.meters)?a.meters:null,seconds:positive(a.seconds)?a.seconds:null,speed:positive(a.speedKmh)?a.speedKmh:null};
  if(kind==='interval'&&positive(s.value)&&positive(s.qty)){
   if(e.unit==='km')return {meters:s.value*1000,seconds:s.qty*60,speed:null};
   const speed=e.unit==='min/km'?60/s.value:e.unit==='km/t'||e.unit==='km/h'?s.value:null;
   if(positive(speed))return {meters:speed*s.qty/60*1000,seconds:s.qty*60,speed};
  }
  return {meters:e.unit==='km'&&positive(s.value)?s.value*1000:e.unit==='m'&&positive(s.value)?s.value:null,seconds:null,speed:null};
 }
 function stationPoint(e,s){
  const station=e.hyrox?.station,a=s.hyroxActual;
  if(!stations[station]||!a)return null;
  const meters=positive(a.meters)?a.meters:null,reps=integer(a.reps)?a.reps:null,kg=nonnegative(a.kg)?a.kg:null,seconds=positive(a.seconds)?a.seconds:null;
  const basis=e.hyrox.plan?.loadBasis;
  const quantity=station==='wall'?reps!==null:['lunges','burpees'].includes(station)?meters!==null||reps!==null:meters!==null;
  const comparable=seconds!==null&&quantity&&(!loaded.has(station)||(kg!==null&&['total','per_hand'].includes(basis)));
  // All recorded dimensions are part of the comparison, never planned dimensions.
  return {station,meters,reps,kg,seconds,basis:kg!==null?basis??null:null,comparable,key:JSON.stringify([station,meters,reps,kg,kg!==null?basis??null:null])};
 }
 function collect(logs,range){
  const sessions=[],runs=[],strength=[],hyrox=[];
  for(const l of logs){
   if(l.date<range.start||l.date>range.end)continue;
   sessions.push({date:l.date,id:l.id,category:sessionCategory(l),duration:nonnegative(l.duration)?l.duration:null,rpe:positive(l.rpe)&&l.rpe<=10?l.rpe:null});
   for(const e of l.exercises||[]){
    // Match the history editor's legacy interpretation without rewriting records.
    const kind=e.kind||(l.type==='interval'&&['km/t','min/km'].includes(e.unit)?'interval':['kg','kg/hånd','kg inkl. slede'].includes(e.unit)?'weight':e.unit==='reps'?'reps':'amount');
    const sets=confirmed(e),isRun=running(e)||(kind==='interval'&&runRole(e)&&!e.libraryId&&!e.librarySnapshot?.hyroxStation&&!restRole(e));
    const base={date:l.date,logId:l.id,name:e.name,snapshot:e.librarySnapshot,key:identity(e)};
    for(const s of sets){
     if(isRun&&!restRole(e)){
      const p=runPoint(e,s,kind);
      if(p.meters!==null||p.seconds!==null||p.speed!==null)runs.push({...base,...p,recordEligible:!!s.hyroxActual||(e.intervalPlan?e.intervalPlan.basis==='distance':e.unit==='km')});
     }
     if(kind==='weight'&&['kg','kg/hånd','kg inkl. slede'].includes(e.unit)&&(nonnegative(s.value)||repetitions(s.qty))){
      const reps=repetitions(s.qty)?s.qty:null,kg=nonnegative(s.value)?s.value:null;
      strength.push({...base,key:base.key+'|'+e.unit,unit:e.unit,kg,reps,volume:kg!==null&&reps!==null?kg*reps:null,estimated:kg>0&&reps>0&&reps<=10?(reps===1?kg:kg*(1+reps/30)):null});
     }
     if(kind==='reps'&&repetitions(s.value)&&!isRun)strength.push({...base,key:base.key+'|reps',unit:'reps',kg:null,reps:s.value,volume:null,estimated:null});
    const p=stationPoint(e,s);if(p)hyrox.push({...base,...p});
    }
    // Old saved summaries preserve actual loads/distances, but lack set-level reps/time.
    if(!Array.isArray(e.sets)&&positive(e.value)){
     if(isRun&&e.unit==='km')runs.push({...base,meters:e.value*1000,seconds:null,speed:null});
     if(['kg','kg/hånd','kg inkl. slede'].includes(e.unit)&&(e.kind==='weight'||!e.kind))strength.push({...base,key:base.key+'|'+e.unit,unit:e.unit,kg:e.value,reps:null,volume:null,estimated:null});
    }
   }
  }
  const matched=runs.filter(p=>positive(p.meters)&&positive(p.seconds));
  const meters=sum(runs.map(p=>p.meters).filter(positive));
  const matchedMeters=sum(matched.map(p=>p.meters)),matchedSeconds=sum(matched.map(p=>p.seconds));
  const pace=matchedMeters&&matchedSeconds?matchedSeconds/(matchedMeters/1000):null;
  return {sessions,runs,strength,hyrox,summary:{sessions:sessions.length,duration:sum(sessions.map(s=>s.duration).filter(nonnegative)),rpe:mean(sessions.map(s=>s.rpe).filter(positive)),durationCount:sessions.filter(s=>s.duration!==null).length,rpeCount:sessions.filter(s=>s.rpe!==null).length,meters,pace,speed:pace?3600/pace:null,matchedCount:matched.length,volume:sum(strength.filter(p=>p.unit==='kg').map(p=>p.volume).filter(nonnegative)),reps:sum(strength.map(p=>p.reps).filter(repetitions))}};
 }
 function analyze(source,days=30,today=dateKey(new Date())){
  const range=ranges(days,today),logs=latestLogs(source);
  const current=collect(logs,range.current),previous=collect(logs,range.previous);
  return {range,current,previous};
 }
 function records(points){
  const out=new Map();
  for(const p of points)if(p.recordEligible===true&&positive(p.meters)&&positive(p.seconds)){
   const distance=[1000,5000,10000].find(m=>Math.abs(m-p.meters)<0.000001);
   if(distance&&(!out.has(distance)||p.seconds<out.get(distance).seconds))out.set(distance,p);
  }
  return out;
 }
 function groups(points,key='key'){
  const out=new Map();for(const p of points){if(!out.has(p[key]))out.set(p[key],[]);out.get(p[key]).push(p);}return out;
 }
 // M17: all projections are derived from the latest completed, saved logs.
 const ALL_START='0001-01-01';
 const CATEGORIES=['strength','running','hyrox','mixed','other'];
 const recordKey=(kind,key)=>JSON.stringify([kind,key]);
 function latestLogs(source){
  const latest=new Map();
  for(const l of source?.logs||[])if(l&&typeof l.id==='string'&&validDate(l.date)){
   const prior=latest.get(l.id);
   if(!prior||(l.updated??l.created??0)>=(prior.updated??prior.created??0))latest.set(l.id,l);
  }
  return [...latest.values()].filter(l=>l.status==='complete'||l.status==null);
 }
 function sessionCategory(log){
  let run=false,strength=false,hyrox=false,other=false;
  for(const e of log.exercises||[]){
   if(Array.isArray(e.sets)?!confirmed(e).length:!positive(e.value))continue;
   if(e.hyrox&&!['rest','custom'].includes(e.hyrox.station)){hyrox=true;continue;}
   if(restRole(e)||e.hyrox?.station==='rest')continue;
   if(running(e)||((e.kind==='interval'||log.type==='interval')&&runRole(e)&&!e.libraryId&&!e.librarySnapshot?.hyroxStation)){run=true;continue;}
   const category=String(e.librarySnapshot?.category||String(e.libraryId||'').split('.')[0]).toLowerCase();
   if(category==='conditioning'||category==='hyrox'){other=true;continue;}
   if(e.kind==='weight'||e.kind==='reps'||['kg','kg/hånd','kg inkl. slede','reps'].includes(e.unit)){strength=true;continue;}
   other=true;
  }
  if(hyrox)return 'hyrox';
  if([run,strength,other].filter(Boolean).length>1)return 'mixed';
  return run?'running':strength?'strength':'other';
 }
 function monday(d){const w=new Date(d+'T12:00:00Z').getUTCDay();return shift(d,-(w+6)%7);}
 function pairedLoad(s){return positive(s.duration)&&positive(s.rpe)&&s.rpe<=10?s.duration*s.rpe:null;}
 function loadSummary(sessions){const paired=sessions.map(pairedLoad).filter(nonnegative);return {total:sum(paired),count:paired.length,sessions:sessions.length};}
 function weekly(period,range){
  const out=[];const sessions=groups(period.sessions,'date'),runningDays=groups(period.runs,'date');
  for(let week=monday(range.start);week<=range.end;week=shift(week,7)){
   const end=shift(week,6),start=week<range.start?range.start:week,last=end>range.end?range.end:end,ss=[],rs=[];
   for(let day=start;day<=last;day=shift(day,1)){ss.push(...(sessions.get(day)||[]));rs.push(...(runningDays.get(day)||[]));}
   const pairs=rs.filter(p=>positive(p.seconds)&&positive(p.meters)),meters=sum(rs.map(p=>p.meters).filter(positive)),matchedMeters=sum(pairs.map(p=>p.meters)),time=sum(pairs.map(p=>p.seconds));
   out.push({week,start,end:last,partial:week!==start||end!==last,sessions:ss.length,duration:sum(ss.map(s=>s.duration).filter(nonnegative)),load:loadSummary(ss),meters,pace:matchedMeters&&time?time/(matchedMeters/1000):null});
  }
  return out;
 }
 function distributions(sessions){const out=Object.fromEntries(CATEGORIES.map(k=>[k,0]));for(const s of sessions)out[s.category||'other']++;return out;}
 function raceHistory(source,today,raceApi){
  if(!raceApi)return [];
  const out=[],seen=new Set();
  for(const r of source?.raceMode?.results||[]){
   if(!r||seen.has(r.id)||!validDate(r.date)||r.date>today)continue;
   try{const summary=raceApi.resultSummary(r);if(!positive(summary.total))continue;seen.add(r.id);out.push({r,summary});}catch(e){/* Invalid historical result is not used. */}
  }
  return out.sort((a,b)=>a.r.date.localeCompare(b.r.date)||a.r.id.localeCompare(b.r.id));
 }
 function raceInsights(source,today,raceApi,division){
  const entries=raceHistory(source,today,raceApi),classes=[...new Set(entries.map(x=>x.r.snapshot.division))];
  const selected=classes.includes(division)?division:entries.at(-1)?.r.snapshot.division,selectedResults=entries.filter(x=>x.r.snapshot.division===selected),item=selectedResults.at(-1);
  if(!item)return {classes,selected,entry:null,previous:null,compare:null,stationDeltas:[],runDeltas:[],simulations:[]};
  const {r,summary}=item,prior=selectedResults.slice(0,-1).reverse().find(x=>x.r.snapshot.rulebook===r.snapshot.rulebook)||null;
  const deltas=(xs,ys)=>xs.map((seconds,i)=>({index:i,seconds,target:ys[i],delta:seconds===null?null:seconds-ys[i]}));
  const stationDeltas=deltas(r.stations,r.snapshot.targets.stations),runDeltas=deltas(r.runs,r.snapshot.targets.runs);
  const first=r.runs.slice(0,4),last=r.runs.slice(4),runFade=first.every(positive)&&last.every(positive)?mean(last)-mean(first):null;
  const logs=latestLogs(source),simulations=[];
  for(const sim of source?.raceMode?.simulations||[]){
   if(!sim||sim.format!=='full'||sim.snapshot?.division!==selected||sim.snapshot?.rulebook!==r.snapshot.rulebook)continue;
   for(const l of logs.filter(x=>x.type===sim.workoutId&&x.date<=today))try{const result=raceApi.simulationResult(sim,l),compare=raceApi.compareSimulation(sim,l,r);if(compare&&result?.comparableTotal!==null&&positive(result?.comparableTotal))simulations.push({id:l.id,date:l.date,total:result.comparableTotal,delta:compare.total});}catch(e){/* Not comparable. */}
  }
  return {classes,selected,entry:item,previous:prior,compare:prior?raceApi.compare(prior.r,r):null,stationDeltas,runDeltas,runFade,simulations:simulations.sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id))};
 }
 function recordBook(all,races){
  const candidates=[];
  const add=(kind,key,point,value,lower=false,extra={})=>{if(positive(value))candidates.push({id:recordKey(kind,key),kind,key,point,value,lower,date:point.date,...extra});};
  for(const p of all.runs){const distance=[1000,5000,10000].find(m=>Math.abs(m-p.meters)<0.000001);if(distance&&p.recordEligible===true&&positive(p.seconds))add('run',distance,p,p.seconds,true);}
  for(const p of all.strength){
   // An explicitly recorded failed attempt is not a successful load record.
   // Legacy loads with unknown reps remain eligible; unknown is not zero.
   if(p.unit!=='reps'&&p.reps!==0)add('load',p.key,p,p.kg);
   if(p.unit==='reps'||nonnegative(p.kg))add('reps',JSON.stringify([p.key,p.kg]),p,p.reps);
   add('estimated',p.key,p,p.estimated);
  }
  for(const p of all.hyrox)if(p.comparable&&p.station!=='run')add('station',p.key,p,p.seconds,true);
  for(const {r,summary} of races)add('race',JSON.stringify([r.snapshot.division,r.snapshot.rulebook]),{date:r.date,name:r.snapshot.title,division:r.snapshot.division,rulebook:r.snapshot.rulebook,logId:r.id,official:r.total!==null},summary.total,true);
  const book=[];
  for(const [id,points] of groups(candidates,'id')){
   // One best observation per local calendar date. Ties keep the earlier date.
   const daily=[...groups(points,'date')].sort(([a],[b])=>a.localeCompare(b)).map(([,xs])=>xs.reduce((best,p)=>(p.lower?p.value<best.value:p.value>best.value)?p:best));
   let best=null,previous=null;const history=[];
   for(const p of daily)if(!best||(p.lower?p.value<best.value:p.value>best.value)){previous=best;best=p;history.push({date:p.date,value:p.value});}
   book.push({...best,previous:previous?{date:previous.date,value:previous.value}:null,improvement:previous?(best.lower?previous.value-best.value:best.value-previous.value):null,history});
  }
  return book.sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
 }
 const goalTypes=['run','load','race','weekly'];
 function validateGoals(model){
  if(!model||typeof model!=='object'||Array.isArray(model)||model.version!==1||!Array.isArray(model.items)||model.items.length>100)throw Error('Invalid performance goals');
  const ids=new Set();for(const g of model.items){
   if(!g||typeof g!=='object'||Array.isArray(g)||typeof g.id!=='string'||!/^[-\w.:]{1,100}$/.test(g.id)||ids.has(g.id)||typeof g.title!=='string'||!g.title.trim()||g.title.length>120||!goalTypes.includes(g.kind)||!positive(g.target)||!validDate(g.created)||!(g.deadline===null||(validDate(g.deadline)&&g.deadline>=g.created)))throw Error('Invalid performance goal');
   ids.add(g.id);
   if(g.kind==='weekly'&&(!integer(g.target)||g.target>50||g.key!==null))throw Error('Invalid weekly goal');
   if(g.kind==='run'&&(![1000,5000,10000].includes(g.key)||!integer(g.target)||g.target>86400))throw Error('Invalid run goal');
   if(g.kind==='load'&&(typeof g.key!=='string'||g.key.length>500||!g.key||!(/\|(?:kg|kg\/hånd|kg inkl\. slede)$/.test(g.key))||g.target>2000))throw Error('Invalid strength goal');
   if(g.kind==='race'){
    let key;try{key=JSON.parse(g.key)}catch(e){};
    if(!Array.isArray(key)||key.length!==2||!['men-open','women-open','men-pro','women-pro'].includes(key[0])||typeof key[1]!=='string'||!key[1]||key[1].length>100||g.key!==JSON.stringify(key)||!integer(g.target)||g.target>86400)throw Error('Invalid race goal');
   }
  }
  return model;
 }
 function goalsModel(source){return source?.performanceGoals===undefined?{version:1,items:[]}:validateGoals(source.performanceGoals);}
 function goalProgress(goal,book,all,today){
  const weekly=goal.kind==='weekly';let actual=null,record=null;
  // Use current calendar week for weekly goals, and all-time registered best for performance goals.
  if(weekly)actual=all.sessions.filter(s=>s.date>=monday(today)&&s.date<=today).length;
  else{record=book.find(p=>p.kind===goal.kind&&p.key===goal.key)||null;actual=record?.value??null;}
  const lower=['run','race'].includes(goal.kind),achieved=actual!==null&&(lower?actual<=goal.target:actual>=goal.target),remaining=actual===null?null:Math.max(0,lower?actual-goal.target:goal.target-actual);
  return {goal,actual,record,achieved,remaining,ratio:actual===null?null:Math.min(1,lower?goal.target/actual:actual/goal.target),overdue:!!(goal.deadline&&goal.deadline<today&&!achieved)};
 }
 function performance(source,days=30,today=dateKey(new Date()),raceApi){
  const range=ranges(days,today),logs=latestLogs(source),current=collect(logs,range.current),previous=collect(logs,range.previous),all=collect(logs,{start:ALL_START,end:today}),races=raceHistory(source,today,raceApi),book=recordBook(all,races);
  let goals=[],goalsError=false;try{goals=goalsModel(source).items.map(g=>goalProgress(g,book,all,today));}catch(e){goalsError=true;}
  return {range,current,previous,all,book,newRecords:book.filter(p=>p.date>=range.current.start&&p.date<=today),weekly:weekly(current,range.current),load:loadSummary(current.sessions),previousLoad:loadSummary(previous.sessions),distribution:distributions(current.sessions),goals,goalsError};
 }
 function focusInsight(a,race){
  const goal=a.goals.find(g=>g.achieved&&(g.goal.kind==='weekly'||(g.record&&g.record.date>=a.range.current.start))); if(goal)return {kind:'achieved',goal:goal.goal.title};
  const best=a.newRecords.find(x=>x.previous);if(best)return {kind:'record',record:best};
  // Only rank positive deviations against the actual saved plan; no predicted race result.
  const station=race?.stationDeltas?.filter(s=>s.delta!==null&&s.delta>0).sort((a,b)=>b.delta-a.delta)[0];
  if(station&&race.entry?.r.stations.every(positive))return {kind:'station',station:station.index,delta:station.delta};
  const close=a.goals.filter(x=>!x.achieved&&!x.overdue&&x.ratio!==null&&x.ratio>=0.9).sort((a,b)=>b.ratio-a.ratio)[0];if(close)return {kind:'goal',goal:close.goal.title};
  if(a.current.sessions.length&&a.load.count<a.current.sessions.length)return {kind:'coverage',count:a.load.count,total:a.current.sessions.length};
  // Like-for-like best performances across two equal periods, on >=3 distinct days in each.
  const series=new Map();for(const [period,tag] of [[a.current,'current'],[a.previous,'previous']])for(const point of period.strength){if(!positive(point.kg)||!positive(point.reps))continue;const key=JSON.stringify([point.key,point.reps]);if(!series.has(key))series.set(key,{current:[],previous:[]});series.get(key)[tag].push(point);}
  for(const s of series.values())if(new Set(s.current.map(p=>p.date)).size>=3&&new Set(s.previous.map(p=>p.date)).size>=3){const c=max(s.current.map(p=>p.kg)),p=max(s.previous.map(p=>p.kg));if(c<=p)return {kind:'review',point:s.current[0],current:c,previous:p};}
  for(const kind of ['run','station']){const comparable=new Map();for(const [period,tag] of [[a.current,'current'],[a.previous,'previous']])for(const point of kind==='run'?period.runs:period.hyrox){const distance=kind==='run'?[1000,5000,10000].find(m=>Math.abs(m-point.meters)<0.000001):null;if(kind==='run'?(!distance||!point.recordEligible||!positive(point.seconds)):(!point.comparable||point.station==='run'))continue;const key=kind==='run'?distance:point.key;if(!comparable.has(key))comparable.set(key,{current:[],previous:[]});comparable.get(key)[tag].push(point);}
   for(const [key,s] of comparable)if(new Set(s.current.map(p=>p.date)).size>=3&&new Set(s.previous.map(p=>p.date)).size>=3){const c=min(s.current.map(p=>p.seconds)),p=min(s.previous.map(p=>p.seconds));if(c>=p)return {kind:'reviewTime',type:kind,key,point:s.current[0],current:c,previous:p};}}
  return {kind:'neutral'};
 }
 const locale=lang=>lang==='en'?'en-GB':'nb-NO';
 const words=(lang,nb,en)=>lang==='en'?en:nb;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=(n,lang,d=1)=>n===null||!Number.isFinite(n)?'–':n.toLocaleString(locale(lang),{maximumFractionDigits:d});
 const clock=n=>!positive(n)?'–':(Math.floor(Math.round(n)/60)+':'+String(Math.round(n)%60).padStart(2,'0'));
 const named=(p,lang)=>p.snapshot?.name?.nb===p.name?p.snapshot.name[lang==='en'?'en':'nb']||p.name:p.name;
 let active='overview',days=30,exercise='',station='',stationGroup='',recordFilter='all',raceDivision='',goalEditor=null;
 const goalDirty=()=>!!goalEditor;
 function closeGoalEditor(){if(!goalEditor)return true;const en=typeof uiLanguage!=='undefined'&&uiLanguage==='en';if(typeof confirm==='function'&&!confirm(en?'Discard unsaved goal changes?':'Forkaste ulagrede målendringer?'))return false;goalEditor=null;return true;}
 function parseGoalTime(raw){if(!/^(?:\d{1,2}:)?\d{1,3}:[0-5]\d$/.test(raw))return null;const xs=raw.split(':').map(Number);if(xs.length===3&&xs[1]>59)return null;return xs.reduce((a,b)=>a*60+b,0);}
 function render(source,lang='nb'){
  if(typeof document==='undefined')return;
  const host=document.getElementById('performanceAnalytics');if(!host)return;
  const tr=(nb,en)=>words(lang,nb,en),today=dateKey(new Date()),raceApi=typeof globalThis.HybridRace!=='undefined'?globalThis.HybridRace:null,a=performance(source,days,today,raceApi),cur=a.current,prev=a.previous,race=raceInsights(source,today,raceApi,raceDivision);raceDivision=race.selected||'';
  const n=(x,d=1)=>fmt(x,lang,d),metric=(x,unit,d=1)=>x==null?'–':n(x,d)+' '+unit;
  const empty=tr('Ingen registrerte verdier i perioden.','No recorded values in this period.');
  const note=(nb,en)=>'<p class="note">'+tr(nb,en)+'</p>';
  const section=(title,body)=>'<div class="card analytics-card"><h2 class="heading">'+title+'</h2>'+body+'</div>';
  const change=(c,p,unit,d=1,format=null)=>{if(c==null||p==null)return '–';const dif=c-p;return (dif>0?'+':dif<0?'−':'')+(format?format(Math.abs(dif))||'0:00':n(Math.abs(dif),d)+(unit?' '+unit:''));};
  const tile=(label,c,p,unit='',d=1,format=null)=>'<div class="card"><div class="kpi-label">'+label+'</div><div class="kpi-value">'+(c==null?'–':format?format(c):n(c,d)+(unit?' '+unit:''))+'</div><p class="note">'+tr('Forrige','Previous')+': '+(p==null?'–':format?format(p):n(p,d)+(unit?' '+unit:''))+' · '+tr('Endring','Change')+': '+change(c,p,unit,d,format)+'</p></div>';
  const table=(heads,rows)=>rows.length?'<div class="analytics-table"><table><thead><tr>'+heads.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<p class="empty">'+empty+'</p>';
  const plot=(points,label,format=n)=>{
   if(!points.length)return '<p class="empty">'+empty+'</p>';
   const perDay=groups(points,'date'),ordered=[...perDay].sort(([a],[b])=>a.localeCompare(b)).map(([date,x])=>({date,y:x[0].y}));
   const vals=ordered.map(p=>p.y),lo=Math.min(...vals),hi=Math.max(...vals),span=hi-lo||1;
   const first=Date.parse(ordered[0].date),last=Date.parse(ordered.at(-1).date);
   const coords=ordered.map(p=>[first===last?160:16+(Date.parse(p.date)-first)*288/(last-first),hi===lo?60:100-80*(p.y-lo)/span]);
   return '<svg class="analytics-plot" viewBox="0 0 320 120" role="img" aria-label="'+esc(label)+'"><path d="M16 100H304 M16 20H304" stroke="var(--line)" fill="none"/><polyline points="'+coords.map(p=>p.join(',')).join(' ')+'" fill="none" stroke="var(--accent)" stroke-width="2"/>'+coords.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="3" fill="var(--accent)"/>').join('')+'</svg>'+table([tr('Dato','Date'),label],ordered.slice(-10).reverse().map(p=>[p.date,format(p.y)]));
  };
  const daily=(points,fn)=>[...groups(points,'date')].map(([date,x])=>({date,y:fn(x)})).filter(p=>Number.isFinite(p.y));
  const categoryLabel=k=>({strength:tr('Styrke','Strength'),running:tr('Løping','Running'),hyrox:'HYROX',mixed:tr('Blandet','Mixed'),other:tr('Annet','Other')})[k];
  const divisionLabel=k=>({'women-open':'Women Open','women-pro':'Women Pro','men-open':'Men Open','men-pro':'Men Pro'})[k]||k;
  const unitLabel=u=>u==='kg/hånd'?tr('kg/hånd','kg/hand'):u==='kg inkl. slede'?tr('kg inkl. slede','kg incl. sled'):u==='reps'?tr('reps','reps'):'kg';
  const fullClock=v=>v==null||!Number.isFinite(v)?'–':(v>=3600?Math.floor(Math.round(v)/3600)+':'+String(Math.floor(Math.round(v)%3600/60)).padStart(2,'0')+':'+String(Math.round(v)%60).padStart(2,'0'):Math.floor(Math.round(v)/60)+':'+String(Math.round(v)%60).padStart(2,'0'));
  const signedTime=v=>v===null||!Number.isFinite(v)?'–':(v>0?'+':v<0?'−':'')+fullClock(Math.abs(v));
  const pointScope=p=>[p.meters==null?null:n(p.meters,2)+' m',p.reps==null?null:n(p.reps,0)+' reps',p.kg==null?null:n(p.kg)+' kg '+(p.basis==='per_hand'?tr('per hånd','per hand'):p.basis==='total'?tr('totalt','total'):tr('(ukjent grunnlag)','(unknown basis)'))].filter(Boolean).join(' · ')||'–';
  const recLabel=r=>r.kind==='run'?r.key/1000+' km '+tr('løping','running'):r.kind==='race'?'HYROX '+divisionLabel(r.point.division)+' · '+r.point.rulebook+(r.point.official?'':tr(' · beregnet tid',' · calculated time')):r.kind==='station'?(stations[r.point.station]?.[lang==='en'?1:0]||r.point.station)+' · '+pointScope(r.point):named(r.point,lang)+' · '+(r.kind==='reps'?tr('Repetisjoner','Repetitions')+(r.point.kg!==null?' @ '+n(r.point.kg)+' '+unitLabel(r.point.unit):''):r.kind==='estimated'?tr('Estimert 1RM','Estimated 1RM')+' ('+unitLabel(r.point.unit)+')':tr('Belastning','Load')+' ('+unitLabel(r.point.unit)+')');
  const recValue=(r,v=r.value)=>r.lower?fullClock(v):metric(v,r.kind==='reps'?'reps':unitLabel(r.point.unit),r.kind==='reps'?0:1);
  const periodLabel=w=>w.start+' – '+w.end+(w.partial?' *':'');
  function barRows(rows,label,format){
   if(!rows.length)return '<p class="empty">'+empty+'</p>';
   const maxValue=Math.max(1,...rows.map(x=>Math.abs(x.value??0)));
   return '<div class="insights-bars" role="group" aria-label="'+esc(label)+'">'+rows.map(x=>'<div class="insights-bar-row"><span>'+esc(x.label)+'</span><div class="insights-track" aria-hidden="true"><i style="width:'+Math.min(100,Math.abs(x.value??0)/maxValue*100)+'%;background:'+(x.value===null?'transparent':x.value<0?'var(--cyan)':x.warn?'var(--red)':'var(--accent)')+'"></i></div><b>'+esc(format(x.value))+'</b></div>').join('')+'</div>';
  }
  const loadGraph=()=>section(tr('Ukentlig treningsbelastning','Weekly training load'),barRows(a.weekly.map(w=>({label:periodLabel(w)+' ('+w.load.count+'/'+w.sessions+')',value:w.load.total})),tr('Varighet × RPE','Duration × RPE'),v=>n(v,0))+note('Varighet i minutter × registrert RPE. * Deler av uken; økter uten begge målinger er utelatt. Belastning er et registreringsbasert mål, ikke en restitusjonsscore.','Minutes × recorded RPE. * Partial week; sessions without both measures are excluded. This is a logging-based metric, not a recovery score.'));
  const distributionGraph=()=>section(tr('Treningsfordeling','Training distribution'),barRows(CATEGORIES.map(k=>({label:categoryLabel(k),value:a.distribution[k]})),tr('Økter per kategori','Sessions by category'),v=>n(v,0))+note('Hver fullførte økt telles én gang, basert på lagrede øvelser. Ukjent type vises som Annet.','Each completed session counts once based on saved exercises. Unknown types appear as Other.'));
  function insightCard(){
   const f=focusInsight(a,race),text=f.kind==='achieved'?tr('Oppnådd mål: ','Goal achieved: ')+f.goal:f.kind==='record'?tr('Ny personlig rekord: ','New personal record: ')+recLabel(f.record)+' · '+recValue(f.record):f.kind==='station'?tr('Største stasjonsavvik mot siste lagrede konkurranseplan: ','Largest station difference against the saved race plan: ')+(raceApi?.names?.[f.station]||'')+' '+signedTime(f.delta):f.kind==='goal'?tr('Du nærmer deg målet: ','You are close to your goal: ')+f.goal:f.kind==='coverage'?tr('Registrer varighet og RPE på flere økter. Belastningsdata finnes for ','Record duration and RPE for more sessions. Load data is available for ')+f.count+'/'+f.total:f.kind==='reviewTime'?tr('Se nærmere på ','Review ')+(f.type==='run'?f.key/1000+' km '+tr('løping','running'):(stations[f.point.station]?.[lang==='en'?1:0]||f.point.station)+' · '+pointScope(f.point))+tr(': beste sammenlignbare tid er ikke raskere enn forrige periode (minst tre dager i hver periode).',': best comparable time has not improved versus the previous period (at least three days in each period).'):f.kind==='review'?tr('Se nærmere på ','Review ')+named(f.point,lang)+tr(': beste registrerte belastning ved samme reps er ikke høyere enn forrige periode. Minst tre dager i hver periode, uten å anta årsak.',': best recorded load at equal reps has not increased versus the previous period. At least three days in each period; cause unknown.'):tr('Ingen tydelig innsikt ennå. Registrer flere sammenlignbare resultater.','No clear insight yet. Log more comparable results.');
   return '<div class="card insights-focus"><h2 class="heading">'+tr('Ditt fokusområde','Your focus area')+'</h2><p>'+esc(text)+'</p></div>';
  }
  function recordCard(){
   const filters=['all','run','load','reps','estimated','station','race'],names={all:tr('Alle','All'),run:tr('Løping','Running'),load:tr('Belastning','Load'),reps:tr('Repetisjoner','Repetitions'),estimated:tr('Estimert 1RM','Estimated 1RM'),station:tr('HYROX-stasjon','HYROX station'),race:tr('Konkurranse','Race')};
   const rows=a.book.filter(r=>recordFilter==='all'||r.kind===recordFilter);
   return section(tr('Personlige rekorder – hele historikken','Personal records – all history'),'<label>'+tr('Rekordtype','Record type')+'<select id="analyticsRecordFilter">'+filters.map(k=>'<option value="'+k+'" '+(recordFilter===k?'selected':'')+'>'+names[k]+'</option>').join('')+'</select></label>'+note('Rekorder satt i valgt periode: '+a.newRecords.length+'. Første registrering blir utgangspunktet; forbedring vises først ved en ny rekord.','Records set in the selected period: '+a.newRecords.length+'. First result is the baseline; improvement appears after a new record.')+(rows.length?'<div class="insights-records">'+rows.map(r=>'<details class="insights-record"><summary><span>'+esc(recLabel(r))+'</span><strong>'+esc(recValue(r))+'</strong></summary><p class="note">'+esc(r.date)+' · '+tr('Tidligere rekord','Previous record')+': '+esc(r.previous?recValue(r,r.previous.value):'–')+' · '+tr('Forbedring','Improvement')+': '+esc(r.improvement===null?'–':recValue(r,r.improvement))+'</p>'+table([tr('Dato','Date'),tr('Rekord','Record')],r.history.slice().reverse().map(v=>[v.date,recValue(r,v.value)]))+'</details>').join('')+'</div>':'<p class="empty">'+empty+'</p>')+note('Sett med null repetisjoner gir ingen belastningsrekord. Estimerte 1RM-verdier er beregninger, ikke målte maksløft. Konkurranseresultater og treningssimuleringer blandes ikke.','Sets with zero repetitions do not set load records. Estimated 1RM values are calculations, not measured max lifts. Race results and training simulations are not mixed.'));
  }
  const goalTypeLabel=k=>({run:tr('Løpetid','Run time'),load:tr('Styrke – registrert belastning','Strength – recorded load'),race:tr('HYROX-konkurransetid','HYROX race time'),weekly:tr('Økter per uke','Sessions per week')})[k];
  function goalOptions(kind){
   if(kind==='run')return [1000,5000,10000].map(m=>({key:m,label:m/1000+' km'}));
   if(kind==='race')return raceApi?raceApi.divisions.map(d=>({key:JSON.stringify([d,raceApi.RULEBOOK]),label:divisionLabel(d)+' · '+raceApi.RULEBOOK})):[];
   if(kind==='load'){
    const opts=new Map();for(const p of a.all.strength)if(p.unit!=='reps')opts.set(p.key,named(p,lang)+' · '+unitLabel(p.unit));
    for(const w of source.workouts||[])for(const e of w.exercises||[])if(['kg','kg/hånd','kg inkl. slede'].includes(e.unit)&&!e.hyrox){const key=identity(e)+'|'+e.unit;if(!opts.has(key))opts.set(key,e.name+' · '+unitLabel(e.unit));}
    return [...opts].map(([key,label])=>({key,label}));
   }return [];
  }
  const goalFormat=(g,v)=>v===null?'–':['run','race'].includes(g.kind)?fullClock(v):metric(v,g.kind==='weekly'?tr('økter','sessions'):unitLabel(g.key.split('|').at(-1)),g.kind==='weekly'?0:2);
  function goalForm(){
   if(!goalEditor)return '';
   const g=goalEditor,opts=goalOptions(g.kind);if(g.kind!=='weekly'&&!opts.some(x=>String(x.key)===String(g.key))&&g.key!==null)opts.push({key:g.key,label:tr('Tidligere valgt øvelse/klasse','Previously selected exercise/division')});
   const choose=g.kind==='weekly'?'':'<label>'+tr('Måling','Metric')+'<select id="insightsGoalKey">'+opts.map(x=>'<option value="'+esc(x.key)+'" '+(String(x.key)===String(g.key)?'selected':'')+'>'+esc(x.label)+'</option>').join('')+'</select></label>';
   return '<form id="insightsGoalForm" class="insights-goal-form"><h3>'+tr(g.id?'Rediger mål':'Nytt prestasjonsmål',g.id?'Edit goal':'New performance goal')+'</h3><label>'+tr('Målnavn','Goal name')+'<input id="insightsGoalTitle" maxlength="120" required value="'+esc(g.title)+'"></label><label>'+tr('Måltype','Goal type')+'<select id="insightsGoalKind">'+goalTypes.map(k=>'<option value="'+k+'" '+(k===g.kind?'selected':'')+'>'+goalTypeLabel(k)+'</option>').join('')+'</select></label>'+choose+'<label>'+(['run','race'].includes(g.kind)?tr('Måltid (mm:ss eller t:mm:ss)','Target time (mm:ss or h:mm:ss)'):tr('Målverdi','Target value'))+'<input id="insightsGoalTarget" required inputmode="'+(['run','race'].includes(g.kind)?'text':'decimal')+'" value="'+esc(g.target)+'" placeholder="'+(['run','race'].includes(g.kind)?'25:00':'100')+'"></label><label>'+tr('Frist (valgfritt)','Deadline (optional)')+'<input id="insightsGoalDeadline" type="date" value="'+esc(g.deadline||'')+'"></label><p class="note" id="insightsGoalMessage" role="alert"></p><div class="inline-actions"><button class="btn" type="submit">'+tr('Lagre mål','Save goal')+'</button><button type="button" class="btn ghost" data-insights-goal-cancel>'+tr('Avbryt','Cancel')+'</button></div></form>';
  }
  function goalCard(){
   if(a.goalsError)return section(tr('Prestasjonsmål','Performance goals'),note('Måldata er ugyldige og er ikke endret. Kontroller sikkerhetskopien.','Goal data is invalid and has not been changed. Check the backup.'));
   const rows=a.goals.map(x=>{const g=x.goal;return '<div class="insights-record"><div class="insights-split"><strong>'+esc(g.title)+'</strong><b class="accent">'+(x.achieved?tr('Oppnådd','Achieved'):x.ratio===null?'–':n(x.ratio*100,0)+' %')+'</b></div>'+(x.ratio===null?'':'<div class="progress" role="progressbar" aria-label="'+esc(g.title)+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(x.ratio*100)+'"><span style="width:'+(x.ratio*100)+'%"></span></div>')+'<p class="note">'+esc(goalTypeLabel(g.kind))+' · '+tr('Nå','Current')+': '+esc(goalFormat(g,x.actual))+' · '+tr('Mål','Target')+': '+esc(goalFormat(g,g.target))+(g.deadline?' · '+tr('Frist','Deadline')+': '+esc(g.deadline):'')+(x.overdue?' · '+tr('Frist passert','Deadline passed'):'')+'</p><p class="note">'+tr('Gjenstår','Remaining')+': '+esc(goalFormat(g,x.remaining))+(x.record?' · '+esc(x.record.date):'')+'</p><div class="inline-actions"><button type="button" class="btn small secondary" data-insights-goal-edit="'+esc(g.id)+'">'+tr('Rediger','Edit')+'</button><button type="button" class="btn small ghost" data-insights-goal-delete="'+esc(g.id)+'">'+tr('Slett','Delete')+'</button></div></div>'}).join('');
   return section(tr('Prestasjonsmål','Performance goals'),note('Prestasjonsmål bruker beste lagrede resultat, ukesmål bruker inneværende kalenderuke. Prosent viser forhold til målet, ikke sannsynlighet. Fristen er informativ.','Performance goals use the best saved result; weekly goals use the current calendar week. Percentage is the ratio to target, not probability. Deadline is informational.')+(rows||'<p class="empty">'+tr('Ingen mål opprettet.','No goals yet.')+'</p>')+(!goalEditor?'<button type="button" class="btn" data-insights-goal-new>'+tr('Nytt mål','New goal')+'</button>':'')+goalForm());
  }
  function raceCard(){
   const r=race.entry?.r;if(!r)return '';
   const choose='<label>'+tr('Konkurranseklasse','Race division')+'<select id="insightsRaceDivision">'+race.classes.map(k=>'<option value="'+esc(k)+'" '+(k===race.selected?'selected':'')+'>'+esc(divisionLabel(k))+'</option>').join('')+'</select></label>';
   return section('HYROX Race Performance',note('Konkurransehistorikk – hele historikken, uavhengig av valgt treningsperiode.','Race history – all history, independent of the selected training period.')+choose+'<p>'+esc(r.snapshot.title)+' · '+esc(r.date)+' · '+esc(r.snapshot.rulebook)+'</p><div class="analytics-kpis">'+tile(tr('Konkurransetid','Race time'),race.entry.summary.total,race.previous?.summary.total??null,'',0,fullClock)+tile(tr('Mål','Target'),r.snapshot.targets.goal,null,'',0,fullClock)+'</div><p class="note">'+(r.total!==null?tr('Registrert offisiell tid','Entered official time'):tr('Beregnet fra alle splittider','Calculated from all splits'))+' · '+tr('Avvik mot lagret mål','Difference to saved target')+': '+signedTime(race.entry.summary.delta)+' · '+tr('Roxzone','Roxzone')+': '+fullClock(race.entry.summary.rox)+' · '+tr('Straff','Penalty')+': '+fullClock(race.entry.summary.penalty)+'</p>'+barRows(race.stationDeltas.slice().sort((x,y)=>(y.delta??-Infinity)-(x.delta??-Infinity)).map(v=>({label:raceApi.names[v.index],value:v.delta,warn:v.delta>0})),tr('Stasjonsavvik mot plan','Station difference to plan'),signedTime)+table([tr('Løp','Run'),tr('Tid','Time'),tr('Avvik mot mål','Difference to target')],race.runDeltas.map(v=>[v.index+1,fullClock(v.seconds),signedTime(v.delta)]))+note('Siste fire løp minus første fire, gjennomsnitt: '+signedTime(race.runFade)+'.','Last four runs minus first four, average: '+signedTime(race.runFade)+'.')+(race.compare?note('Endring fra forrige konkurranse i samme klasse/regler: '+signedTime(race.compare.total),'Change from previous race with same division/rules: '+signedTime(race.compare.total)):'')+table([tr('Sammenlignbar fullsimulering','Comparable full simulation'),tr('Tid','Time'),tr('Mot konkurransetid','Vs race time')],race.simulations.map(v=>[v.date,fullClock(v.total),signedTime(v.delta)]))+note('Kun lagret konkurransedata og målt fullsimulering med samme klasse, regler og mengder. Ufullstendige splitdata vises som –.','Only saved race data and measured full simulation matching division, rules and quantities. Missing splits appear as –.'));
  }
  let body='';
  const c=cur.summary,p=prev.summary;
  if(active==='records'){body=recordCard();}
  else if(active==='goals'){body=goalCard();}
  else if(active==='overview'){
   body='<div class="analytics-kpis">'+tile(tr('Fullførte økter','Completed sessions'),c.sessions,p.sessions,'',0)+tile(tr('Registrert økttid','Recorded duration'),c.duration,p.duration,tr('min','min'),0)+tile(tr('Gjennomsnittlig RPE','Average RPE'),c.rpe,p.rpe)+ '</div>'+note('Varighet registrert for '+c.durationCount+' av '+c.sessions+' økter, RPE for '+c.rpeCount+'.','Duration recorded for '+c.durationCount+' of '+c.sessions+' sessions, RPE for '+c.rpeCount+'.')+section(tr('Økter per dato','Sessions by date'),plot(daily(cur.sessions,x=>x.length),tr('Økter','Sessions'),v=>n(v,0)))+insightCard()+section(tr('Nøkkeltall for innsikt','Insight KPIs'),'<div class="analytics-kpis">'+tile(tr('Rekorder satt i perioden','Records set in period'),a.newRecords.length,null,'',0)+tile(tr('Løpsdistanse','Running distance'),c.meters===null?null:c.meters/1000,p.meters===null?null:p.meters/1000,'km',2)+tile(tr('Treningsbelastning (AU)','Training load (AU)'),a.load.total,a.previousLoad.total,'',0)+'</div>'+note('Datadekning: '+a.load.count+'/'+a.load.sessions+' økter.','Data coverage: '+a.load.count+'/'+a.load.sessions+' sessions.'))+loadGraph()+distributionGraph();
  }else if(active==='run'){
   const paceFmt=v=>v===0?'0:00':clock(v);
   body='<div class="analytics-kpis">'+tile(tr('Registrert distanse','Recorded distance'),c.meters==null?null:c.meters/1000,p.meters==null?null:p.meters/1000,'km',2)+tile(tr('Gjennomsnittstempo','Average pace'),c.pace,p.pace,'',1,v=>paceFmt(v)+' /km')+tile(tr('Gjennomsnittsfart','Average speed'),c.speed,p.speed,'km/h')+'</div>'+note('Tempo/fart er basert på deler med både faktisk distanse og tid ('+c.matchedCount+'). Pauser er utelatt.','Pace/speed use segments with both actual distance and time ('+c.matchedCount+'). Rest segments are excluded.')+section(tr('Distanse per dato','Distance by date'),plot(daily(cur.runs,x=>sum(x.map(v=>v.meters).filter(positive))),tr('Distanse (km)','Distance (km)'),v=>n(v/1000,2)))+section(tr('Beste registrerte drag','Best recorded segments'),table([tr('Distanse','Distance'),tr('Tid','Time'),tr('Dato','Date'),tr('Forrige periode','Previous period')],[...records(cur.runs)].sort(([a],[b])=>a-b).map(([m,v])=>[m/1000+' km',clock(v.seconds),v.date,clock(records(prev.runs).get(m)?.seconds)]))+note('Kun nøyaktig 1, 5 eller 10 km i ett registrert drag. Ingen ekstrapolering.','Only exact 1, 5 or 10 km in one recorded segment. No extrapolation.'))+section(tr('Ukentlig løpsutvikling','Weekly running trends'),barRows(a.weekly.map(w=>({label:periodLabel(w),value:w.meters===null?null:w.meters/1000})),tr('Distanse','Distance'),v=>metric(v,'km',2))+table([tr('Uke','Week'),tr('Distanse','Distance'),tr('Tempo','Pace')],a.weekly.map(w=>[periodLabel(w),metric(w.meters===null?null:w.meters/1000,'km',2),w.pace===null?'–':clock(w.pace)+' /km'])));
  }else if(active==='strength'){
   const all=groups([...cur.strength,...prev.strength]);if(!all.has(exercise))exercise=all.keys().next().value||'';
   const choose='<label>'+tr('Øvelse','Exercise')+'<select id="analyticsExercise">'+[...all].map(([k,v])=>'<option value="'+esc(k)+'" '+(k===exercise?'selected':'')+'>'+esc(named(v[0],lang)+' · '+(v[0].unit==='kg/hånd'?tr('kg/hånd','kg/hand'):v[0].unit==='kg inkl. slede'?tr('kg inkl. slede','kg incl. sled'):v[0].unit))+'</option>').join('')+'</select></label>';
   const x=cur.strength.filter(v=>v.key===exercise),y=prev.strength.filter(v=>v.key===exercise),unit=all.get(exercise)?.[0].unit,unitLabel=unit==='kg/hånd'?tr('kg/hånd','kg/hand'):unit==='kg inkl. slede'?tr('kg inkl. slede','kg incl. sled'):'kg',value=(s,k,fn)=>fn(s.map(v=>v[k]).filter(nonnegative));
   body='<div class="analytics-kpis">'+tile(tr('Registrert volum (kg)','Recorded volume (kg)'),c.volume,p.volume,'kg',0)+tile(tr('Registrerte repetisjoner','Recorded repetitions'),c.reps,p.reps,'',0)+'</div>'+section(tr('Øvelsesanalyse','Exercise analysis'),all.size?choose+'<div class="analytics-kpis">'+tile(tr('Tyngste registrerte belastning','Heaviest recorded load'),value(x,'kg',max),value(y,'kg',max),unitLabel)+tile(tr('Estimert 1RM','Estimated 1RM'),value(x,'estimated',max),value(y,'estimated',max),unitLabel)+tile(tr('Volum','Volume'),value(x,'volume',sum),value(y,'volume',sum),unitLabel,0)+tile(tr('Repetisjoner','Repetitions'),value(x,'reps',sum),value(y,'reps',sum),'',0)+'</div>'+plot(daily(x,v=>unit==='reps'?sum(v.map(p=>p.reps).filter(integer)):max(v.map(p=>p.kg).filter(nonnegative))),unit==='reps'?tr('Reps per dato','Reps by date'):tr('Maks belastning per dato','Max load by date')):'<p class="empty">'+empty+'</p>')+note('Volum = registrert kg × reps. Oversikten summerer bare kg, ikke kg per hånd eller sledevekt. Estimert 1RM: Epley, 1–10 reps (1 rep = faktisk kg). Ikke en målt maksstyrke.','Volume = recorded kg × reps. The summary totals kg only, not per-hand or sled loads. Estimated 1RM: Epley, 1–10 reps (1 rep = actual kg). Not a measured maximum.')+(all.size&&unit!=='reps'?section(tr('Estimert 1RM over tid','Estimated 1RM over time'),plot(daily(x,v=>max(v.map(p=>p.estimated).filter(positive))),tr('Estimert 1RM','Estimated 1RM'),v=>metric(v,unitLabel))):'');
  }else{
   const all=groups([...cur.hyrox,...prev.hyrox],'station');if(!all.has(station))station=all.keys().next().value||'';
   const stationName=k=>stations[k]?.[lang==='en'?1:0]||k;
   const choose='<label>'+tr('Stasjon','Station')+'<select id="analyticsStation">'+[...all].map(([k])=>'<option value="'+esc(k)+'" '+(station===k?'selected':'')+'>'+esc(stationName(k))+'</option>').join('')+'</select></label>';
   const x=cur.hyrox.filter(v=>v.station===station),y=prev.hyrox.filter(v=>v.station===station);
   const scope=v=>[v.meters==null?null:n(v.meters,2)+' m',v.reps==null?null:n(v.reps,0)+' reps',v.kg==null?null:n(v.kg)+' kg '+(v.basis==='per_hand'?tr('per hånd','per hand'):v.basis==='total'?tr('totalt','total'):tr('(ukjent grunnlag)','(unknown basis)'))].filter(Boolean).join(' · ')||'–';
   const comparable=groups(x.filter(v=>v.comparable));if(!comparable.has(stationGroup))stationGroup=comparable.keys().next().value||'';
   const compareChoice=comparable.size?'<label>'+tr('Sammenlignbar belastning','Comparable load')+'<select id="analyticsStationGroup">'+[...comparable].map(([k,v])=>'<option value="'+esc(k)+'" '+(k===stationGroup?'selected':'')+'>'+esc(scope(v[0]))+'</option>').join('')+'</select></label>'+plot(daily(comparable.get(stationGroup),v=>min(v.map(p=>p.seconds))),tr('Beste tid per dato','Best time by date'),clock):'';
   body=section(tr('Stasjonsresultater','Station results'),all.size?choose+table([tr('Dato','Date'),tr('Faktisk resultat','Actual result'),tr('Tid','Time')],x.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(v=>[v.date,scope(v),clock(v.seconds)])):'<p class="empty">'+empty+'</p>')+section(tr('Sammenlignbare beste tider','Comparable best times'),table([tr('Faktisk belastning/distanse','Actual load/distance'),tr('Beste tid','Best time'),tr('Forrige periode','Previous period')],[...groups(x.filter(v=>v.comparable))].map(([k,v])=>[scope(v[0]),clock(min(v.map(p=>p.seconds))),clock(min(y.filter(p=>p.comparable&&p.key===k).map(p=>p.seconds)))]))+compareChoice)+note('Sammenlignes kun ved lik registrert distanse, reps, kg og vektgrunnlag. Ukjente verdier gir ingen belastningssammenligning.','Comparisons require identical recorded distance, reps, kg and load basis. Unknown values prevent load comparisons.')+raceCard();
  }
  const tabs=[['overview',tr('Oversikt','Overview')],['run',tr('Løping','Running')],['strength',tr('Styrke','Strength')],['hyrox','HYROX'],['records',tr('Rekorder','Records')],['goals',tr('Mål','Goals')]];
  host.innerHTML='<div class="card analytics-card"><h2 class="heading">'+tr('Prestasjonsanalyse','Performance analytics')+' · Performance Insights</h2><div class="analytics-tabs" role="group" aria-label="'+tr('Analysekategori','Analytics category')+'">'+tabs.map(([k,v])=>'<button type="button" data-analytics-tab="'+k+'" aria-pressed="'+(active===k)+'">'+v+'</button>').join('')+'</div><label>'+tr('Periode','Period')+'<select id="analyticsPeriod">'+periods.map(v=>'<option value="'+v+'" '+(v===days?'selected':'')+'>'+v+' '+tr('dager','days')+'</option>').join('')+'</select></label><p class="note">'+a.range.current.start+' – '+a.range.current.end+'<br>'+tr('Forrige periode','Previous period')+': '+a.range.previous.start+' – '+a.range.previous.end+'</p>'+note('Kun lagrede, fullførte økter. Pågående økter, planer og hoppede sett er utelatt. «–» betyr manglende data.','Only saved, completed sessions. Pending sessions, plans and skipped sets are excluded. “–” means missing data.')+'</div>'+body;
  const rerender=id=>{render(source,lang);host.querySelector(id)?.focus({preventScroll:true})};
  host.querySelectorAll('[data-analytics-tab]').forEach(b=>b.onclick=()=>{if(active==='goals'&&b.dataset.analyticsTab!=='goals'&&!closeGoalEditor())return;active=b.dataset.analyticsTab;rerender('[data-analytics-tab="'+active+'"]')});
  host.querySelector('#analyticsPeriod').onchange=e=>{days=Number(e.target.value);rerender('#analyticsPeriod')};
  const ex=host.querySelector('#analyticsExercise');if(ex)ex.onchange=e=>{exercise=e.target.value;rerender('#analyticsExercise')};
  const group=host.querySelector('#analyticsStationGroup');if(group)group.onchange=e=>{stationGroup=e.target.value;rerender('#analyticsStationGroup')};
  const st=host.querySelector('#analyticsStation');if(st)st.onchange=e=>{station=e.target.value;rerender('#analyticsStation')};
  if(active==='records'){const filter=host.querySelector('#analyticsRecordFilter');if(filter)filter.onchange=e=>{recordFilter=e.target.value;rerender('#analyticsRecordFilter')};}
  if(active==='hyrox'){const div=host.querySelector('#insightsRaceDivision');if(div)div.onchange=e=>{raceDivision=e.target.value;rerender('#insightsRaceDivision')};}
  host.onclick=null;
  if(active==='goals'&&!a.goalsError){
   const begin=g=>{goalEditor=g?{...g,target:['run','race'].includes(g.kind)?fullClock(g.target):String(g.target),deadline:g.deadline||''}:{id:null,title:'',kind:'run',key:1000,target:'',created:today,deadline:''};rerender('#insightsGoalTitle')};
   const save=model=>{if(typeof savePerformanceGoals!=='function')return null;try{validateGoals(model);return savePerformanceGoals(model)}catch(e){return null}};
   host.onclick=e=>{const button=e.target.closest('button');if(!button)return;
    if(button.hasAttribute('data-insights-goal-new')){begin(null);return;}
    if(button.hasAttribute('data-insights-goal-cancel')){goalEditor=null;rerender('[data-insights-goal-new]');return;}
    const edit=button.dataset.insightsGoalEdit,remove=button.dataset.insightsGoalDelete;
    if(edit!==undefined){const found=goalsModel(source).items.find(g=>g.id===edit);if(found&&closeGoalEditor())begin(found);}
    if(remove!==undefined&&confirm(tr('Slett dette prestasjonsmålet? Treningsdata endres ikke.','Delete this performance goal? Training data is unchanged.'))&&closeGoalEditor()){const model={version:1,items:goalsModel(source).items.filter(g=>g.id!==remove)},next=save(model);if(next)render(next,lang);else render(source,lang);}
   };
   if(goalEditor){
    const form=host.querySelector('#insightsGoalForm'),title=host.querySelector('#insightsGoalTitle'),kind=host.querySelector('#insightsGoalKind'),key=host.querySelector('#insightsGoalKey'),target=host.querySelector('#insightsGoalTarget'),deadline=host.querySelector('#insightsGoalDeadline'),msg=host.querySelector('#insightsGoalMessage');
    title.oninput=()=>{goalEditor.title=title.value};target.oninput=()=>{goalEditor.target=target.value};deadline.onchange=deadline.oninput=()=>{goalEditor.deadline=deadline.value};
    if(key)key.onchange=()=>{goalEditor.key=goalEditor.kind==='run'?Number(key.value):key.value};
    kind.onchange=()=>{goalEditor.kind=kind.value;goalEditor.key=goalOptions(kind.value)[0]?.key??null;goalEditor.target='';rerender('#insightsGoalKind')};
    form.onsubmit=e=>{e.preventDefault();const g=goalEditor,raw=target.value.trim(),parsed=['run','race'].includes(g.kind)?parseGoalTime(raw):/^\d+(?:[.,]\d+)?$/.test(raw)?Number(raw.replace(',','.')):null;
     // UI value is the source at submit; native select may have defaulted to its first option.
     const selected=g.kind==='weekly'?null:g.kind==='run'?Number(key?.value):key?.value??null;
     const updated={id:g.id||(globalThis.crypto?.randomUUID?.()||'goal-'+Date.now()+'-'+Math.random().toString(36).slice(2)),title:title.value.trim(),kind:g.kind,key:selected,target:parsed,created:g.created,deadline:deadline.value||null};
     const old=goalsModel(source).items,items=g.id?old.map(x=>x.id===g.id?updated:x):[...old,updated],model={version:1,items};
     try{validateGoals(model)}catch(error){msg.textContent=tr('Sjekk målnavn, måling, målverdi og frist.','Check goal name, metric, target and deadline.');return;}
     const next=save(model);if(!next){msg.textContent=tr('Målet kunne ikke lagres. Feltene er beholdt.','Goal could not be saved. Your fields are retained.');return;}
     goalEditor=null;render(next,lang);host.querySelector('[data-insights-goal-new]')?.focus();
    };
   }
  }

 }
 return {ranges,analyze,records,groups,render,goalDirty,closeGoalEditor,parseGoalTime,latestLogs,sessionCategory,weekly,loadSummary,distributions,raceHistory,raceInsights,recordBook,validateGoals,goalsModel,goalProgress,performance,focusInsight};
});
