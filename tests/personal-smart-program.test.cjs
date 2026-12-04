const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const script = readFileSync(join(__dirname, '..', 'index.html'), 'utf8').match(/<script>([\s\S]*)<\/script>/)[1].replace(/init\(\);\s*$/, '');
const MAIN = 'hyrox_performance_hub_v1', DRAFTS = 'hyrox_performance_hub_v4_drafts';
function setup(storage = new Map()) {
  const fields = new Map(), alerts = [], toasts = [], blocked = new Set();let uuid=0;
  const context = vm.createContext({
    structuredClone, crypto: { randomUUID: () => 'test-id-'+(++uuid) },
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => { if (blocked.has(key)) throw Error('Blocked'); storage.set(key, value); },
      removeItem: key => storage.delete(key),
    },
    document: {
      getElementById: id => {
        if (!fields.has(id)) fields.set(id, { value: '', innerHTML: '', textContent: '', style: { setProperty() {} }, disabled: false, classList: { add() {}, remove() {}, contains(){return false} }, scrollIntoView() {}, focus() {}, showModal(){this.open=true}, close(){this.open=false} });
        return fields.get(id);
      }, querySelector: () => null, querySelectorAll: () => [],
    },
    requestAnimationFrame: callback => callback(),
    alert: message => alerts.push(message), confirm: () => true, recordToast: message => toasts.push(message),
  });
  vm.runInContext(script, context);
  const run = code => vm.runInContext(code, context);
  const snapshot = expr => JSON.parse(run(`JSON.stringify(${expr})`));
  run(`
    nav=()=>{};toast=recordToast;renderAll=()=>{};
    renderLogUI=()=>{
      for(const [id,key] of [['logRpe','rpe'],['logDuration','duration'],['logNotes','notes']])document.getElementById(id).value=logState[key];
      logState.items.forEach((item,i)=>item.entries.forEach((entry,j)=>{if(item.hyrox)for(const key of ['meters','seconds','reps','kg','note'])document.getElementById('hr-'+i+'-'+j+'-'+key).value=entry.hyroxInput[key];for(const key of ['value','qty'])document.getElementById('l4-'+i+'-'+j+'-'+key).value=entry[key]}));
    };
  `);
  function create(title = 'Egen styrke', day = 2, mode = 'mixed') {
    run('createWorkout()');
    fields.get('editTitle').value = title; fields.get('editDay').value = String(day);
    fields.get('editLocation').value = 'Treningssenter'; fields.get('editFocus').value = 'Eget fokus'; fields.get('editDesc').value = 'Min beskrivelse';
    context.chosenMode = mode; run('setWorkoutMode(chosenMode);addExercise()');
    const id = snapshot('editing'); run('saveWorkout()'); return id;
  }
  function open(id, date = '2026-11-18') { context.selectedId = id; context.selectedDate = date; run('quickLog(selectedId,selectedDate)'); }
  return { storage, fields, alerts, toasts, blocked, run, snapshot, context, create, open };
}

function backup(a){return a.snapshot('({...data,draftsV4:logDrafts})')}
function validate(a){return a.run('validateBackup({...data,draftsV4:logDrafts})')}
function profile(a,overrides={}){a.context.overrides=overrides;a.run('profile={...blankTrainingProfile(),equipmentPreset:"full",equipment:equipmentForPreset("full"),...overrides}');return a.snapshot('profile')}
function generate(a,overrides={},options={},seed='test-smart'){profile(a,overrides);a.context.options={name:'Mitt program',length:6,startDate:'2026-12-28',...options};a.context.seed=seed;return a.snapshot('generateSmartProgram(profile,options,seed)')}
function proposal(a,overrides={},options={}){const result=generate(a,overrides,options);a.context.result=result;a.run('programDraft=result.program;smartDraft={programId:programDraft.id,workouts:result.workouts,profile:result.profile,options,saveProfile:false,setGoal:false,goalText:"Mitt program"};programWeekIndex=0');return result}
function validResult(a,result){a.context.result=result;return a.run('validateBackup({...data,workouts:[...data.workouts,...result.workouts],programs:[...(data.programs||[]),result.program],draftsV4:logDrafts})')}

