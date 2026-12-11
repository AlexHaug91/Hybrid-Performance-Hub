'use strict';
/*
 * Milestone 13: isolated Live Workout UI/controller.
 * Existing workout builder, logState, logDraftPersist() and saveLog() remain the
 * source of truth. This file does not create an alternate workout history.
 */
(function () {
  const VERSION=1;
  const MAX_IDLE_MS=3000;
  const MAX_SESSION_MS=12*60*60*1000;
  const TICK_MS=250;
  let dialog=null, timer=null, alertText='', lastCheckpoint=0, lastTickAt=null;
  const opened=new Set();

  function esc(value) {
    return String(value===null||value===undefined?'':value).replace(/[&<>"']/g,function(char){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char];
    });
  }
  function text(source) {return typeof t==='function'?t(source):source;}
  function fragment(source) {return typeof uiHTML==='function'?uiHTML(source):source;}
  function message(source,values) {return text(source).replace(/\{(\w+)\}/g,(token,key)=>Object.hasOwn(values,key)?String(values[key]):token);}
  function stamp() {return Date.now();}
  function bounded(value,min,max) {return typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max;}
  function activeState() {return typeof logState!=='undefined'&&logState&&logState.liveWorkout||null;}
  function isActive() {const s=activeState();return !!s&&['ready','active','paused','review'].includes(s.status);}
  function formatMs(value) {
    const total=Math.max(0,Math.floor(value/1000));
    const h=Math.floor(total/3600),m=Math.floor(total%3600/60),s=total%60;
    return (h?String(h)+':':'')+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
  }
  function elapsed(s,field,now) {
    let ms=s[field]||0;
    if(s.status==='active'&&bounded(s.clockAt,1,now+1000))ms+=Math.max(0,now-s.clockAt);
    return Math.max(0,Math.min(MAX_SESSION_MS,ms));
  }
  function flatten() {
    const list=[];
    (logState?.items||[]).forEach(function(item,i){(item.entries||[]).forEach(function(entry,j){
      list.push({item:item,entry:entry,i:i,j:j});
    });});
    return list;
  }
  function supported() {
    if(!logState||!logKey||!logState.items?.length)return {ok:false,reason:'Velg først en økt i vanlig logging.'};
    const workout=data.workouts.find(function(w){return w.id===logState.type;});
    if(!workout)return {ok:false,reason:'Velg først en økt i vanlig logging.'};
    if(logEditingId&&data.logs.find(function(l){return l.id===logEditingId;})?.status==='complete')
      return {ok:false,reason:'En fullført økt kan fortsatt redigeres i vanlig logging.'};
    if(logState.hyroxRounds&&logState.items.every(it=>it.kind==='hyrox'&&it.hyrox&&it.entries.every(e=>e.hyroxInput)))return {ok:true,mode:'hyrox'};
    // The saved/draft snapshot determines the logging mode, not today's template.
    if(logState.items.every(it=>it.kind==='interval')){
      if(!logState.items.every(function(item){return item.kind==='interval'&&item.entries.length===1&&((item.intervalPlan?.basis==='time'&&bounded(item.intervalPlan.seconds,1,43200))||(item.intervalPlan?.basis==='distance'&&bounded(item.intervalPlan.meters,Number.MIN_VALUE,1e9)));}))
        return {ok:false,reason:'Live krever gyldige tids- eller distansebaserte intervalldeler.'};
      return {ok:true,mode:'interval'};
    }
    if(logState.items.some(function(item){return item.kind==='interval'||item.kind==='hyrox';}))
      return {ok:false,reason:'Blandede intervalløkter støttes foreløpig i vanlig logging.'};
    return {ok:true,mode:'strength'};
  }
  function initial(mode) {
    return {version:VERSION,mode:mode,status:'ready',entryIndex:0,rest:false,
      restSeconds:90,restElapsedMs:0,phaseElapsedMs:0,elapsedMs:0,clockAt:null,
      startedAt:stamp(),updatedAt:stamp(),...(mode==='strength'?{}:{background:true,transition:false,transitionMs:0,transitionElapsedMs:0,transitions:{},timings:{}})};
  }
  function validInputs(s) {
    const inputs=s.inputs;if(inputs===undefined)return true;
    return inputs&&typeof inputs==='object'&&!Array.isArray(inputs)&&inputs.entryIndex===s.entryIndex&&
      Object.keys(inputs).length>=2&&Object.keys(inputs).every(key=>key==='entryIndex'||
        ['value','qty','restSeconds'].includes(key)&&typeof inputs[key]==='string'&&inputs[key].length<=32);
  }
  function validPhaseMap(x){return x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length<=10000&&Object.entries(x).every(([k,v])=>/^(0|[1-9]\d*)$/.test(k)&&Number(k)<10000&&bounded(v,0,MAX_SESSION_MS));}
  function validTimingState(s) {
    if(s.background===undefined)return s.mode!=='hyrox'&&!s.transition;
    return s.background===true&&s.mode!=='strength'&&typeof s.transition==='boolean'&&(!s.transition||s.mode==='hyrox')&&bounded(s.transitionMs,0,MAX_SESSION_MS)&&
      bounded(s.transitionElapsedMs??0,0,MAX_SESSION_MS)&&validPhaseMap(s.transitions??{})&&
      s.timings&&typeof s.timings==='object'&&!Array.isArray(s.timings)&&Object.keys(s.timings).length<=10000&&
      Object.entries(s.timings).every(([k,v])=>/^(0|[1-9]\d*)$/.test(k)&&Number(k)<10000&&bounded(v,0,MAX_SESSION_MS));
  }
  function background(s=activeState()){return !!s?.background&&s.mode!=='strength'}
  function timedDuration(p,s){
    if(s.mode==='interval'&&p?.item.intervalPlan?.basis==='time')return p.item.intervalPlan.seconds*1000;
    if(s.mode==='hyrox'&&p?.item.hyrox?.station==='rest'&&bounded(p.item.hyrox.plan.seconds,1,43200))return p.item.hyrox.plan.seconds*1000;
    return null;
  }
  function accumulate(l,delta){
    const add=Math.max(0,Math.min(delta,MAX_SESSION_MS-l.elapsedMs));
    l.elapsedMs+=add;
    if(l.transition){l.transitionMs=Math.min(MAX_SESSION_MS,l.transitionMs+add);l.transitionElapsedMs=Math.min(MAX_SESSION_MS,(l.transitionElapsedMs||0)+add);}
    else if(l.rest)l.restElapsedMs=Math.min(MAX_SESSION_MS,l.restElapsedMs+add);
    else l.phaseElapsedMs=Math.min(MAX_SESSION_MS,l.phaseElapsedMs+add);
    return add;
  }
  function rememberPhase(l){if(background(l))l.timings[l.entryIndex]=l.phaseElapsedMs;}
  function timingSnapshot(){
    const s=activeState();if(!background(s))return null;
    const phases={...s.timings};if(!s.transition&&flatten()[s.entryIndex])phases[s.entryIndex]=s.phaseElapsedMs;
    const transitions={...(s.transitions||{})};if(s.transition)transitions[s.entryIndex]=(transitions[s.entryIndex]||0)+(s.transitionElapsedMs||0);
    return {version:1,mode:s.mode,elapsedMs:s.elapsedMs,transitionMs:s.transitionMs,phases,transitions};
  }
  function validLive(s) {
    return s&&s.version===VERSION&&validInputs(s)&&['strength','interval','hyrox'].includes(s.mode)&&validTimingState(s)&&
      ['ready','active','paused','review'].includes(s.status)&&
      Number.isInteger(s.entryIndex)&&s.entryIndex>=0&&s.entryIndex<=10000&&
      typeof s.rest==='boolean'&&Number.isInteger(s.restSeconds)&&s.restSeconds>=0&&s.restSeconds<=600&&
      ['restElapsedMs','phaseElapsedMs','elapsedMs'].every(function(key){return bounded(s[key],0,MAX_SESSION_MS);})&&
      (s.clockAt===null||bounded(s.clockAt,1,9999999999999))&&
      bounded(s.startedAt,1,9999999999999)&&bounded(s.updatedAt,1,9999999999999);
  }
  function validateBackup(v) {
    for(const log of v.logs||[]){const x=log.liveTiming;if(x===undefined)continue;
      const count=(log.exercises||[]).reduce((n,e)=>n+(e.sets||[]).length,0);
      if(!x||x.version!==1||!['interval','hyrox'].includes(x.mode)||!bounded(x.elapsedMs,0,MAX_SESSION_MS)||!bounded(x.transitionMs,0,x.elapsedMs)||
        !validPhaseMap(x.transitions??{})||Object.entries(x.transitions??{}).some(([k,v])=>Number(k)>=count||v>x.elapsedMs)||!x.phases||typeof x.phases!=='object'||Array.isArray(x.phases)||Object.entries(x.phases).some(([k,v])=>!/^(0|[1-9]\d*)$/.test(k)||Number(k)>=count||!bounded(v,0,x.elapsedMs)))throw Error(text('Ugyldige Live-tider'));
    }
    for(const d of Object.values(v.draftsV4||{})){
      const s=d?.state?.liveWorkout;
      if(s!==undefined&&!validLive(s))throw Error(text('Ugyldig Live Workout-kladd'));
      if(s&&background(s)&&[...Object.keys(s.timings||{}),...Object.keys(s.transitions||{})].some(k=>Number(k)>=(d.state?.items||[]).reduce((n,it)=>n+it.entries.length,0)))throw Error(text('Ugyldig Live Workout-posisjon'));
      if(s&&(s.entryIndex+(s.inputs?1:0))>(d.state?.items||[]).reduce(function(n,it){return n+(it.entries||[]).length;},0))
        throw Error(text('Ugyldig Live Workout-posisjon'));
    }
  }
  function notice(message) {alertText=message;refreshError();}
  function commit(change) {
    if(!logState||!logKey)return false;
    const before=structuredClone(logState),previous=logDrafts[logKey]?structuredClone(logDrafts[logKey]):null;
    try{change(logState.liveWorkout);if(logState.liveWorkout)logState.liveWorkout.updatedAt=stamp();}
    catch(error){logState=before;alertText=text('Live-handlingen kunne ikke utføres: ')+error.message;return false;}
    if(!logDraftPersist()){
      logState=before;
      if(previous)logDrafts[logKey]=previous;else delete logDrafts[logKey];
      alertText='Kunne ikke lagre Live-økten. Endringene er ikke gjennomført. Behold appen åpen.';
      render();
      return false;
    }
    alertText='';lastCheckpoint=stamp();return true;
  }
  function syncClock(l) {
    if(l.status!=='active'||!l.clockAt)return;
    // clockAt tracks accumulated time; lastTickAt tracks ticker continuity.
    // Preserve observed foreground time, but cap any unobserved gap.
    const now=stamp(),safeNow=background(l)?now:lastTickAt===null?now:Math.min(now,lastTickAt+MAX_IDLE_MS);
    const delta=Math.max(0,safeNow-l.clockAt);
    accumulate(l,delta);
    l.clockAt=now;
  }
  function pause(reason) {
    const s=activeState();
    if(!s||s.status!=='active')return true;
    const saved=commit(function(l){syncClock(l);l.clockAt=null;l.status='paused';});
    if(saved&&reason)alertText=reason;
    render(true);
    return saved;
  }
  function pauseInMemory(reason,cap=null) {
    const state=activeState();if(!state||state.status!=='active')return true;
    // Lifecycle safety must not be rolled back by a failed storage write.
    if(cap===null)syncClock(state);else accumulate(state,Math.max(0,Math.min(stamp()-state.clockAt,cap-state.phaseElapsedMs)));state.clockAt=null;state.status='paused';state.updatedAt=stamp();
    const saved=logDraftPersist();
    if(saved){lastCheckpoint=stamp();alertText=reason||'';}
    else alertText=text('Timeren er pauset i minnet, men kladden kunne ikke lagres. Behold appen åpen. Fortsett bare manuelt.');
    render(true);return !!saved;
  }
  function resume() {
    if(!isActive()||document.visibilityState==='hidden')return;
    if(commit(function(l){if(l.status==='review')return;if(l.mode!=='strength'&&!background(l))Object.assign(l,{background:true,transition:false,transitionMs:0,transitionElapsedMs:0,transitions:{},timings:{}});l.clockAt=stamp();l.status='active';}))lastTickAt=stamp();
    opened.add(logKey);
    render(true);
  }
  function start() {
    const s=activeState();
    if(!s||s.status==='review')return;
    if(s.status==='active')return suspend(text('Økten er pauset.'));
    if(preserveFocusedEdit())resume();
  }
  function select(index) {
    const list=flatten();
    if(index<0||index>=list.length)return;
    commit(function(s){s.entryIndex=index;s.phaseElapsedMs=0;s.rest=false;s.restElapsedMs=0;});
    render();
  }
  function normalizeEntry(p,field,value) {
    const normalized=String(value).trim().replace(',','.');
    if(normalized!==''&&(!/^\d+(?:\.\d+)?$/.test(normalized)||Number(normalized)>100000))
      throw Error(text('Bruk et gyldig ikke-negativt tall.'));
    if(field==='qty'&&p.item.kind==='weight'&&normalized!==''&&!Number.isInteger(Number(normalized)))
      throw Error(text('Repetisjoner må være et heltall.'));
    return normalized;
  }
  function writeEntry(p,field,value) {
    p.entry[field]=value;
    // Ordinary interval logging also keeps the raw formatted text. Do not let
    // stale text override a newly edited canonical result when switching views.
    if(p.entry.inputText){
      delete p.entry.inputText[field];
      if(!Object.keys(p.entry.inputText).length)delete p.entry.inputText;
    }
  }
  function inputError(state=activeState()) {
    const p=flatten()[state?.entryIndex];if(!p)return '';
    if(p.item.kind==='hyrox'){
      const x=p.entry.hyroxInput;for(const key of hyroxFields(p.item.hyrox)){
        const raw=x[key];if(raw.trim()==='')continue;
        const n=key==='seconds'?parseClock(raw,'sec',true):positiveNumber(raw,true);
        if(n===null||n>1e9||key==='reps'&&!Number.isInteger(n))return text('Sjekk registrerte verdier.');
      }
    }
    try{for(const [field,raw] of Object.entries(state.inputs||{})){
      if(field==='entryIndex')continue;
      if(field==='restSeconds'){
        if(!/^\d+$/.test(raw)||Number(raw)>600)throw Error(text('Hviletid må være mellom 0 og 600 sekunder.'));
      }else normalizeEntry(p,field,raw);
    }}catch(error){return error.message}return '';
  }
  function refreshError() {
    const el=dialog?.querySelector('.live-error');if(!el)return;
    const value=alertText||inputError();el.textContent=text(value);el.hidden=!value;
  }
  // Input edits are drafts, not completed results. Never replace focused DOM
  // nodes here: blur/change also fires while focus is moving to the next field.
  // On write failure keep the newest text in memory, like ordinary logging.
  function captureInputs(fields,finalizeRest=true) {
    const state=activeState(),p=flatten()[state?.entryIndex];if(!state||!p)return true;
    for(const [field,raw] of Object.entries(fields)){
      if(p.item.kind==='hyrox'&&field.startsWith('hyrox-')){
        const key=field.slice(6);
        if([...hyroxFields(p.item.hyrox),'note'].includes(key)){if(typeof raw!=='string'||raw.length>(key==='note'?12000:32)){notice(text('Feltet er for langt. Behold appen åpen og forkort verdien.'));return false;}p.entry.hyroxInput[key]=raw;}
        continue;
      }
      if(!['value','qty','restSeconds'].includes(field))continue;
      if(typeof raw!=='string'||raw.length>32){setLogSaveState('error','draft');notice(text('Feltet er for langt. Behold appen åpen og forkort verdien.'));return false}
      state.inputs??={entryIndex:state.entryIndex};
      try{
        if(field==='restSeconds'){
          if(!/^\d+$/.test(raw)||Number(raw)>600)throw Error(text('Hviletid må være mellom 0 og 600 sekunder.'));
          if(!finalizeRest){state.inputs[field]=raw;continue}
          state.restSeconds=Number(raw);
        }else{
          const normalized=normalizeEntry(p,field,raw);
          if(normalized!==p.entry[field])writeEntry(p,field,normalized);
        }
        delete state.inputs[field];
      }catch(error){state.inputs[field]=raw}
      if(Object.keys(state.inputs).length===1)delete state.inputs;
    }
    state.updatedAt=stamp();
    const saved=logDraftPersist();
    alertText=saved?'':text('Kunne ikke lagre Live-feltene. De er beholdt i minnet. Ikke lukk appen; prøv igjen.');
    if(saved)lastCheckpoint=stamp();refreshError();return !!saved;
  }
  function currentInputs() {
    const state=activeState(),fields={};if(!state||!dialog?.open)return fields;
    const nodes=[...(dialog.querySelectorAll?.('[data-live-field]')||[])];
    const focused=document.activeElement;
    if(focused?.dataset?.liveField&&dialog.contains(focused)&&!nodes.includes(focused))nodes.push(focused);
    for(const node of nodes){const field=node.dataset.liveField;
      if(field==='restSeconds'||!state.rest&&Number(node.dataset.liveIndex)===state.entryIndex)fields[field]=node.value;
    }return fields;
  }
  function preserveFocusedEdit() {
    if(!captureInputs(currentInputs()))return false;
    const error=inputError();if(error){notice(error);return false}return true;
  }
  function updateEntry(field,value,index) {
    if(!(['value','qty'].includes(field)||field.startsWith('hyrox-'))||index!==activeState()?.entryIndex)return;
    captureInputs({[field]:value});
  }
  function resolveManualInput(entry,field) {
    if(dialog?.open)return;
    const state=activeState(),pending=state?.inputs;
    if(pending&&flatten()[pending.entryIndex]?.entry===entry){
      delete pending[field];if(Object.keys(pending).length===1)delete state.inputs;
    }
  }
  function manualPosition(entry,field) {
    const state=activeState();if(!state||dialog?.open)return null;
    const p=flatten()[state.entryIndex];
    return p?.entry===entry&&['value','qty'].includes(field)?p:null;
  }
  function readManualInput(entry,field,element) {
    const p=manualPosition(entry,field),state=activeState();if(!p)return null;
    const pending=state.inputs,marked=element.dataset?.liveRawField===field;
    if(!marked&&(!pending||pending.entryIndex!==state.entryIndex||!Object.hasOwn(pending,field)))return null;
    if(!marked){
      // A logger redraw of the last valid value is not a user's correction.
      const n=vnum(entry[field]),format=element.dataset?.format;
      const shown=entry.inputText?.[field]??(n===null?'':['duration','pace'].includes(format)?clockText(n*60):format==='meters'?String(cleanNumber(n*1000)):String(entry[field]));
      if(element.value===shown)return {value:entry[field]};
    }
    const raw=element.value;
    try{
      if(raw.length>32)throw Error(text('Feltet er for langt. Behold appen åpen og forkort verdien.'));
      writeEntry(p,field,normalizeEntry(p,field,raw));
      if(state.inputs){delete state.inputs[field];if(Object.keys(state.inputs).length===1)delete state.inputs;}
    }catch(error){
      // Preserve unfinished text separately; never turn '88.' into result 88.
      if(raw.length<=32){state.inputs??={entryIndex:state.entryIndex};state.inputs[field]=raw;}
    }
    return {value:entry[field]};
  }
  function syncManualFields() {
    const host=document.getElementById('logLivePending'),state=activeState();
    const pending=!dialog?.open&&state?.inputs,position=pending?flatten()[pending.entryIndex]:null;
    if(host){
      host.hidden=!position;
      if(position){
        let note=text('Uferdig Live-kladd: Rett eller tøm feltet før du lagrer. Kladdteksten er ikke et registrert resultat.');
        if(Object.hasOwn(pending,'restSeconds'))note+=' '+message('Uferdig hviletid: {value}. Endre hviletiden i Live.',{value:pending.restSeconds});
        if(host.textContent!==note)host.textContent=note;
      }
    }
    if(!position)return;
    for(const field of ['value','qty']){
      if(!Object.hasOwn(pending,field))continue;
      const element=document.getElementById('l4-'+position.i+'-'+position.j+'-'+field);if(!element)continue;
      if(element.type!=='text')element.type='text';element.maxLength=32;
      const mode=field==='qty'&&position.item.kind==='weight'?'numeric':'decimal';
      if(element.getAttribute?.('inputmode')!==mode)element.setAttribute?.('inputmode',mode);
      element.dataset??={};element.dataset.liveRawField=field;
      if(element.value!==pending[field])element.value=pending[field];
      const label=element.closest?.('.field')?.querySelector('label');
      if(label&&position.item.intervalPlan){
        if(field==='qty')label.textContent=text('Tid i minutter');
        else if(position.item.intervalPlan.basis==='distance')label.textContent=text('Faktisk distanse (km)');
        else if(position.item.unit==='min/km')label.textContent=text('Faktisk tempo (desimalminutter/km)');
      }
    }
  }
  function suspend(reason) {
    // Visibility/pagehide do not necessarily blur an iPhone input first.
    const fieldsSaved=captureInputs(currentInputs());
    const paused=pauseInMemory(reason);return fieldsSaved&&paused;
  }
  function mark(kind) {
    const s=activeState(),list=flatten(),p=list[s?.entryIndex||0];
    if(!p||!['done','skip'].includes(kind))return;
    if(s.transition||!preserveFocusedEdit())return;
    if(kind==='done'&&p.item.intervalPlan?.basis==='distance'&&!(vnum(p.entry.value)>0)){notice(text('Bekreft faktisk distanse før du fortsetter.'));return;}
    if(commit(function(l){
      syncClock(l);
      if(kind==='done'&&p.item.kind==='hyrox'&&!p.entry.hyroxInput.seconds.trim()&&l.phaseElapsedMs>0)p.entry.hyroxInput.seconds=clockText(Math.round(l.phaseElapsedMs/1000));
      if(kind==='done'&&p.item.intervalPlan?.basis==='distance'&&!String(p.entry.qty||'').trim()&&l.phaseElapsedMs>0)writeEntry(p,'qty',String(cleanNumber(l.phaseElapsedMs/60000)));
      p.entry.done=kind==='done';p.entry.skipped=kind==='skip';
      if(l.mode==='strength'){
        const next=list.findIndex(function(x,i){return i>l.entryIndex&&!x.entry.done&&!x.entry.skipped;});
        const later=next<0?-1:next;
        l.entryIndex=later<0?list.length:later;
        l.rest=kind==='done'&&later>=0&&l.restSeconds>0;
        l.restElapsedMs=0;l.phaseElapsedMs=0;
        if(l.entryIndex>=list.length){l.status='review';l.clockAt=null;l.rest=false;}
        else if(l.status==='ready')l.status='paused';
      }
      if(l.mode==='hyrox'||p.item.intervalPlan?.basis==='distance'){
        rememberPhase(l);delete l.inputs;l.entryIndex+=1;l.phaseElapsedMs=0;
        if(l.entryIndex>=list.length){l.status='review';l.clockAt=null;l.transition=false;}
        else{
          l.transition=l.mode==='hyrox'&&list[l.entryIndex].item.hyrox.station!=='rest';l.transitionElapsedMs=0;
          if(l.status==='ready')l.status='paused';
        }
      }
      // Time-based interval phases advance by timer or explicit Next, never automatic confirmation.
    }))render(true);
  }
  function markReview(index,kind) {
    const s=activeState(),p=flatten()[index];
    if(s?.status!=='review'||!p||!['done','skip'].includes(kind))return;
    const error=inputError({...s,entryIndex:index,inputs:s.inputs?.entryIndex===index?s.inputs:undefined});
    if(kind==='done'&&error){notice(error);return;}
    if(kind==='done'&&p.item.intervalPlan?.basis==='distance'&&!(vnum(p.entry.value)>0)){notice(text('Bekreft faktisk distanse før du fortsetter.'));return;}
    if(commit(function(l){
      const measured=l.timings?.[index]||0;
      if(kind==='done'&&measured>0){
        if(p.item.kind==='hyrox'&&!p.entry.hyroxInput.seconds.trim())p.entry.hyroxInput.seconds=clockText(Math.round(measured/1000));
        if(p.item.intervalPlan?.basis==='distance'&&!String(p.entry.qty||'').trim())writeEntry(p,'qty',String(cleanNumber(measured/60000)));
      }
      p.entry.done=kind==='done';p.entry.skipped=kind==='skip';
    }))render();
  }
  function editReview(index){
    const s=activeState();if(s?.status!=='review'||!flatten()[index]||!background(s)||!preserveFocusedEdit())return;
    if(commit(function(l){if(l.transition){l.transitions??={};l.transitions[l.entryIndex]=(l.transitions[l.entryIndex]||0)+(l.transitionElapsedMs||0);}l.transition=false;l.transitionElapsedMs=0;l.entryIndex=index;l.phaseElapsedMs=l.timings[index]||0;delete l.inputs;l.rest=false;l.status='paused';l.clockAt=null;}))render(true);
  }
  function startNextStation(){
    const s=activeState();if(!s?.transition||document.visibilityState==='hidden')return;
    if(commit(function(l){syncClock(l);l.transitions??={};l.transitions[l.entryIndex]=(l.transitions[l.entryIndex]||0)+(l.transitionElapsedMs||0);l.transitionElapsedMs=0;l.transition=false;l.phaseElapsedMs=0;l.clockAt=stamp();l.status='active';}))lastTickAt=stamp();
    render(true);
  }
  function next() {
    const s=activeState();
    if(!s)return;
    const total=flatten().length;
    if(!preserveFocusedEdit())return;
    if(commit(function(l){
      syncClock(l);
      if(l.rest){l.rest=false;l.restElapsedMs=0;}
      else if(l.mode==='interval'||l.mode==='hyrox'){
        if(!l.transition)rememberPhase(l);l.transition=false;l.entryIndex=Math.min(total,l.entryIndex+1);l.phaseElapsedMs=0;
        if(l.entryIndex>=total){l.status='review';l.clockAt=null;}
        else if(l.status==='ready')l.status='paused';
      }
    }))render(true);
  }
  function previous() {
    const s=activeState();
    if(!s||!['interval','hyrox'].includes(s.mode))return;
    if(!preserveFocusedEdit())return;
    if(commit(function(l){
      syncClock(l);if(!l.transition)rememberPhase(l);l.entryIndex=Math.max(0,l.entryIndex-1);l.phaseElapsedMs=l.timings?.[l.entryIndex]||0;if(s.mode==='interval'&&timedDuration(flatten()[l.entryIndex],s)!==null)l.phaseElapsedMs=0;l.rest=false;l.transition=false;
      if(l.status==='review')l.status='paused';
    }))render(true);
  }
  function restSeconds(value) {captureInputs({restSeconds:value});}
  function doneWithRest() {
    if(!preserveFocusedEdit())return;
    if(commit(function(l){syncClock(l);l.rest=false;l.restElapsedMs=0;}))render(true);
  }
  function confirmedRunMeters(list){
    const vals=list.filter(p=>p.item.hyrox?.station==='run'&&p.entry.done&&!p.entry.skipped).map(p=>hyroxActual(p.item,p.entry).meters).filter(v=>v!==null);
    return vals.length?vals.reduce((a,b)=>a+b,0):null;
  }
  function roundMs(s,p,list,now){
    if(!p?.item.hyrox?.roundId)return null;
    let ms=0;for(let i=0;i<list.length;i++)if(list[i].item.hyrox.roundId===p.item.hyrox.roundId&&list[i].item.hyrox.station!=='rest'){
      ms+=i===s.entryIndex&&!s.transition?phaseShown(s,now):(s.timings?.[i]||0);
      ms+=(s.transitions?.[i]||0)+(i===s.entryIndex&&s.transition?elapsed(s,'transitionElapsedMs',now):0);
    }return Math.min(ms,MAX_SESSION_MS);
  }
  function phaseShown(s,now){return s.transition?s.phaseElapsedMs:elapsed(s,'phaseElapsedMs',now)}
  function currentTimer(s,p,now){
    if(s.rest)return Math.max(0,s.restSeconds*1000-elapsed(s,'restElapsedMs',now));
    if(background(s)&&s.transition)return elapsed(s,'transitionElapsedMs',now);
    const limit=timedDuration(p,s);if(limit!==null)return Math.max(0,limit-phaseShown(s,now));
    return s.mode==='strength'?elapsed(s,'elapsedMs',now):phaseShown(s,now);
  }
  function refreshTick() {
    if(!dialog?.open)return;
    const s=activeState(),p=flatten()[s?.entryIndex||0];
    if(!s)return;
    const now=stamp(),timer=dialog.querySelector('.live-timer strong');
    if(timer)timer.textContent=formatMs(currentTimer(s,p,now));
    const total=dialog.querySelector('[data-live-total]');if(total)total.textContent=formatMs(elapsed(s,'elapsedMs',now));
    const round=dialog.querySelector('[data-live-round]');if(round)round.textContent=formatMs(roundMs(s,p,flatten(),now)||0);
    window.HybridRace?.liveTick?.(dialog,s,flatten(),now);
  }
  function reconcile(now,force=false){
    const s=activeState();if(!background(s)||s.status!=='active')return true;
    const delta=now-s.clockAt;
    if(!bounded(s.clockAt,1,now)||!Number.isFinite(delta)||delta<0||delta>MAX_SESSION_MS||s.elapsedMs+delta>MAX_SESSION_MS){
      s.status='paused';s.clockAt=null;s.updatedAt=now;logDraftPersist();notice(text('Klokkeavvik. Kontroller tiden og fortsett manuelt.'));render(true);return false;
    }
    const list=flatten(),p=list[s.entryIndex],limit=timedDuration(p,s);
    const boundary=!s.transition&&limit!==null&&s.phaseElapsedMs+delta>=limit;
    if(!force&&!boundary&&now-lastCheckpoint<5000){refreshTick();return true;}
    if(boundary&&inputError(s)){pauseInMemory(text('Timeren er pauset; korriger resultatet og fortsett.'),limit);return false;}
    if(boundary&&dialog?.open&&!preserveFocusedEdit()){pauseInMemory(text('Timeren er pauset; korriger resultatet og fortsett.'),limit);return false;}
    // commit() mutates s before restoring a clone on failure. Keep the original
    // phase limit independently so a rolled-back rest cannot inherit a transition.
    const old=s.entryIndex,pauseCap=s.transition?null:limit;
    const ok=commit(function(l){
      let left=delta;
      while(l.status==='active'&&left>=0){
        const pos=list[l.entryIndex];if(!pos){l.status='review';l.clockAt=null;break;}
        const cap=l.transition?null:timedDuration(pos,l);
        if(cap===null){accumulate(l,left);break;}
        const used=Math.min(left,Math.max(0,cap-l.phaseElapsedMs));accumulate(l,used);left-=used;
        if(l.phaseElapsedMs<cap)break;
        rememberPhase(l);delete l.inputs;l.entryIndex++;l.phaseElapsedMs=0;
        if(l.entryIndex>=list.length){l.status='review';l.clockAt=null;l.transition=false;break;}
        if(l.mode==='hyrox'){l.transition=true;l.transitionElapsedMs=0;}
        if(left===0)break;
      }
      if(l.status==='active')l.clockAt=now;
    });
    if(!ok){pauseInMemory(text('Timeren er pauset fordi kladden ikke kunne lagres.'),pauseCap);return false;}
    if(old!==activeState().entryIndex){if(document.visibilityState!=='hidden')beep();render(true);}
    else refreshTick();
    return true;
  }
  function step(now) {
    const s=activeState();
    if(!dialog?.open||!s||s.status!=='active')return;
    if(background(s)){if(document.visibilityState!=='hidden')reconcile(now);return;}
    if(document.visibilityState==='hidden'){suspend(text('Økten ble pauset da appen gikk i bakgrunnen.'));return;}
    const gap=now-(lastTickAt??now);
    const delta=now-(s.clockAt||now);
    if(gap<0||gap>MAX_IDLE_MS||delta<0){suspend(text('Timeren ble pauset etter et opphold. Kontroller økten og fortsett manuelt.'));return;}
    lastTickAt=now;
    const full=flatten(),current=full[s.entryIndex];
    if(!current){pause();return;}
    const phaseDuration=s.mode==='interval' ? current.item.intervalPlan.seconds*1000 :
      s.rest ? s.restSeconds*1000 : null;
    const phaseMs=s.rest?elapsed(s,'restElapsedMs',now):elapsed(s,'phaseElapsedMs',now);
    if(phaseDuration!==null&&phaseMs>=phaseDuration){
      if(!preserveFocusedEdit()){
        const reason=alertText;if(pause())alertText=reason+' '+text('Timeren er pauset; korriger resultatet og fortsett.');
        render(true);return;
      }
      if(commit(function(l){
        l.elapsedMs=Math.min(MAX_SESSION_MS,l.elapsedMs+delta);
        l.clockAt=now;
        if(l.mode==='interval'){
          delete l.inputs;l.entryIndex+=1;l.phaseElapsedMs=0;
          if(l.entryIndex>=full.length){l.entryIndex=full.length;l.status='review';l.clockAt=null;}
        }else{
          l.rest=false;l.restElapsedMs=0;l.phaseElapsedMs=0;
        }
      })){
        beep();render(true);
      }
    }else if(now-lastCheckpoint>=5000){
      if(commit(function(l){
        l.elapsedMs=Math.min(MAX_SESSION_MS,l.elapsedMs+delta);
        if(l.rest)l.restElapsedMs=Math.min(MAX_SESSION_MS,l.restElapsedMs+delta);
        else l.phaseElapsedMs=Math.min(MAX_SESSION_MS,l.phaseElapsedMs+delta);
        l.clockAt=now;
      }))refreshTick();
    }else refreshTick();
  }
  let audioContext=null;
  function enableAudio() {
    try{const Audio=window.AudioContext||window.webkitAudioContext;if(Audio&&!audioContext)audioContext=new Audio();audioContext?.resume().catch(function(){});}catch(error){}
  }
  function beep() {
    if(!audioContext||audioContext.state!=='running')return;
    try{const osc=audioContext.createOscillator(),gain=audioContext.createGain();
      osc.type='sine';osc.frequency.value=880;gain.gain.value=0.07;
      osc.connect(gain);gain.connect(audioContext.destination);
      osc.start();osc.stop(audioContext.currentTime+0.12);
    }catch(error){}
  }
  function ensureDialog() {
    if(dialog)return dialog;
    dialog=document.createElement('dialog');dialog.id='liveWorkoutDialog';
    dialog.className='live-dialog';dialog.setAttribute('aria-labelledby','liveTitle');
    dialog.innerHTML='<div class="live-body" id="liveBody"></div>';
    document.body.appendChild(dialog);
    dialog.addEventListener('cancel',function(event){event.preventDefault();close();});
    dialog.addEventListener('click',function(event){
      const el=event.target.closest('[data-live-action]');if(!el)return;
      const action=el.dataset.liveAction;
      if(background()&&activeState()?.status==='active'&&!reconcile(stamp(),true))return;
      // A queued click from a replaced phase must not act on its successor.
      if(['done','skip','next','prev','rest','start-next'].includes(action)&&Number(el.dataset.liveIndex)!==activeState()?.entryIndex)return;
      if(action==='pause')start();
      else if(action==='close')close();
      else if(action==='done')mark('done');
      else if(action==='skip')mark('skip');
      else if(action==='review-done'||action==='review-skip')markReview(Number(el.dataset.liveIndex),action==='review-done'?'done':'skip');
      else if(action==='review-edit')editReview(Number(el.dataset.liveIndex));
      else if(action==='start-next')startNextStation();
      else if(action==='next')next();
      else if(action==='prev')previous();
      else if(action==='rest')doneWithRest();
      else if(action==='review')review();
      else if(action==='use-duration'){if(commit(function(l){logState.duration=String(cleanNumber(l.elapsedMs/60000));}))render(true);}
      else if(action==='partial')finish('partial');
      else if(action==='complete')finish('complete');
      else if(action==='log')close();
      if(action==='pause')enableAudio();
    });
    dialog.addEventListener('input',function(event){
      const field=event.target.dataset.liveField;
      if(field==='value'||field==='qty'||field?.startsWith('hyrox-'))updateEntry(field,event.target.value,Number(event.target.dataset.liveIndex));
      else if(field==='restSeconds')captureInputs({restSeconds:event.target.value},false);
    });
    dialog.addEventListener('change',function(event){
      const field=event.target.dataset.liveField;
      if(field==='value'||field==='qty'||field?.startsWith('hyrox-'))updateEntry(field,event.target.value,Number(event.target.dataset.liveIndex));
      else if(field==='restSeconds')restSeconds(event.target.value);
    });
    return dialog;
  }
  function close() {
    if(!dialog?.open)return;
    if(!captureInputs(currentInputs())||!pause())return;
    if(dialog?.open)dialog.close();
    // The normal logger captures its DOM on the next edit or save. Refresh it
    // from the persisted Live results before returning to that view.
    if(logState)renderLogUI();
    stopTicker();
  }
  function stopTicker() {if(timer!==null){clearInterval(timer);timer=null;}}
  function openFromLog() {
    const eligibility=supported();
    if(!eligibility.ok){alert(text(eligibility.reason));return false;}
    const other=Object.keys(logDrafts).find(function(key){return key!==logKey&&logDrafts[key]?.state?.liveWorkout?.status!=='review'&&logDrafts[key]?.state?.liveWorkout;});
    if(other){alert(text('Du har en annen Live-økt lagret i Uferdige økter. Avslutt eller fortsett den først.'));return false;}
    if(!validLive(logState.liveWorkout)){
      // Only create a new state when none exists; reject malformed state instead of overwriting it.
      if(logState.liveWorkout){alert(text('Live-kladden er ugyldig. Åpne vanlig logging for å ta vare på resultatene.'));return false;}
      if(!commit(function(){
        const fresh=initial(eligibility.mode);logState.liveWorkout=fresh;
        if(background(fresh)){
          const list=flatten(),first=list.findIndex(x=>!x.entry.done&&!x.entry.skipped);
          fresh.entryIndex=first<0?list.length:first;
          if(first<0)fresh.status='review';
          const previous=logEditingId&&data.logs.find(x=>x.id===logEditingId)?.liveTiming;
          if(previous?.version===1&&previous.mode===fresh.mode&&bounded(previous.elapsedMs,0,MAX_SESSION_MS)&&bounded(previous.transitionMs,0,previous.elapsedMs)&&validPhaseMap(previous.phases)&&validPhaseMap(previous.transitions??{})){
            fresh.elapsedMs=previous.elapsedMs;fresh.transitionMs=previous.transitionMs;
            fresh.timings={...previous.phases};fresh.transitions={...(previous.transitions||{})};fresh.phaseElapsedMs=fresh.timings[fresh.entryIndex]||0;
          }
        }
      }))return false;
    }else if(logState.liveWorkout.mode!==eligibility.mode){
      alert(text('Live-modusen stemmer ikke med øktmalen. Bruk vanlig logging.'));return false;
    }
    if(logState.liveWorkout.status==='active'&&!opened.has(logKey)&&!background(logState.liveWorkout)){
      // We are reopening a session after a browser restart. Never assume background timer accuracy.
      if(!commit(function(s){s.status='paused';s.clockAt=null;}))return false;
      alertText='Live-økten er gjenopprettet og pauset. Kontroller siste sett eller drag.';
    }
    ensureDialog();dialog.showModal();if(background()&&activeState().status==='active')reconcile(stamp(),true);render(true);
    if(!timer)timer=setInterval(function(){step(stamp());},TICK_MS);
    return true;
  }
  function openFromToday(id) {
    if(!startTodayWorkout(id))return false;
    return openFromLog();
  }
  function openFromPlan(id,date,occurrence) {
    quickLog(id,date,occurrence);
    return openFromLog();
  }
  function review() {
    if(!activeState())return;
    if(!preserveFocusedEdit()||!pause())return;
    if(commit(function(s){if(background(s)&&!s.transition&&flatten()[s.entryIndex])rememberPhase(s);s.status='review';s.clockAt=null;}))render();
  }
  function finish(status) {
    if(!logState)return;
    const s=activeState();
    if(!s)return;
    if(!preserveFocusedEdit()||!pause())return;
    const counts=countLog();
    if(status==='complete'&&!counts.done){
      notice('Marker minst ett sett eller drag som utført før økten fullføres.');return;
    }
    if(status==='complete'&&counts.remaining&&!confirm(message('{count} uregistrerte sett/deler vil bli merket som hoppet over. Fortsette?',{count:counts.remaining})))return;
    if(status==='partial'&&!counts.done&&!String(logState.notes||'').trim()){
      notice('Økten er trygt lagret som kladd. Registrer et sett eller skriv en kommentar for å lagre den som pågående i historikken.');
      close();return;
    }
    // Existing saveLog() calls captureLogState(). Refresh its hidden fields first,
    // so old DOM input values can never overwrite results entered in Live view.
    renderLogUI();
    if(status==='complete'){
      // Existing saveLog will confirm remaining entries; do not make silent changes.
      if(counts.remaining) {
        logState.items.forEach(function(it){it.entries.forEach(function(en){if(!en.done)en.skipped=true;});});
        if(!logDraftPersist()){notice('Lagring feilet. Økten er fortsatt en kladd.');return;}
        renderLogUI();
      }
    }
    const saved=saveLog(status);
    if(!saved||!data.logs.some(record=>record.id===saved.id&&record.status===status)){
      notice('Kontroller lagringsstatus i Logg. Live-kladden er beholdt dersom lagringen feilet.');
      return;
    }
    if(dialog?.open)dialog.close();stopTicker();
  }
  function render(force=false) {
    if(!dialog?.open||!logState)return;
    const s=activeState();if(!s)return;
    const list=flatten(),p=list[s.entryIndex],now=stamp(),ended=s.status==='review'||!p;
    const total=list.length,done=list.filter(function(x){return x.entry.done;}).length;
    const skipped=list.filter(function(x){return x.entry.skipped;}).length;
    const modeTitle=s.mode==='hyrox'?'Live HYROX':s.mode==='interval'?'Live intervaller':'Live styrke';
    const currentPhase=timedDuration(p,s);
    const timerText=formatMs(currentTimer(s,p,now));
    const statusText=s.status==='ready'?'Klar til å starte':s.status==='paused'?'Pauset':ended?'Gjennomgang':s.rest?'Hvile':'Aktiv økt';
    const pending=s.inputs?.entryIndex===s.entryIndex?s.inputs:{};
    const hyroxInput=p?.item.kind==='hyrox'&&!ended&&!s.transition?fragment('<div class="live-inputs">')+hyroxFields(p.item.hyrox).map(k=>{
      const label=k==='meters'?text('Faktisk distanse')+' ('+p.item.hyrox.plan.distanceUnit+')':k==='kg'?text(hyroxLoadLabel(p.item.hyrox)):text(k==='seconds'?'Faktisk tid (min:sek)':'Faktiske repetisjoner');
      return '<label>'+esc(label)+'<input data-live-field="hyrox-'+k+'" data-live-index="'+s.entryIndex+'" inputmode="'+(k==='seconds'?'text':k==='reps'?'numeric':'decimal')+'" maxlength="32" value="'+esc(p.entry.hyroxInput[k])+'"></label>';
    }).join('')+'</div><label class="live-rest-setting">'+esc(text('Kommentar'))+'<input data-live-field="hyrox-note" data-live-index="'+s.entryIndex+'" maxlength="12000" value="'+esc(p.entry.hyroxInput.note)+'"></label>':'';
    const input=hyroxInput||(p&&!ended&&!s.rest&&!s.transition&&p.item.kind!=='hyrox'?fragment('<div class="live-inputs">')+
      fragment('<label>Faktisk ')+text(p.item.kind==='weight'?'vekt (kg)':p.item.intervalPlan?.basis==='distance'?'distanse (km)':p.item.kind==='interval'?'fart / distanse':'mengde')+
      fragment('<input data-live-field="value" data-live-index="')+s.entryIndex+'" type="text" maxlength="32" inputmode="decimal" value="'+esc(pending.value??p.entry.value)+fragment('"></label>')+
      (p.item.kind==='weight'||p.item.kind==='interval'?fragment('<label>')+text(p.item.kind==='weight'?'Repetisjoner':'Tid i minutter')+
      fragment('<input data-live-field="qty" data-live-index="')+s.entryIndex+'" type="text" maxlength="32" inputmode="decimal" value="'+esc(pending.qty??p.entry.qty)+fragment('"></label>'):'')+fragment('</div>'):'');
    const reviewRows=ended?fragment('<div class="live-review-list">')+list.map(function(entry,i){
      const status=entry.entry.done?'Utført':entry.entry.skipped?'Hoppet over':'Uregistrert';
      return fragment('<div class="live-review-row"><span>')+esc(entry.item.kind==='hyrox'?hyroxName(entry.item):typeof displayExerciseName==='function'?displayExerciseName(entry.item):entry.item.name)+' · '+(entry.j+1)+fragment('<small>')+esc(text(status))+fragment('</small></span>')+
        fragment('<div>')+(background(s)?'<button data-live-action="review-edit" data-live-index="'+i+'" aria-label="'+esc(text('Rediger resultat'))+'">'+esc(text('Rediger'))+'</button>':'')+fragment('<button data-live-action="review-done" data-live-index="')+i+'" aria-label="'+esc(message('Marker {name}, sett {set}, som utført',{name:entry.item.kind==='hyrox'?hyroxName(entry.item):typeof displayExerciseName==='function'?displayExerciseName(entry.item):entry.item.name,set:entry.j+1}))+fragment('">✓</button>')+
        fragment('<button data-live-action="review-skip" data-live-index="')+i+'" aria-label="'+esc(message('Hopp over {name}, sett {set}',{name:entry.item.kind==='hyrox'?hyroxName(entry.item):typeof displayExerciseName==='function'?displayExerciseName(entry.item):entry.item.name,set:entry.j+1}))+fragment('">–</button></div></div>');
    }).join('')+fragment('</div>'):'';
    const progress=Math.round(100*(done+skipped)/Math.max(1,total));
    const label=ended?text('Oppsummering'):s.transition?text('Overgang til neste stasjon'):s.rest?text('Hvilepause'):(p?.item.kind==='hyrox'?hyroxName(p.item):typeof displayExerciseName==='function'?displayExerciseName(p?.item):p?.item?.name)||text('Øvelse');
    const action=s.status==='active'?'Pause':'Start / fortsett';
    const buttons=ended?fragment('<div class="live-actions"><button data-live-action="partial" class="live-secondary">Lagre pågående</button><button data-live-action="complete" class="live-primary">Fullfør økt</button></div>'):
      fragment('<div class="live-actions"><button data-live-action="pause" class="live-secondary">')+esc(text(action))+fragment('</button>')+
      (s.transition?fragment('<button data-live-action="start-next" data-live-index="')+s.entryIndex+fragment('" class="live-primary">Start neste stasjon</button>'):s.rest?fragment('<button data-live-action="rest" data-live-index="')+s.entryIndex+fragment('" class="live-primary">Hopp over hvile</button>'):
      fragment('<button data-live-action="done" data-live-index="')+s.entryIndex+fragment('" class="live-primary">')+esc(text(s.mode==='hyrox'||p.item.intervalPlan?.basis==='distance'?'Bekreft resultat (bruk målt tid hvis tom)':'✓ Marker utført'))+fragment('</button>'))+fragment('</div>')+
      (['interval','hyrox'].includes(s.mode)&&!s.rest&&!s.transition?fragment('<div class="live-actions"><button data-live-action="prev" data-live-index="')+s.entryIndex+fragment('" class="live-secondary">Forrige del</button><button data-live-action="next" data-live-index="')+s.entryIndex+fragment('" class="live-secondary">Neste del</button></div>'):'')+
      fragment('<div class="live-actions">')+(!s.rest&&!s.transition?fragment('<button data-live-action="skip" data-live-index="')+s.entryIndex+fragment('" class="live-secondary">Hopp over sett/del</button>'):'')+fragment('<button data-live-action="review" class="live-secondary">Avslutt og gjennomgå</button></div>');
    const workout=data.workouts.find(function(w){return w.id===logState.type;});
    const title=logState.programContext?.plan?.title||(workout&&typeof displayWorkout==='function'?displayWorkout(workout).title:workout?.title)||text('Treningsøkt');
    const nextPos=list[s.transition||s.rest?s.entryIndex:s.entryIndex+1];
    const nextLabel=nextPos?(nextPos.item.kind==='hyrox'?hyroxName(nextPos.item):displayExerciseName(nextPos.item)):'';
    const nextPlan=nextPos?(nextPos.item.kind==='hyrox'?hyroxPlanLabel(nextPos.item):nextPos.item.intervalPlan?intervalPlanLabel(nextPos.item.intervalPlan):nextPos.item.dose||''):'';
    const nextHTML=!ended&&nextPos?'<section class="live-next"><span>'+esc(text('NESTE DEL'))+'</span><strong>'+esc(nextLabel)+'</strong><small>'+esc(nextPlan)+'</small></section>':'';
    const ri=p?.item.hyrox?.roundId?logState.hyroxRounds?.rounds.findIndex(r=>r.id===p.item.hyrox.roundId):-1;
    const roundLabel=ri>=0?text('Runde')+' '+(ri+1)+' / '+logState.hyroxRounds.rounds.length:'';
    const extra=background(s)?'<div class="live-times"><div><small>'+esc(text('ØKTTID'))+'</small><strong data-live-total>'+formatMs(elapsed(s,'elapsedMs',now))+'</strong></div>'+(ri>=0?'<div><small>'+esc(roundLabel)+'</small><strong data-live-round>'+formatMs(roundMs(s,p,list,now)||0)+'</strong></div>':'')+'</div>':'';
    const summary=ended&&background(s)?'<div class="live-times"><div><small>'+esc(text('Målt økttid'))+'</small><strong>'+formatMs(s.elapsedMs)+'</strong></div><div><small>'+esc(text('Overgangstid'))+'</small><strong>'+formatMs(s.transitionMs)+'</strong></div></div>'+
     (s.mode==='hyrox'?'<p>'+esc(text('Bekreftet løpsdistanse'))+': '+(confirmedRunMeters(list)==null?'–':esc(displayNumber(confirmedRunMeters(list)/1000))+' km')+'</p><div class="live-review-list">'+logState.hyroxRounds.rounds.map((r,i)=>'<div class="live-review-row"><span>'+esc(text('Runde'))+' '+(i+1)+'</span><strong>'+formatMs(roundMs(s,list.find(p=>p.item.hyrox.roundId===r.id),list,now)||0)+'</strong></div>').join('')+'</div>':'')+
     '<div class="live-actions"><button data-live-action="use-duration" class="live-secondary">'+esc(text('Bruk målt økttid'))+'</button></div>':'';
    const html=fragment('<header class="live-header"><div><div class="live-kicker">● LIVE WORKOUT</div><h2 id="liveTitle">')+esc(title)+fragment('</h2><p>')+esc(text(modeTitle))+' · '+esc(text(statusText))+fragment('</p></div><button data-live-action="close" class="live-close" aria-label="Lukk Live-visning">✕</button></header>')+
      fragment('<section class="live-timer"><span>')+text(s.transition?'OVERGANGSTID':s.rest?'HVILETID':currentPhase!==null?'GJENSTÅENDE TID':s.mode==='strength'?'ØKTTID':'DELTID')+fragment('</span><strong aria-live="off">')+timerText+fragment('</strong><small>')+text(s.status==='paused'?'Timer pauset':background(s)?'Bakgrunnstid beregnes ved gjenåpning':'Automatisk pause når appen går i bakgrunnen')+fragment('</small></section>')+extra+
      fragment('<div class="live-progress"><div><strong>')+done+text(' av ')+total+fragment(' bekreftet</strong><span>')+progress+fragment(' %</span></div><div role="progressbar" aria-valuenow="')+progress+fragment('" aria-valuemin="0" aria-valuemax="100" aria-label="Øktfremdrift"><span style="width:')+progress+fragment('%"></span></div></div>')+
      fragment('<section class="live-current"><span class="live-subtitle"> ')+(ended?text('RESULTAT'):s.rest?text('NESTE SETT'):message('AKTUELL DEL {index} AV {total}',{index:s.entryIndex+1,total}))+fragment('</span><h3>')+esc(label)+fragment('</h3>')+
      (ended?fragment('<p>')+done+text(' gjennomført · ')+skipped+text(' hoppet over · ')+Math.max(0,total-done-skipped)+fragment(' uregistrert.</p>')+summary+reviewRows:
      s.rest?fragment('<p>Hvile mellom sett. Du kan avslutte hvilen når du er klar.</p>'):
      fragment('<p>Plan: ')+esc(p.item.kind==='hyrox'?hyroxPlanLabel(p.item):p.item.intervalPlan?intervalPlanLabel(p.item.intervalPlan):p.item.dose||text('Fritt'))+(!p.item.intervalPlan&&p.item.target?' · '+esc(p.item.target)+' '+esc(p.item.unit||''):'')+fragment('</p>')+(p.item.kind==='hyrox'&&!s.transition?hyroxPreviousHTML(p.item):'')+input)+
      (s.mode==='strength'&&!ended?fragment('<label class="live-rest-setting">Standard hvile (sekunder)<input data-live-field="restSeconds" type="text" inputmode="numeric" maxlength="32" value="')+esc(pending.restSeconds??s.restSeconds)+fragment('"></label>'):'')+
      fragment('</section>')+nextHTML+(window.HybridRace?.livePanel?.(s,list,now)||'')+buttons+
      fragment('<div class="live-actions"><button data-live-action="close" class="live-link">Tilbake til vanlig logging</button></div>')+
      fragment('<p class="live-error" role="alert" ')+(alertText||inputError()?'':'hidden')+fragment('>')+esc(text(alertText||inputError()))+fragment('</p>')+
      fragment('<p class="live-foot">Knapper for sett og drag registrerer bare etter bekreftelse. Timeren markerer aldri noe automatisk som gjennomført.</p>');
    const body=dialog.querySelector('#liveBody');
    if(!body)return;
    const focus=document.activeElement,field=focus?.dataset?.liveField;
    if(!force&&document.activeElement&&dialog.contains(document.activeElement)&&field)return;
    const oldIndex=focus?.dataset?.liveIndex,oldField=focus?.dataset?.liveField,scroll=dialog.scrollTop;
    const selection=oldField&&typeof focus.selectionStart==='number'?[focus.selectionStart,focus.selectionEnd]:null;
    body.innerHTML=html;dialog.scrollTop=scroll;
    if(oldField&&(oldField==='restSeconds'||Number(oldIndex)===s.entryIndex)){
      const replacement=body.querySelector?.('[data-live-field="'+oldField+'"]');replacement?.focus?.({preventScroll:true});
      if(selection)replacement?.setSelectionRange?.(...selection);
    }
  }
  function backgroundCheckpoint(){
    if(!background())return suspend();
    const saved=captureInputs(currentInputs());
    if(!saved){const s=activeState();pauseInMemory(text('Timeren er pauset fordi kladden ikke kunne lagres.'),s.transition?null:timedDuration(flatten()[s.entryIndex],s));return false;}
    return true;
  }
  document.addEventListener('visibilitychange',function(){
    if(background()){
      if(document.visibilityState==='hidden')backgroundCheckpoint();
      else if(activeState()?.status==='active')reconcile(stamp(),true);
      else if(dialog?.open){captureInputs(currentInputs());render(true);}
      return;
    }
    if(document.visibilityState==='hidden'||activeState()?.status==='active')suspend(text('Live-økten ble pauset i bakgrunnen.'));
    else{if(dialog?.open)captureInputs(currentInputs());render(true);}
  });
  window.addEventListener('pagehide',function(){backgroundCheckpoint();});
  window.addEventListener('beforeunload',function(event){if(dialog?.open&&!backgroundCheckpoint()){event.preventDefault();event.returnValue='';}});
  window.addEventListener('hybrid:languagechange',function(){if(dialog?.open){captureInputs(currentInputs());render(true);}});
  window.HybridLive={openFromLog:openFromLog,openFromToday:openFromToday,openFromPlan:openFromPlan,
    isActive:isActive,hasPendingInputs:()=>!!inputError(),resolveManualInput:resolveManualInput,readManualInput:readManualInput,syncManualFields:syncManualFields,validateBackup:validateBackup,formatMs:formatMs,validLive:validLive,
    close:close,timingSnapshot:timingSnapshot};
  // The core logger renders before this deferred module loads on a fresh page.
  syncManualFields();
})();
