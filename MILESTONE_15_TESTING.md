# Milepæl 15 – Live Workout 2.0

Baseline: published M14 main commit `30ce3df4f05f433b1afc3dc7629b7bf240f82f71`. Feature branch only.
PWA resource version: `live-v2-20261210-2`. Existing visible app version, JSON version 1 and storage keys unchanged.

## Scope and behavior

- HYROX Live uses existing structured round plans, including before/after parts, custom stations, sets and planned round rest. It does not create a parallel training log.
- Current station, planned targets, following part, measured station/round/session time and separate transition time. Confirm actual results explicitly; an empty time may use measured time on confirmation. Start next station explicitly after a transition.
- Intervals support time, distance and mixed plans. Time phases advance without confirming results; distance phases require user action. Distance is manually recorded, not GPS-measured.
- Interval/HYROX running clocks use persisted timestamps. On visibility return or draft reopening they reconcile elapsed time, including across timed boundaries, only as far as the next manual distance/station gate. Manual pause excludes subsequent time. Strength mode retains background pause.
- Clock anomalies (backward clock or time beyond 12 hours) pause for explicit review. Failed persistence pauses in memory, with a warning; unpersisted values cannot be guaranteed after forced shutdown.
- No assumption of results, no automatic completion. Explicit review/partial/complete uses existing log IDs and confirmed results. Optional liveTiming metadata is validated on backup import; old versions remain readable.
- PWA limitation: iOS can suspend JavaScript and audio while locked/backgrounded; this is elapsed-wall-time reconciliation, not guaranteed active background execution or exact sound delivery. Robust native timing is a pre-release goal. Race mode is a separate milestone.

## Automated validation
Full Node suite: 1220/1220 passed (16 new M15 regressions). Targeted Live suite: 90/90 passed. git diff --check and Python syntax check passed.

Run `node --test tests/*.test.cjs`, `git diff --check`, `python -m py_compile tests/browser-live-workout.py`.
New Node regression cases cover mixed phase catch-up, manual gates, paused time, HYROX transition/rest, actual values, reload, invalid input, storage failure, JSON, languages, review and clock anomalies.
Browser regression scenario added to existing browser-live-workout.py at 320/375/393/1280px.
Chromium execution blocked in implementation environment: /usr/bin/chromium launcher exists but /usr/lib/chromium/chromium is absent (exit 127). Browser scripts are **not verified**. Run all browser scripts in an environment with Chromium before publication assessment.

## Manual acceptance after browser QA (PC, physical iPhone Safari, installed PWA)

- [ ] 15A: Existing strength Live launches, pause/resume and rest/skip still work; app switch pauses.
- [ ] 15A: Existing workouts/history/Analytics remain unchanged.
- [ ] 15B: Create HYROX with pre/post parts, two rounds, custom station and multi-set station; Live launches from Today, Plan and Log.
- [ ] 15B: Current and next exercise present correct targets, including during a run.
- [ ] 15B: Actual distance, repetitions, weight, time and note remain editable; planned values are never automatically confirmed.
- [ ] 15C: Confirm station; transition time counts separately; start next station manually.
- [ ] 15C: Planned rest counts down; timed navigation does not mark it done.
- [ ] 15C: Round, session and transition counters display appropriate values.
- [ ] 15D: Mixed interval warmup advances to distance without confirming; distance phase waits for action.
- [ ] 15D: Confirm distance and time; timed recovery and next phase function.
- [ ] 15E: Interval app switch and lock for 15–30 seconds; elapsed time reconciles on return.
- [ ] 15E: Cross multiple timed boundaries during lock; no auto-confirmed results; distance gate is preserved.
- [ ] 15E: HYROX lock during run/station and transition; time reconciles in correct phase.
- [ ] 15E: Manual pause before locking excludes background time.
- [ ] 15F: Reload active interval/HYROX session; draft values, position and measured time restored without double counting.
- [ ] 15F: Invalid in-progress values survive reload and prevent confirmation.
- [ ] 15G: Review edits and explicit confirmation; partial save/reopen and complete without duplicate IDs.
- [ ] 15G: Actual results reach existing history and Analytics; optional backup roundtrip preserves timing.
- [ ] 15H: Norwegian/English labels, layouts on phone and desktop, offline reopening, PWA update guard.

No PR, merge or publication without user approval.

## QA pass on initial M15 commit 64aec6a

- M15-001: Review confirmation validates the selected HYROX row, not just the current row. Invalid repetitions cannot be confirmed.
- M15-002: Round summary includes ongoing transition time when reviewing before starting the next station.
- M15-003: Storage failure during delayed pagehide stops at the known timed-phase boundary rather than crediting excess time to that phase.
- Same-ID partial HYROX reopening and re-saving verified, preserving measured and transition time.
- Codex Cloud authentication returned 401; local Codex failed to initialize (read-only filesystem). This QA is a direct review, not an independent Codex review. Chromium remains unavailable.
- Updated full Node suite: 1224/1224 passed (94/94 Live tests, 20 new M15 regression cases total). Python syntax and git diff --check passed. Browser scenarios also cover mixed time/distance background catch-up, but browser execution is still pending.