// Available weekdays are an upper bound; only the requested number becomes scheduled.
const availableWeekdays=[1,2,3,4,5,6,0];
for(let sessions=2;sessions<=7;sessions++)for(let count=0;count<=7;count++)test(`profile availability: ${sessions} sessions / ${count} available days`,()=>{
 const a=setup(),p=profile(a,{sessions,days:availableWeekdays.slice(0,count)});
 if(count<sessions){
  assert.throws(()=>a.run('validateTrainingProfile(profile)'),new RegExp(`minst ${sessions}.*valgt ${count}`));
  a.context.options={name:'Too few days',length:6,startDate:'2027-01-04'};
  assert.throws(()=>a.run('generateSmartProgram(profile,options,"unavailable")'),/Velg minst/);
  assert.equal(a.storage.size,0);
 }else{assert.deepEqual(a.snapshot('validateTrainingProfile(profile)'),p);validateProfileBackup(a,p)}
});
function validateProfileBackup(a,p){a.context.p=p;return a.run('validateBackup({...data,trainingProfile:p,draftsV4:logDrafts})')}
function checkSchedule(a,r,available,sessions){
 validResult(a,r);assert.equal(r.workouts.length,sessions);assert.equal(r.program.sessions.length,sessions*r.program.length);
 for(let week=0;week<r.program.length;week++){
  const entries=r.program.sessions.filter(s=>s.week===week),offsets=entries.map(s=>s.day);
  assert.equal(entries.length,sessions);assert.equal(new Set(offsets).size,sessions);
  assert.deepEqual(r.program.weeks[week].restDays,[0,1,2,3,4,5,6].filter(d=>!offsets.includes(d)));
  for(const s of entries){
   a.context.date=r.program.startDate;a.context.offset=week*7+s.day;
   const weekday=a.run('parseDate(programDate(date,offset)).getDay()');
   assert.ok(available.includes(weekday));assert.equal(s.plan.day,weekday);
   assert.equal(r.workouts.find(w=>w.id===s.workoutId).day,weekday);
  }
 }
 assert.deepEqual(r.profile.days,available);assert.deepEqual(r.program.generation.profile.days,available);
}
for(let sessions=2;sessions<=7;sessions++)for(let count=sessions;count<=7;count++)test(`generator schedules exactly ${sessions} of ${count} available weekdays`,()=>{
 const a=setup(),days=availableWeekdays.slice(0,count),r=generate(a,{sessions,days});
 const original=a.snapshot('profile');checkSchedule(a,r,days,sessions);
 assert.deepEqual(a.snapshot('profile'),original);assert.equal(a.storage.size,0);
 assert.deepEqual(a.snapshot('generateSmartProgram(profile,options,seed)'),r);
 if(count===sessions)assert.deepEqual(r.program.sessions.filter(s=>s.week===0).map(s=>s.day),days.map(d=>(d+6)%7).sort((x,y)=>x-y));
});
for(const goal of Object.keys({muscle_gain:1,strength:1,weight_loss:1,endurance:1,hyrox:1,general:1}))for(const experience of ['beginner','some','experienced','very_experienced'])test(`five of seven days balances load: ${goal}/${experience}`,()=>{
 const a=setup(),r=generate(a,{goal,experience,sessions:5,days:availableWeekdays});checkSchedule(a,r,availableWeekdays,5);
 const week=r.program.sessions.filter(s=>s.week===0),moderate=week.filter(s=>s.plan.planning.effort==='moderate');
 assert.ok(moderate.length<=(experience==='beginner'?2:3));
 // Repeated weekly boundaries count as adjacent too.
 for(const s of moderate)for(const prev of moderate)if(s!==prev&&(s.day-prev.day+7)%7===1){
  const muscles=ex=>ex.librarySnapshot?.primaryMuscles||[]; // Warm-up and pauses are not catalog exercises.
  assert.ok(!s.plan.exercises.some(e=>prev.plan.exercises.some(p=>muscles(e).some(m=>muscles(p).includes(m)))));
 }
 if(goal==='hyrox'&&experience!=='beginner')assert.equal(moderate.length,3);
});
for(const startDate of ['2026-12-27','2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02'])test('available days map correctly from program start '+startDate,()=>{
 const a=setup(),days=[0,2,3,5,6],r=generate(a,{sessions:3,days},{startDate});checkSchedule(a,r,days,3);
});
test('all availability subsets choose only available days without mutating inputs',()=>{
 const a=setup();a.run('testRoutines=Array.from({length:7},()=>({effort:"light",entries:[]}))');
 for(let mask=1;mask<128;mask++){
  const days=[0,1,2,3,4,5,6].filter(d=>mask&(1<<d));
  for(let sessions=2;sessions<=days.length;sessions++){
   a.context.available=days;a.context.count=sessions;
   const result=a.snapshot('chooseSmartTrainingOffsets(available,count,"2027-01-04",testRoutines)');
   assert.equal(result.length,sessions);assert.equal(new Set(result).size,sessions);
   assert.ok(result.every(d=>days.includes((d+1)%7)));
   assert.deepEqual(a.snapshot('available'),days);
   assert.deepEqual(a.snapshot('chooseSmartTrainingOffsets([...available].reverse(),count,"2027-01-04",testRoutines)'),result);
  }
 }
});
for(const sessions of [2,3,4,5,6,7])test('rest spacing with all seven days available: '+sessions,()=>{
 const a=setup(),r=generate(a,{sessions,days:availableWeekdays,preferences:['running']}),offsets=r.program.sessions.filter(s=>s.week===0).map(s=>s.day);
 const gaps=offsets.map((d,i)=>(d-offsets[(i+sessions-1)%sessions]+7)%7||7);
 assert.ok(Math.max(...gaps)-Math.min(...gaps)<=1,'rest is spread across the repeating week');
 if(sessions===5){assert.equal(r.program.weeks[0].restDays.length,2);const rest=r.program.weeks[0].restDays;assert.ok(![1,6].includes(Math.abs(rest[0]-rest[1])),'two rest days are separated')}
});
test('changing session count never silently changes the selected availability',()=>{
 const a=setup();a.run('editTrainingProfile()');const initial=a.snapshot('personalEditor.value.days');
 for(const count of [7,2,5]){a.context.count=count;a.run('profileChange("sessions",count)');assert.deepEqual(a.snapshot('personalEditor.value.days'),initial)}
 a.run('personalEditor.value.days=[0,1,2,3,4,5,6];profileChange("sessions",5)');assert.equal(a.snapshot('personalEditor.value.days.length'),7);
});
test('too few days gives clear Norwegian and English errors and keeps unsaved profile and old data',()=>{
 const a=setup();profile(a,{sessions:5,days:[1,2,3,4]});a.run('persist();editTrainingProfile();personalEditor.value=structuredClone(profile)');
 const raw=a.storage.get(MAIN),before=backup(a);
 assert.equal(a.run('submitPersonalEditor()'),false);assert.match(a.alerts.at(-1),/minst 5.*valgt 4/);
 a.run('uiLanguage="en"');assert.equal(a.run('submitPersonalEditor()'),false);assert.match(a.alerts.at(-1),/at least 5.*selected 4/);
 assert.equal(a.storage.get(MAIN),raw);assert.deepEqual(backup(a),before);assert.deepEqual(a.snapshot('personalEditor.value'),a.snapshot('profile'));
});
test('saved exact-day program and started history are unchanged after expanding profile availability',()=>{
 const a=setup();proposal(a,{sessions:5,days:[1,2,3,4,5]});a.run('smartDraft.saveProfile=true;saveProgram();setProgramActive(data.programs[0].id,true);occ=findOccurrence(data.programs[0].sessions[0].id);quickLog(occ.workoutId,occ.date,occ.id);toggleLogEntry(0,0,"done");saveLog("partial")');
 const before=backup(a);profile(a,{sessions:5,days:availableWeekdays});assert.equal(a.run('saveTrainingProfile(profile)'),true);
 const after=backup(a);delete before.trainingProfile;delete after.trainingProfile;assert.deepEqual(after,before);
 const raw=a.storage.get(MAIN),b=setup(new Map(a.storage));assert.equal(b.storage.get(MAIN),raw);assert.deepEqual(backup(b),backup(a));validate(b);
});
test('more available days survive approval, JSON import, restart and storage failures',()=>{
 const a=setup();proposal(a,{sessions:5,days:availableWeekdays});a.run('persist();smartDraft.saveProfile=true');
 const before=backup(a),raw=a.storage.get(MAIN);a.blocked.add(MAIN);assert.equal(a.run('saveProgram()'),false);
 assert.deepEqual(backup(a),before);assert.equal(a.storage.get(MAIN),raw);assert.equal(a.snapshot('smartDraft.profile.days.length'),7);
 a.blocked.clear();assert.equal(a.run('saveProgram()'),true);const expected=backup(a);validate(a);
 const b=setup();b.context.incoming=expected;b.run('storeImportedBackup(incoming,{...data,draftsV4:logDrafts})');
 const c=setup(new Map(b.storage));assert.deepEqual(backup(c),expected);validate(c);
});

