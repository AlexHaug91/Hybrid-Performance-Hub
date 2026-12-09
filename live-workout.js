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
    if(!workout||isHyroxWorkout(workout))return {ok:false,reason:'HYROX Live kommer i en senere milepæl.'};
    if(logEditingId&&data.logs.find(function(l){return l.id===logEditingId;})?.status==='complete')
      return {ok:false,reason:'En fullført økt kan fortsatt redigeres i vanlig logging.'};
    if(isIntervalWorkout(workout)){
      if(!logState.items.every(function(item){return item.kind==='interval'&&item.entries.length===1&&item.intervalPlan?.basis==='time'&&bounded(item.intervalPlan.seconds,1,43200);}))
        return {ok:false,reason:'Live 1.0 støtter tidsbaserte intervaller. Bruk vanlig logging for distansebaserte drag.'};
      return {ok:true,mode:'interval'};
    }
    if(logState.items.some(function(item){return item.kind==='interval'||item.kind==='hyrox';}))
      return {ok:false,reason:'Blandede intervalløkter støttes foreløpig i vanlig logging.'};
    return {ok:true,mode:'strength'};
  }
  function initial(mode) {
    return {version:VERSION,mode:mode,status:'ready',entryIndex:0,rest:false,
      restSeconds:90,restElapsedMs:0,phaseElapsedMs:0,elapsedMs:0,clockAt:null,
      startedAt:stamp(),updatedAt:stamp()};
  }
  function validLive(s) {
    return s&&s.version===VERSION&&['strength','interval'].includes(s.mode)&&
      ['ready','active','paused','review'].includes(s.status)&&
      Number.isInteger(s.entryIndex)&&s.entryIndex>=0&&s.entryIndex<=10000&&
      typeof s.rest==='boolean'&&Number.isInteger(s.restSeconds)&&s.restSeconds>=0&&s.restSeconds<=600&&
      ['restElapsedMs','phaseElapsedMs','elapsedMs'].every(function(key){return bounded(s[key],0,MAX_SESSION_MS);})&&
      (s.clockAt===null||bounded(s.clockAt,1,9999999999999))&&
      bounded(s.startedAt,1,9999999999999)&&bounded(s.updatedAt,1,9999999999999);
  }
  function validateBackup(v) {
    for(const d of Object.values(v.draftsV4||{})){
      const s=d?.state?.liveWorkout;
      if(s!==undefined&&!validLive(s))throw Error('Ugyldig Live Workout-kladd');
      if(s&&s.entryIndex>(d.state?.items||[]).reduce(function(n,it){return n+(it.entries||[]).length;},0))
        throw Error('Ugyldig Live Workout-posisjon');
    }
  }
  function notice(message) {alertText=message;render();}
  function commit(change) {
    if(!logState||!logKey)return false;
    const before=structuredClone(logState),previous=logDrafts[logKey]?structuredClone(logDrafts[logKey]):null;
    try{change(logState.liveWorkout);if(logState.liveWorkout)logState.liveWorkout.updatedAt=stamp();}
    catch(error){alertText='Live-handlingen kunne ikke utføres: '+error.message;return false;}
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
    const now=stamp(),safeNow=lastTickAt===null?now:Math.min(now,lastTickAt+MAX_IDLE_MS);
    const delta=Math.max(0,safeNow-l.clockAt);
    l.elapsedMs=Math.min(MAX_SESSION_MS,l.elapsedMs+delta);
    if(l.rest)l.restElapsedMs=Math.min(MAX_SESSION_MS,l.restElapsedMs+delta);
    else l.phaseElapsedMs=Math.min(MAX_SESSION_MS,l.phaseElapsedMs+delta);
    l.clockAt=now;
  }
  function pause(reason) {
    const s=activeState();
    if(!s||s.status!=='active')return true;
    const saved=commit(function(l){syncClock(l);l.clockAt=null;l.status='paused';});
    if(saved&&reason)alertText=reason;
    render();
    return saved;
  }
  function resume() {
    if(!isActive())return;
    if(commit(function(l){if(l.status==='review')return;l.clockAt=stamp();l.status='active';}))lastTickAt=stamp();
    opened.add(logKey);
    render();
  }
  function start() {
    const s=activeState();
    if(!s||s.status==='review')return;
    if(s.status==='active')return pause('Økten er pauset.');
    resume();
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
      throw Error('Bruk et gyldig ikke-negativt tall.');
    if(field==='qty'&&p.item.kind==='weight'&&normalized!==''&&!Number.isInteger(Number(normalized)))
      throw Error('Repetisjoner må være et heltall.');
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
  function updateEntry(field,value,index) {
    const s=activeState(),p=flatten()[index];
    if(!p||index!==s?.entryIndex||!['value','qty'].includes(field))return;
    let normalized;
    try{normalized=normalizeEntry(p,field,value);}
    catch(error){notice(error.message);return;}
    if(commit(function(){writeEntry(p,field,normalized);}))render();
  }
  function focusedEdit(s,current) {
    const input=document.activeElement,field=input?.dataset?.liveField;
    if(!field||!dialog.contains(input))return null;
    if(input.validity?.badInput)throw Error('Bruk et gyldig tall.');
    if(field==='restSeconds'){
      const value=Number(input.value);
      if(!Number.isInteger(value)||value<0||value>600)throw Error('Hviletid må være mellom 0 og 600 sekunder.');
      return l=>{l.restSeconds=value;};
    }
    if(!['value','qty'].includes(field)||Number(input.dataset.liveIndex)!==s.entryIndex||s.rest)return null;
    const value=normalizeEntry(current,field,input.value);
    // An untouched field must not discard ordinary logging's raw input.
    if(value===current.entry[field])return null;
    return ()=>writeEntry(current,field,value);
  }
  function preserveFocusedEdit() {
    const s=activeState(),current=flatten()[s?.entryIndex];
    if(!s||!current)return true;
    let edit;
    try{edit=focusedEdit(s,current);}
    catch(error){alertText=error.message;render(true);return false;}
    return !edit||commit(edit);
  }
  function mark(kind) {
    const s=activeState(),list=flatten(),p=list[s?.entryIndex||0];
    if(!p||!['done','skip'].includes(kind))return;
    if(!preserveFocusedEdit())return;
    if(commit(function(l){
      syncClock(l);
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
      // Interval phases are advanced by timer or explicit Next, not by marking completed.
    }))render(true);
  }
  function markReview(index,kind) {
    const p=flatten()[index];
    if(!p||!['done','skip'].includes(kind))return;
    if(commit(function(){p.entry.done=kind==='done';p.entry.skipped=kind==='skip';}))render();
  }
  function next() {
    const s=activeState();
    if(!s)return;
    const total=flatten().length;
    if(!preserveFocusedEdit())return;
    if(commit(function(l){
      syncClock(l);
      if(l.rest){l.rest=false;l.restElapsedMs=0;}
      else if(l.mode==='interval'){
        l.entryIndex=Math.min(total,l.entryIndex+1);l.phaseElapsedMs=0;
        if(l.entryIndex>=total){l.status='review';l.clockAt=null;}
        else if(l.status==='ready')l.status='paused';
      }
    }))render(true);
  }
  function previous() {
    const s=activeState();
    if(!s||s.mode!=='interval')return;
    if(!preserveFocusedEdit())return;
    if(commit(function(l){
      l.entryIndex=Math.max(0,l.entryIndex-1);l.phaseElapsedMs=0;l.rest=false;
      if(l.status==='review')l.status='paused';
    }))render(true);
  }
  function restSeconds(value) {
    const n=Number(value);
    if(!Number.isInteger(n)||n<0||n>600)return notice('Hviletid må være mellom 0 og 600 sekunder.');
    if(commit(function(l){syncClock(l);l.restSeconds=n;}))render();
  }
  function doneWithRest() {
    if(!preserveFocusedEdit())return;
    if(commit(function(l){syncClock(l);l.rest=false;l.restElapsedMs=0;}))render(true);
  }
  function refreshTick() {
    if(!dialog?.open)return;
    const s=activeState(),p=flatten()[s?.entryIndex||0];
    if(!s)return;
    const remaining=s.rest?s.restSeconds*1000-elapsed(s,'restElapsedMs',stamp()):
      s.mode==='interval'&&p?p.item.intervalPlan.seconds*1000-elapsed(s,'phaseElapsedMs',stamp()):null;
    const timer=dialog.querySelector('.live-timer strong');
    if(timer)timer.textContent=remaining===null?formatMs(elapsed(s,'elapsedMs',stamp())):formatMs(Math.max(0,remaining));
  }
  function step(now) {
    const s=activeState();
    if(!dialog?.open||!s||s.status!=='active')return;
    if(document.visibilityState==='hidden'){pause('Økten ble pauset da appen gikk i bakgrunnen.');return;}
    const gap=now-(lastTickAt??now);
    const delta=now-(s.clockAt||now);
    if(gap<0||gap>MAX_IDLE_MS||delta<0){pause('Timeren ble pauset etter et opphold. Kontroller økten og fortsett manuelt.');return;}
    lastTickAt=now;
    const full=flatten(),current=full[s.entryIndex];
    if(!current){pause();return;}
    const phaseDuration=s.mode==='interval' ? current.item.intervalPlan.seconds*1000 :
      s.rest ? s.restSeconds*1000 : null;
    const phaseMs=s.rest?elapsed(s,'restElapsedMs',now):elapsed(s,'phaseElapsedMs',now);
    if(phaseDuration!==null&&phaseMs>=phaseDuration){
      let edit;
      try{edit=focusedEdit(s,current);}
      catch(error){
        if(pause())alertText=error.message+' Timeren er pauset; korriger resultatet og fortsett.';
        render(true);return;
      }
      if(commit(function(l){
        if(edit)edit(l);
        l.elapsedMs=Math.min(MAX_SESSION_MS,l.elapsedMs+delta);
        l.clockAt=now;
        if(l.mode==='interval'){
          l.entryIndex+=1;l.phaseElapsedMs=0;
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
      // A queued click from a replaced phase must not act on its successor.
      if(['done','skip','next','prev','rest'].includes(action)&&Number(el.dataset.liveIndex)!==activeState()?.entryIndex)return;
      if(action==='pause')start();
      else if(action==='close')close();
      else if(action==='done')mark('done');
      else if(action==='skip')mark('skip');
      else if(action==='review-done'||action==='review-skip')markReview(Number(el.dataset.liveIndex),action==='review-done'?'done':'skip');
      else if(action==='next')next();
      else if(action==='prev')previous();
      else if(action==='rest')doneWithRest();
      else if(action==='review')review();
      else if(action==='partial')finish('partial');
      else if(action==='complete')finish('complete');
      else if(action==='log')close();
      if(action==='pause')enableAudio();
    });
    dialog.addEventListener('change',function(event){
      const field=event.target.dataset.liveField;
      if(field==='value'||field==='qty')updateEntry(field,event.target.value,Number(event.target.dataset.liveIndex));
      else if(field==='restSeconds')restSeconds(event.target.value);
    });
    return dialog;
  }
  function close() {
    if(!dialog?.open)return;
    if(!preserveFocusedEdit()||!pause())return;
    if(dialog?.open)dialog.close();
    // The normal logger captures its DOM on the next edit or save. Refresh it
    // from the persisted Live results before returning to that view.
    if(logState)renderLogUI();
    stopTicker();
  }
  function stopTicker() {if(timer!==null){clearInterval(timer);timer=null;}}
  function openFromLog() {
    const eligibility=supported();
    if(!eligibility.ok){alert(eligibility.reason);return false;}
    const other=Object.keys(logDrafts).find(function(key){return key!==logKey&&logDrafts[key]?.state?.liveWorkout?.status!=='review'&&logDrafts[key]?.state?.liveWorkout;});
    if(other){alert('Du har en annen Live-økt lagret i Uferdige økter. Avslutt eller fortsett den først.');return false;}
    if(!validLive(logState.liveWorkout)){
      // Only create a new state when none exists; reject malformed state instead of overwriting it.
      if(logState.liveWorkout){alert('Live-kladden er ugyldig. Åpne vanlig logging for å ta vare på resultatene.');return false;}
      if(!commit(function(){logState.liveWorkout=initial(eligibility.mode);}))return false;
    }else if(logState.liveWorkout.mode!==eligibility.mode){
      alert('Live-modusen stemmer ikke med øktmalen. Bruk vanlig logging.');return false;
    }
    if(logState.liveWorkout.status==='active'&&!opened.has(logKey)){
      // We are reopening a session after a browser restart. Never assume background timer accuracy.
      if(!commit(function(s){s.status='paused';s.clockAt=null;}))return false;
      alertText='Live-økten er gjenopprettet og pauset. Kontroller siste sett eller drag.';
    }
    ensureDialog();dialog.showModal();render();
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
    pause();
    if(commit(function(s){s.status='review';s.clockAt=null;}))render();
  }
  function finish(status) {
    if(!logState)return;
    const s=activeState();
    if(!s)return;
    pause();
    const counts=countLog();
    if(status==='complete'&&!counts.done){
      notice('Marker minst ett sett eller drag som utført før økten fullføres.');return;
    }
    if(status==='complete'&&counts.remaining&&!confirm(counts.remaining+' uregistrerte sett/deler vil bli merket som hoppet over. Fortsette?'))return;
    if(status==='partial'&&!counts.done&&!String(logState.notes||'').trim()){
      notice('Økten er trygt lagret som kladd. Registrer et sett eller skriv en kommentar for å lagre den som pågående i historikken.');
      close();return;
    }
    // Existing saveLog() calls captureLogState(). Refresh its hidden fields first,
    // so old DOM input values can never overwrite results entered in Live view.
    renderLogUI();
    const priorHistory=data.logs.length,priorKey=logKey;
    if(status==='complete'){
      // Existing saveLog will confirm remaining entries; do not make silent changes.
      if(counts.remaining) {
        logState.items.forEach(function(it){it.entries.forEach(function(en){if(!en.done)en.skipped=true;});});
        if(!logDraftPersist()){notice('Lagring feilet. Økten er fortsatt en kladd.');return;}
        renderLogUI();
      }
    }
    saveLog(status);
    if(logKey===priorKey || data.logs.length<priorHistory){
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
    const modeTitle=s.mode==='interval'?'Live intervaller':'Live styrke';
    const currentPhase=s.mode==='interval'&&!ended?p.item.intervalPlan.seconds*1000:null;
    const phaseRemaining=s.rest?s.restSeconds*1000-elapsed(s,'restElapsedMs',now):s.mode==='interval'?currentPhase-elapsed(s,'phaseElapsedMs',now):null;
    const timerText=phaseRemaining!==null?formatMs(Math.max(0,phaseRemaining)):formatMs(elapsed(s,'elapsedMs',now));
    const statusText=s.status==='ready'?'Klar til å starte':s.status==='paused'?'Pauset':ended?'Gjennomgang':s.rest?'Hvile':'Aktiv økt';
    const input=p&&!ended&&!s.rest?'<div class="live-inputs">'+
      '<label>Faktisk '+(p.item.kind==='weight'?'vekt (kg)':p.item.kind==='interval'?'fart / distanse':'mengde')+
      '<input data-live-field="value" data-live-index="'+s.entryIndex+'" type="number" step="any" min="0" inputmode="decimal" value="'+esc(p.entry.value)+'"></label>'+
      (p.item.kind==='weight'||p.item.kind==='interval'?'<label>'+(p.item.kind==='weight'?'Repetisjoner':'Tid i minutter')+
      '<input data-live-field="qty" data-live-index="'+s.entryIndex+'" type="number" step="any" min="0" inputmode="decimal" value="'+esc(p.entry.qty)+'"></label>':'')+'</div>':'';
    const reviewRows=ended?'<div class="live-review-list">'+list.map(function(entry,i){
      const status=entry.entry.done?'Utført':entry.entry.skipped?'Hoppet over':'Uregistrert';
      return '<div class="live-review-row"><span>'+esc(entry.item.name)+' · '+(entry.j+1)+'<small>'+status+'</small></span>'+
        '<div><button data-live-action="review-done" data-live-index="'+i+'" aria-label="Marker '+esc(entry.item.name)+' sett '+(entry.j+1)+' utført">✓</button>'+
        '<button data-live-action="review-skip" data-live-index="'+i+'" aria-label="Hopp over '+esc(entry.item.name)+' sett '+(entry.j+1)+'">–</button></div></div>';
    }).join('')+'</div>':'';
    const progress=Math.round(100*(done+skipped)/Math.max(1,total));
    const label=ended?'Oppsummering':s.rest?'Hvilepause':p?.item?.name||'Øvelse';
    const action=s.status==='active'?'Pause':'Start / fortsett';
    const buttons=ended?'<div class="live-actions"><button data-live-action="partial" class="live-secondary">Lagre pågående</button><button data-live-action="complete" class="live-primary">Fullfør økt</button></div>':
      '<div class="live-actions"><button data-live-action="pause" class="live-secondary">'+action+'</button>'+
      (s.rest?'<button data-live-action="rest" data-live-index="'+s.entryIndex+'" class="live-primary">Hopp over hvile</button>':
      '<button data-live-action="done" data-live-index="'+s.entryIndex+'" class="live-primary">✓ Marker utført</button>')+'</div>'+
      (s.mode==='interval'&&!s.rest?'<div class="live-actions"><button data-live-action="prev" data-live-index="'+s.entryIndex+'" class="live-secondary">Forrige del</button><button data-live-action="next" data-live-index="'+s.entryIndex+'" class="live-secondary">Neste del</button></div>':'')+
      '<div class="live-actions">'+(!s.rest?'<button data-live-action="skip" data-live-index="'+s.entryIndex+'" class="live-secondary">Hopp over sett/del</button>':'')+'<button data-live-action="review" class="live-secondary">Avslutt og gjennomgå</button></div>';
    const workout=data.workouts.find(function(w){return w.id===logState.type;});
    const title=logState.programContext?.plan?.title||workout?.title||'Treningsøkt';
    const html='<header class="live-header"><div><div class="live-kicker">● LIVE WORKOUT</div><h2 id="liveTitle">'+esc(title)+'</h2><p>'+esc(modeTitle)+' · '+esc(statusText)+'</p></div><button data-live-action="close" class="live-close" aria-label="Lukk Live-visning">✕</button></header>'+
      '<section class="live-timer"><span>'+(s.rest?'HVILETID':s.mode==='interval'?'GJENSTÅENDE TID':'ØKTTID')+'</span><strong aria-live="off">'+timerText+'</strong><small>'+(s.status==='paused'?'Timer pauset':'Automatisk pause når appen går i bakgrunnen')+'</small></section>'+
      '<div class="live-progress"><div><strong>'+done+' av '+total+' bekreftet</strong><span>'+progress+' %</span></div><div role="progressbar" aria-valuenow="'+progress+'" aria-valuemin="0" aria-valuemax="100" aria-label="Øktfremdrift"><span style="width:'+progress+'%"></span></div></div>'+
      '<section class="live-current"><span class="live-subtitle"> '+(ended?'RESULTAT':s.rest?'NESTE SETT':'AKTUELL DEL '+(s.entryIndex+1)+' AV '+total)+'</span><h3>'+esc(label)+'</h3>'+
      (ended?'<p>'+done+' gjennomført · '+skipped+' hoppet over · '+Math.max(0,total-done-skipped)+' uregistrert.</p>'+reviewRows:
      s.rest?'<p>Hvile mellom sett. Du kan avslutte hvilen når du er klar.</p>':
      '<p>Plan: '+esc(p.item.dose||'Fritt')+(p.item.target?' · '+esc(p.item.target)+' '+esc(p.item.unit||''):'')+'</p>'+input)+
      (s.mode==='strength'&&!ended?'<label class="live-rest-setting">Standard hvile (sekunder)<input data-live-field="restSeconds" type="number" min="0" max="600" step="15" value="'+s.restSeconds+'"></label>':'')+
      '</section>'+buttons+
      '<div class="live-actions"><button data-live-action="close" class="live-link">Tilbake til vanlig logging</button></div>'+
      (alertText?'<p class="live-error" role="alert">'+esc(alertText)+'</p>':'')+
      '<p class="live-foot">Knapper for sett og drag registrerer bare etter bekreftelse. Timeren markerer aldri noe automatisk som gjennomført.</p>';
    const body=dialog.querySelector('#liveBody');
    if(!body)return;
    const focus=document.activeElement,field=focus?.dataset?.liveField;
    if(!force&&document.activeElement&&dialog.contains(document.activeElement)&&field)return;
    body.innerHTML=html;
  }
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')pause('Live-økten ble pauset i bakgrunnen.');else render();});
  window.addEventListener('pagehide',function(){pause();});
  window.HybridLive={openFromLog:openFromLog,openFromToday:openFromToday,openFromPlan:openFromPlan,
    isActive:isActive,validateBackup:validateBackup,formatMs:formatMs,validLive:validLive,
    close:close};
})();
