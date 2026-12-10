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
   sessions.push({date:l.date,id:l.id,duration:nonnegative(l.duration)?l.duration:null,rpe:positive(l.rpe)&&l.rpe<=10?l.rpe:null});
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
  const range=ranges(days,today),latest=new Map();
  for(const l of source?.logs||[])if(l&&typeof l.id==='string'&&validDate(l.date)){
   const prior=latest.get(l.id);
   if(!prior||(l.updated??l.created??0)>=(prior.updated??prior.created??0))latest.set(l.id,l);
  }
  const logs=[...latest.values()].filter(l=>l.status==='complete'||l.status==null);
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
 const locale=lang=>lang==='en'?'en-GB':'nb-NO';
 const words=(lang,nb,en)=>lang==='en'?en:nb;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=(n,lang,d=1)=>n===null||!Number.isFinite(n)?'–':n.toLocaleString(locale(lang),{maximumFractionDigits:d});
 const clock=n=>!positive(n)?'–':(Math.floor(Math.round(n)/60)+':'+String(Math.round(n)%60).padStart(2,'0'));
 const named=(p,lang)=>p.snapshot?.name?.nb===p.name?p.snapshot.name[lang==='en'?'en':'nb']||p.name:p.name;
 let active='overview',days=30,exercise='',station='',stationGroup='';
 function render(source,lang='nb'){
  if(typeof document==='undefined')return;
  const host=document.getElementById('performanceAnalytics');if(!host)return;
  const tr=(nb,en)=>words(lang,nb,en),a=analyze(source,days),cur=a.current,prev=a.previous;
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
  let body='';
  const c=cur.summary,p=prev.summary;
  if(active==='overview'){
   body='<div class="analytics-kpis">'+tile(tr('Fullførte økter','Completed sessions'),c.sessions,p.sessions,'',0)+tile(tr('Registrert økttid','Recorded duration'),c.duration,p.duration,tr('min','min'),0)+tile(tr('Gjennomsnittlig RPE','Average RPE'),c.rpe,p.rpe)+ '</div>'+note('Varighet registrert for '+c.durationCount+' av '+c.sessions+' økter, RPE for '+c.rpeCount+'.','Duration recorded for '+c.durationCount+' of '+c.sessions+' sessions, RPE for '+c.rpeCount+'.')+section(tr('Økter per dato','Sessions by date'),plot(daily(cur.sessions,x=>x.length),tr('Økter','Sessions'),v=>n(v,0)));
  }else if(active==='run'){
   const paceFmt=v=>v===0?'0:00':clock(v);
   body='<div class="analytics-kpis">'+tile(tr('Registrert distanse','Recorded distance'),c.meters==null?null:c.meters/1000,p.meters==null?null:p.meters/1000,'km',2)+tile(tr('Gjennomsnittstempo','Average pace'),c.pace,p.pace,'',1,v=>paceFmt(v)+' /km')+tile(tr('Gjennomsnittsfart','Average speed'),c.speed,p.speed,'km/h')+'</div>'+note('Tempo/fart er basert på deler med både faktisk distanse og tid ('+c.matchedCount+'). Pauser er utelatt.','Pace/speed use segments with both actual distance and time ('+c.matchedCount+'). Rest segments are excluded.')+section(tr('Distanse per dato','Distance by date'),plot(daily(cur.runs,x=>sum(x.map(v=>v.meters).filter(positive))),tr('Distanse (km)','Distance (km)'),v=>n(v/1000,2)))+section(tr('Beste registrerte drag','Best recorded segments'),table([tr('Distanse','Distance'),tr('Tid','Time'),tr('Dato','Date'),tr('Forrige periode','Previous period')],[...records(cur.runs)].sort(([a],[b])=>a-b).map(([m,v])=>[m/1000+' km',clock(v.seconds),v.date,clock(records(prev.runs).get(m)?.seconds)]))+note('Kun nøyaktig 1, 5 eller 10 km i ett registrert drag. Ingen ekstrapolering.','Only exact 1, 5 or 10 km in one recorded segment. No extrapolation.'));
  }else if(active==='strength'){
   const all=groups([...cur.strength,...prev.strength]);if(!all.has(exercise))exercise=all.keys().next().value||'';
   const choose='<label>'+tr('Øvelse','Exercise')+'<select id="analyticsExercise">'+[...all].map(([k,v])=>'<option value="'+esc(k)+'" '+(k===exercise?'selected':'')+'>'+esc(named(v[0],lang)+' · '+(v[0].unit==='kg/hånd'?tr('kg/hånd','kg/hand'):v[0].unit==='kg inkl. slede'?tr('kg inkl. slede','kg incl. sled'):v[0].unit))+'</option>').join('')+'</select></label>';
   const x=cur.strength.filter(v=>v.key===exercise),y=prev.strength.filter(v=>v.key===exercise),unit=all.get(exercise)?.[0].unit,unitLabel=unit==='kg/hånd'?tr('kg/hånd','kg/hand'):unit==='kg inkl. slede'?tr('kg inkl. slede','kg incl. sled'):'kg',value=(s,k,fn)=>fn(s.map(v=>v[k]).filter(nonnegative));
   body='<div class="analytics-kpis">'+tile(tr('Registrert volum (kg)','Recorded volume (kg)'),c.volume,p.volume,'kg',0)+tile(tr('Registrerte repetisjoner','Recorded repetitions'),c.reps,p.reps,'',0)+'</div>'+section(tr('Øvelsesanalyse','Exercise analysis'),all.size?choose+'<div class="analytics-kpis">'+tile(tr('Tyngste registrerte belastning','Heaviest recorded load'),value(x,'kg',max),value(y,'kg',max),unitLabel)+tile(tr('Estimert 1RM','Estimated 1RM'),value(x,'estimated',max),value(y,'estimated',max),unitLabel)+tile(tr('Volum','Volume'),value(x,'volume',sum),value(y,'volume',sum),unitLabel,0)+tile(tr('Repetisjoner','Repetitions'),value(x,'reps',sum),value(y,'reps',sum),'',0)+'</div>'+plot(daily(x,v=>unit==='reps'?sum(v.map(p=>p.reps).filter(integer)):max(v.map(p=>p.kg).filter(nonnegative))),unit==='reps'?tr('Reps per dato','Reps by date'):tr('Maks belastning per dato','Max load by date')):'<p class="empty">'+empty+'</p>')+note('Volum = registrert kg × reps. Oversikten summerer bare kg, ikke kg per hånd eller sledevekt. Estimert 1RM: Epley, 1–10 reps (1 rep = faktisk kg). Ikke en målt maksstyrke.','Volume = recorded kg × reps. The summary totals kg only, not per-hand or sled loads. Estimated 1RM: Epley, 1–10 reps (1 rep = actual kg). Not a measured maximum.');
  }else{
   const all=groups([...cur.hyrox,...prev.hyrox],'station');if(!all.has(station))station=all.keys().next().value||'';
   const stationName=k=>stations[k]?.[lang==='en'?1:0]||k;
   const choose='<label>'+tr('Stasjon','Station')+'<select id="analyticsStation">'+[...all].map(([k])=>'<option value="'+esc(k)+'" '+(station===k?'selected':'')+'>'+esc(stationName(k))+'</option>').join('')+'</select></label>';
   const x=cur.hyrox.filter(v=>v.station===station),y=prev.hyrox.filter(v=>v.station===station);
   const scope=v=>[v.meters==null?null:n(v.meters,2)+' m',v.reps==null?null:n(v.reps,0)+' reps',v.kg==null?null:n(v.kg)+' kg '+(v.basis==='per_hand'?tr('per hånd','per hand'):v.basis==='total'?tr('totalt','total'):tr('(ukjent grunnlag)','(unknown basis)'))].filter(Boolean).join(' · ')||'–';
   const comparable=groups(x.filter(v=>v.comparable));if(!comparable.has(stationGroup))stationGroup=comparable.keys().next().value||'';
   const compareChoice=comparable.size?'<label>'+tr('Sammenlignbar belastning','Comparable load')+'<select id="analyticsStationGroup">'+[...comparable].map(([k,v])=>'<option value="'+esc(k)+'" '+(k===stationGroup?'selected':'')+'>'+esc(scope(v[0]))+'</option>').join('')+'</select></label>'+plot(daily(comparable.get(stationGroup),v=>min(v.map(p=>p.seconds))),tr('Beste tid per dato','Best time by date'),clock):'';
   body=section(tr('Stasjonsresultater','Station results'),all.size?choose+table([tr('Dato','Date'),tr('Faktisk resultat','Actual result'),tr('Tid','Time')],x.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(v=>[v.date,scope(v),clock(v.seconds)])):'<p class="empty">'+empty+'</p>')+section(tr('Sammenlignbare beste tider','Comparable best times'),table([tr('Faktisk belastning/distanse','Actual load/distance'),tr('Beste tid','Best time'),tr('Forrige periode','Previous period')],[...groups(x.filter(v=>v.comparable))].map(([k,v])=>[scope(v[0]),clock(min(v.map(p=>p.seconds))),clock(min(y.filter(p=>p.comparable&&p.key===k).map(p=>p.seconds)))]))+compareChoice)+note('Sammenlignes kun ved lik registrert distanse, reps, kg og vektgrunnlag. Ukjente verdier gir ingen belastningssammenligning.','Comparisons require identical recorded distance, reps, kg and load basis. Unknown values prevent load comparisons.');
  }
  const tabs=[['overview',tr('Oversikt','Overview')],['run',tr('Løping','Running')],['strength',tr('Styrke','Strength')],['hyrox','HYROX']];
  host.innerHTML='<div class="card analytics-card"><h2 class="heading">'+tr('Prestasjonsanalyse','Performance analytics')+'</h2><div class="analytics-tabs" role="group" aria-label="'+tr('Analysekategori','Analytics category')+'">'+tabs.map(([k,v])=>'<button type="button" data-analytics-tab="'+k+'" aria-pressed="'+(active===k)+'">'+v+'</button>').join('')+'</div><label>'+tr('Periode','Period')+'<select id="analyticsPeriod">'+periods.map(v=>'<option value="'+v+'" '+(v===days?'selected':'')+'>'+v+' '+tr('dager','days')+'</option>').join('')+'</select></label><p class="note">'+a.range.current.start+' – '+a.range.current.end+'<br>'+tr('Forrige periode','Previous period')+': '+a.range.previous.start+' – '+a.range.previous.end+'</p>'+note('Kun lagrede, fullførte økter. Pågående økter, planer og hoppede sett er utelatt. «–» betyr manglende data.','Only saved, completed sessions. Pending sessions, plans and skipped sets are excluded. “–” means missing data.')+'</div>'+body;
  const rerender=id=>{render(source,lang);host.querySelector(id)?.focus({preventScroll:true})};
  host.querySelectorAll('[data-analytics-tab]').forEach(b=>b.onclick=()=>{active=b.dataset.analyticsTab;rerender('[data-analytics-tab="'+active+'"]')});
  host.querySelector('#analyticsPeriod').onchange=e=>{days=Number(e.target.value);rerender('#analyticsPeriod')};
  const ex=host.querySelector('#analyticsExercise');if(ex)ex.onchange=e=>{exercise=e.target.value;rerender('#analyticsExercise')};
  const group=host.querySelector('#analyticsStationGroup');if(group)group.onchange=e=>{stationGroup=e.target.value;rerender('#analyticsStationGroup')};
  const st=host.querySelector('#analyticsStation');if(st)st.onchange=e=>{station=e.target.value;rerender('#analyticsStation')};
 }
 return {ranges,analyze,records,groups,render};
});