test('new installations are neutral while the exact old default catalog remains readable and unmodified',()=>{const a=setup(),fresh=a.snapshot('data');assert.ok(fresh.workouts.every(w=>w.location===''));assert.equal(a.snapshot('legacyDefaultWorkouts[0].location'),'Energihuset Express');assert.equal(a.storage.size,0);a.run('renderHome();renderNutrition();renderSettings()');for(const id of ['personalGoalCard','personalStartCard','nutritionStats','trainingProfileCard'])assert.doesNotMatch(a.fields.get(id).innerHTML,/Copenhagen|København|Men.s Open|Pro-progresjon|grøt|3000/);assert.deepEqual(a.snapshot('data'),fresh)});
test('a legacy stored plan, Pro values, settings and own text survive startup exactly',()=>{const a=setup();const payload=a.snapshot('({...data,workouts:legacyDefaultWorkouts,pro:defaultPro.map(p=>({...p,current:111}))})');const raw=JSON.stringify(payload),storage=new Map([[MAIN,raw]]),b=setup(storage);assert.deepEqual(b.snapshot('data'),payload);assert.equal(b.storage.get(MAIN),raw);b.run('uiLanguage="en"');assert.equal(b.snapshot('displayWorkout(data.workouts[0]).title'),'Intervals');assert.equal(b.snapshot('data.workouts[0].location'),'Energihuset Express');validate(b)});
test('profile can be skipped, created and edited without changing history, programs, nutrition or Pro',()=>{const a=setup();a.run('editTrainingProfile();closePersonalDialog(true)');assert.equal(a.storage.size,0);profile(a);const before=backup(a);assert.equal(a.run('saveTrainingProfile(profile)'),true);a.run('profile.minutes=60;profile.goal="strength"');assert.equal(a.run('saveTrainingProfile(profile)'),true);const after=backup(a);delete after.trainingProfile;assert.deepEqual(after,before);validate(a)});
test('free text goal and focus persist escaped without changing other data and are explicitly removable',()=>{const a=setup();const before=backup(a);a.context.goal={text:'Mitt <img src=x onerror=alert(1)> mål',focus:'Eget fokus Løping',date:'2027-06-01'};assert.equal(a.run('saveTrainingGoal(goal)'),true);a.run('renderPersonalHome();uiLanguage="en";renderPersonalHome()');assert.match(a.fields.get('personalGoalCard').innerHTML,/&lt;img/);assert.ok(!a.fields.get('personalGoalCard').innerHTML.includes('<img'));assert.ok(a.fields.get('personalGoalCard').innerHTML.includes('Eget fokus Løping'));a.context.confirm=()=>false;assert.equal(a.run('removeTrainingGoal()'),false);a.context.confirm=()=>true;assert.equal(a.run('removeTrainingGoal()'),true);assert.deepEqual(backup(a),before)});
for(const kind of ['profile','goal'])test(kind+' save failure retains the form and previous valid storage',()=>{const a=setup();a.run('persist()');const before=a.storage.get(MAIN);a.run(kind==='profile'?'editTrainingProfile();profileChange("goal","hyrox")':'editTrainingGoal();personalGoalChange("text","Keep my goal")');const draft=a.snapshot('personalEditor');a.blocked.add(MAIN);assert.equal(a.run('submitPersonalEditor()'),false);assert.equal(a.storage.get(MAIN),before);assert.deepEqual(a.snapshot('personalEditor'),draft);a.blocked.clear();assert.equal(a.run('submitPersonalEditor()'),true);validate(a)});
for(const [field,value]of [['experience','expert'],['goal','medical'],['sessions',1],['sessions',8],['days',[1,1,3]],['days',[1,2]],['minutes',31],['equipment',['spaceship']],['notes','x'.repeat(1001)],['avoidExerciseIds',['missing']],['avoidMovements',['bad']],['preferences',['all']],['equipmentPreset','bad']])test('invalid profile field rejected: '+field+' '+JSON.stringify(value).slice(0,40),()=>{const a=setup();profile(a);a.context.field=field;a.context.value=value;assert.throws(()=>a.run('validateBackup({...data,trainingProfile:{...profile,[field]:value}})'));assert.equal(a.storage.size,0)});
for(const [field,value]of [['text',''],['text','x'.repeat(501)],['date','2027-02-30'],['focus',42]])test('invalid goal field rejected: '+field+' '+JSON.stringify(value).slice(0,30),()=>{const a=setup();a.context.field=field;a.context.value=value;assert.throws(()=>a.run('validateBackup({...data,trainingGoal:{text:"Goal",date:null,focus:"",[field]:value}})'))});
test('profile and goal drafts block PWA reload and accidental import',async()=>{const a=setup();a.run('editTrainingGoal();personalGoalChange("text","Not saved")');assert.equal(a.snapshot('prepareDataForPwaUpdate().reason'),'forms');a.context.event={target:{files:[{text:async()=>JSON.stringify(a.snapshot('data'))}],value:'selected'}};await a.run('importData(event)');assert.equal(a.snapshot('personalEditor.value.text'),'Not saved');assert.equal(a.storage.size,0)});
for(const goal of ['muscle_gain','strength','weight_loss','endurance','hyrox','general'])for(const experience of ['beginner','some','experienced','very_experienced'])for(const sessions of [2,3,4,5,6,7])test(`valid deterministic generator: ${goal}/${experience}/${sessions}`,()=>{const a=setup(),days=[1,2,3,4,5,6,0].slice(0,sessions),result=generate(a,{goal,experience,sessions,days});validResult(a,result);const again=a.snapshot('generateSmartProgram(profile,options,seed)');assert.deepEqual(again,result);assert.equal(result.program.sessions.length,sessions*6);assert.equal(result.workouts.length,sessions);assert.equal(new Set(result.program.sessions.map(s=>s.id)).size,sessions*6);assert.equal(result.program.active,false);assert.equal(a.storage.size,0);assert.ok(result.program.sessions.every(s=>days.includes(a.run(`parseDate(${JSON.stringify(result.program.startDate)}&&programDate(${JSON.stringify(result.program.startDate)},${s.week*7+s.day})).getDay()`))));assert.ok(result.program.sessions.every(s=>s.plan.planning.minutes<=45));assert.ok(result.program.sessions.every(s=>s.plan.exercises.every(e=>e.hyrox?.plan.kg==null&&(!e.intervalPlan||e.intervalPlan.speedKmh===null))));if(sessions>=6)assert.ok(result.program.sessions.filter(s=>s.week===0&&s.plan.planning.effort==='light').length>=3)});
for(const equipmentPreset of ['full','limited','home','bodyweight'])for(const minutes of [30,45,60,75,90])test('equipment/time constraints: '+equipmentPreset+'/'+minutes,()=>{const a=setup();a.context.preset=equipmentPreset;const equipment=a.snapshot('equipmentForPreset(preset)'),result=generate(a,{equipmentPreset,equipment,minutes,sessions:7,days:[0,1,2,3,4,5,6]});validResult(a,result);for(const s of result.program.sessions){assert.ok(s.plan.planning.minutes<=minutes);for(const ex of s.plan.exercises)if(ex.libraryId){const entry=a.snapshot(`libraryById(${JSON.stringify(ex.libraryId)})`);assert.ok(entry.equipment.every(k=>k==='bodyweight'||equipment.includes(k)))}}if(equipmentPreset==='bodyweight')assert.ok(result.warnings.length)});
for(const length of [6,8,12])test(length+' weeks have exact calendar bounds, rest days and lighter recovery weeks',()=>{const a=setup(),r=generate(a,{}, {length,startDate:'2027-03-26'});validResult(a,r);assert.equal(r.program.weeks.length,length);for(const s of r.program.sessions)assert.ok(s.week>=0&&s.week<length&&s.day>=0&&s.day<7);assert.equal(r.program.weeks[3].recovery,true);assert.ok(r.program.sessions.filter(s=>s.week===3).every(s=>s.plan.planning.effort==='light'));assert.equal(r.program.weeks[0].restDays.length,4)});
test('structured preferences and exclusions are respected and unavailable preferences are explained',()=>{const a=setup(),r=generate(a,{avoidExerciseIds:['strength.bench_press'],avoidMovements:['horizontal_push'],preferredExerciseIds:['strength.front_squat'],experience:'beginner'});assert.ok(r.program.sessions.every(s=>s.plan.exercises.every(e=>e.libraryId!=='strength.bench_press')));assert.ok(r.warnings.some(w=>w.includes('foretrukne')));const b=setup(),only=generate(b,{preferences:['running'],goal:'strength'});assert.ok(only.workouts.every(w=>w.mode==='interval'));assert.ok(only.warnings.length)});
test('an impossible exercise/equipment preference fails without allocating templates or changing storage',()=>{const a=setup();profile(a,{equipmentPreset:'bodyweight',equipment:['bodyweight'],preferences:['running']});a.context.options={name:'No match',length:6,startDate:'2026-12-28'};assert.throws(()=>a.run('generateSmartProgram(profile,options,"no-match")'));assert.equal(a.storage.size,0);assert.equal(a.snapshot('data.workouts.length'),4)});
test('progression changes volume conservatively without assigning weights or recording actual results',()=>{const a=setup(),r=generate(a,{goal:'strength',experience:'some'});const first=r.program.sessions.find(s=>s.week===0).plan,later=r.program.sessions.find(s=>s.week===2).plan;assert.notEqual(first.exercises[0].dose,later.exercises[0].dose);assert.ok(first.exercises.every(e=>e.target===''));assert.equal(a.snapshot('data.logs.length'),0);assert.equal(a.snapshot('Object.keys(logDrafts).length'),0)});
test('generation preview and cancellation leave every existing data field and storage key untouched',()=>{const a=setup(),before=backup(a);proposal(a);assert.deepEqual(backup(a),before);a.run('closeProgram()');assert.equal(a.snapshot('smartDraft'),null);assert.deepEqual(backup(a),before);assert.equal(a.storage.size,0)});
test('approval stores only referenced templates and program together, inactive and with no fake logs',()=>{const a=setup(),r=proposal(a),before=a.snapshot('data.workouts');assert.equal(a.run('saveProgram()'),true,a.alerts.join(';'));assert.deepEqual(a.snapshot('data.workouts.slice(0,4)'),before);assert.equal(a.snapshot('data.workouts.length'),4+r.workouts.length);assert.equal(a.snapshot('data.programs[0].active'),false);assert.equal(a.snapshot('data.logs.length'),0);assert.equal(a.snapshot('smartDraft'),null);validate(a)});
test('storage failure during approval is atomic and keeps the complete proposal for retry',()=>{const a=setup();a.run('persist()');const before=backup(a),raw=a.storage.get(MAIN);proposal(a);const p=a.snapshot('programDraft'),w=a.snapshot('smartDraft.workouts');a.blocked.add(MAIN);assert.equal(a.run('saveProgram()'),false);assert.deepEqual(backup(a),before);assert.equal(a.storage.get(MAIN),raw);assert.deepEqual(a.snapshot('programDraft'),p);assert.deepEqual(a.snapshot('smartDraft.workouts'),w);a.blocked.clear();assert.equal(a.run('saveProgram()'),true);validate(a)});
test('a new template from the existing builder remains staged until smart approval',()=>{const a=setup();proposal(a);const before=backup(a);a.run('createProgramWorkout();addExercise()');a.fields.get('editTitle').value='Extra staged';a.run('saveWorkout()');assert.deepEqual(backup(a),before);assert.equal(a.snapshot('smartDraft.workouts.at(-1).title'),'Extra staged');assert.ok(a.snapshot('programDraft.sessions.some(s=>s.plan.title==="Extra staged")'));assert.equal(a.run('saveProgram()'),true);validate(a)});
test('discarded suggestions do not leave unused generated templates or retired references',()=>{const a=setup();proposal(a);a.run('programSessionAction(programDraft.sessions[0].id,"remove")');assert.equal(a.run('saveProgram()'),true);assert.ok(a.snapshot('data.programs[0].sessions.every(s=>!s.retired)'));validate(a)});
test('approval cannot overwrite an existing free-text goal without explicit confirmation',()=>{const a=setup();a.run('saveTrainingGoal({text:"Keep my own goal",date:null,focus:"My focus"})');proposal(a);a.run('smartDraft.setGoal=true;smartDraft.goalText="New goal";smartDraft.saveProfile=true');a.context.confirm=()=>false;const raw=a.storage.get(MAIN);assert.equal(a.run('saveProgram()'),false);assert.equal(a.storage.get(MAIN),raw);assert.equal(a.snapshot('data.trainingGoal.text'),'Keep my own goal');a.context.confirm=()=>true;assert.equal(a.run('saveProgram()'),true);assert.equal(a.snapshot('data.trainingGoal.text'),'New goal');assert.ok(a.snapshot('data.trainingProfile'));validate(a)});
test('legacy logs, drafts, nutrition and Pro survive profile, goal and generated program approval',()=>{const a=setup();a.run('document.getElementById("logType").value="upper";document.getElementById("logDate").value="2026-11-18";renderLogFields();toggleLogEntry(0,0,"done");saveLog("partial");data.pro[0].current=123;persist()');const logs=a.snapshot('data.logs'),drafts=a.snapshot('logDrafts'),pro=a.snapshot('data.pro');proposal(a);a.run('smartDraft.saveProfile=true;smartDraft.setGoal=true;saveProgram()');assert.deepEqual(a.snapshot('data.logs'),logs);assert.deepEqual(a.snapshot('logDrafts'),drafts);assert.deepEqual(a.snapshot('data.pro'),pro);validate(a)});
test('approved smart programs retain normal activation, logging, protected started plans and future scopes',()=>{const a=setup();proposal(a);a.run('saveProgram();setProgramActive(data.programs[0].id,true)');const sid=a.snapshot('data.programs[0].sessions[0].id');a.context.sid=sid;a.run('occ=findOccurrence(sid);quickLog(occ.workoutId,occ.date,sid);toggleLogEntry(0,0,"done");saveLog("partial")');const saved=a.snapshot('data.logs[0]');a.run('editProgram(data.programs[0].id);editDraftProgramPlan(sid)');assert.equal(a.snapshot('programPlanEdit'),null);assert.deepEqual(a.snapshot('data.logs[0]'),saved);a.run('editDraftProgramPlan(programDraft.sessions.find(s=>s.week===1).id);editedWorkout().exercises[0].dose="1 × 5";document.getElementById("programPlanScope").value="following";saveProgramPlan();saveProgram()');assert.deepEqual(a.snapshot('data.logs[0]'),saved);assert.equal(a.snapshot('data.programs[0].sessions.find(s=>s.week===1).plan.planning.minutes'),null);validate(a)});
test('profile, goal and approved program round-trip with the old version:1 JSON format and restart',()=>{const a=setup();proposal(a);a.run('smartDraft.saveProfile=true;smartDraft.setGoal=true;saveProgram()');const before=backup(a);validate(a);const b=setup(new Map([[MAIN,JSON.stringify(before)]]));assert.deepEqual(backup(b),before);validate(b);assert.equal(before.version,1)});
test('full-body plans choose a squat when compatible equipment exists instead of silently missing quads',()=>{const a=setup(),r=generate(a,{goal:'muscle_gain',sessions:2,days:[1,4]});assert.ok(r.workouts.every(w=>w.exercises.some(e=>a.snapshot(`libraryById(${JSON.stringify(e.libraryId)}).primaryMuscles`).includes('quads'))));assert.ok(!r.warnings.some(w=>w.includes('lårøvelse')))});
test('generated recovery weeks use the existing reversible recovery mechanism without touching logs',()=>{const a=setup();proposal(a);assert.equal(a.run('saveProgram()'),true);a.run('editProgram(data.programs[0].id);programWeekIndex=3');const originals=a.snapshot('programDraft.weeks[3].recoveryOriginals'),logs=a.snapshot('data.logs');a.run('undoRecoveryWeek();saveProgram()');assert.equal(a.snapshot('data.programs[0].weeks[3].recovery'),false);assert.deepEqual(a.snapshot('data.programs[0].sessions.filter(s=>s.week===3).map(s=>s.plan)'),Object.values(originals));assert.deepEqual(a.snapshot('data.logs'),logs);validate(a)});
test('a smart preview week selector preserves the same draft and staged templates',()=>{const a=setup();proposal(a);const before=a.snapshot('smartDraft');a.run('openProgramWeek(programDraft.id,3)');assert.equal(a.snapshot('programWeekIndex'),3);assert.deepEqual(a.snapshot('smartDraft'),before);assert.equal(a.storage.size,0)});
for(const startDate of ['2026-12-28','2027-03-26','2027-10-29'])test('calendar projection handles year/DST boundary '+startDate,()=>{const old=process.env.TZ;process.env.TZ='Europe/Oslo';try{const a=setup(),r=generate(a,{sessions:7,days:[0,1,2,3,4,5,6]}, {length:12,startDate});validResult(a,r);a.context.start=startDate;assert.equal(a.snapshot('calendarDay(programDate(start,83))-calendarDay(start)'),83)}finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old}});
test('retired Road to Pro navigation does not exist and explicit log reset also preserves legacy Pro records',()=>{const a=setup();assert.ok(!a.snapshot('navItems').some(i=>i[0]==='pro'));a.run('data.pro[0].current=125;persist()');const pro=a.snapshot('data.pro');a.run('resetData()');assert.deepEqual(a.snapshot('data.pro'),pro)});
for(const key of [MAIN,DRAFTS,'hyrox_performance_hub_import_backup','hyrox_performance_hub_import_pending'])test('personal data import failure rolls back safely at '+key,()=>{const a=setup();proposal(a);a.run('smartDraft.saveProfile=true;smartDraft.setGoal=true;saveProgram()');const old=backup(a),incoming=structuredClone(old);incoming.trainingGoal.text='Incoming';a.storage.set(DRAFTS,'{}');a.storage.set('hyrox_performance_hub_import_backup',JSON.stringify(old));const before=new Map(a.storage);a.context.incoming=incoming;a.context.old=old;a.blocked.add(key);assert.throws(()=>a.run('storeImportedBackup(incoming,old)'));for(const k of [MAIN,DRAFTS,'hyrox_performance_hub_import_backup'])assert.equal(a.storage.get(k),before.get(k));assert.deepEqual(backup(a),old)});
test('goal/profile prototype metadata is rejected before import and before any data is replaced',()=>{const a=setup();profile(a);a.context.incoming=backup(a);a.run('incoming.trainingProfile=profile');a.context.payload=JSON.parse('{"__proto__":{"polluted":true}}');a.run('incoming.trainingProfile.metadata=payload');assert.throws(()=>a.run('validateBackup(incoming)'));assert.equal(a.storage.size,0)});
test('a generated program ID collision can never replace an existing differently sourced program',()=>{const a=setup(),r=proposal(a);a.context.old=structuredClone(r.program);a.run('old.sessions=old.sessions.map(s=>({...s,workoutId:"upper",plan:structuredClone(data.workouts.find(w=>w.id==="upper"))}));data.programs=[old];persist()');const before=backup(a),raw=a.storage.get(MAIN);assert.equal(a.run('saveProgram()'),false);assert.deepEqual(backup(a),before);assert.equal(a.storage.get(MAIN),raw)});
test('changing concrete equipment immediately updates the preset control without resetting any other profile field',()=>{const a=setup();a.run('editTrainingProfile();profileChange("equipmentPreset","full");profileChange("notes","Keep note");profileToggle("equipment","sled",false)');assert.equal(a.snapshot('personalEditor.value.equipmentPreset'),'custom');assert.equal(a.fields.get('profile-equipment-preset').value,'custom');assert.equal(a.snapshot('personalEditor.value.notes'),'Keep note')});
test('generation has no dependency on nutrition, Pro values or calorie targets and never changes them',()=>{const a=setup(),r=generate(a,{goal:'weight_loss'});a.run('data.settings.calories=3333;data.pro[0].current=199;data.nutrition=[{date:"2026-12-01",weight:80,kcal:3200,protein:100,note:"Food"}]');const before=backup(a);assert.deepEqual(a.snapshot('generateSmartProgram(profile,options,seed)'),r);assert.deepEqual(backup(a),before)});
test('all six goals respect exact hardware and difficulty even with restrictive presets',()=>{for(const goal of Object.keys({muscle_gain:1,strength:1,weight_loss:1,endurance:1,hyrox:1,general:1}))for(const preset of ['full','limited','home','bodyweight'])for(const experience of ['beginner','very_experienced']){const a=setup();a.context.preset=preset;const equipment=a.snapshot('equipmentForPreset(preset)'),r=generate(a,{goal,experience,equipmentPreset:preset,equipment,sessions:7,days:[0,1,2,3,4,5,6]}, {length:8});validResult(a,r);for(const s of r.program.sessions)for(const e of s.plan.exercises)if(e.libraryId){const meta=a.snapshot(`libraryById(${JSON.stringify(e.libraryId)})`);assert.ok(meta.equipment.every(k=>k==='bodyweight'||equipment.includes(k)),goal+'/'+preset);if(experience==='beginner')assert.equal(meta.difficulty,'Beginner',goal+'/'+preset)}}});
test('adjacent moderate days, including weekly boundaries, do not repeat primary-muscle loading',()=>{for(const goal of ['muscle_gain','strength','weight_loss','endurance','hyrox','general']){const a=setup(),r=generate(a,{goal,experience:'experienced',sessions:7,days:[0,1,2,3,4,5,6]});const week=r.program.sessions.filter(s=>s.week===0);const muscles=s=>new Set(s.plan.exercises.filter(e=>e.libraryId).flatMap(e=>a.snapshot(`libraryById(${JSON.stringify(e.libraryId)}).primaryMuscles`)));for(let i=0;i<week.length;i++){const current=week[i],prev=week[(i+week.length-1)%week.length];if(current.plan.planning.effort==='moderate'&&prev.plan.planning.effort==='moderate'){const before=muscles(prev);assert.ok([...muscles(current)].every(m=>!before.has(m)),goal+' day '+i)}}}});
test('minimal legacy PWA Pro return context safely falls back to Home without touching any data',()=>{const a=setup(),before=backup(a);a.run('nav=id=>globalThis.destination=id;restorePwaLogContext({tab:"pro"})');assert.equal(a.snapshot('destination'),'home');assert.deepEqual(backup(a),before);assert.equal(a.storage.size,0)});
