# Milestone 16 – HYROX Race Mode (implementation candidate)

Base: published M15 main `a586ab88a9bd6aecf5fcecc69a224a4c74730ab4`.
Branch: `feature/hyrox-race-mode-m16`. Resource release: `race-20261211-1`.
Visible app version, root JSON version 1 and existing storage keys remain unchanged.

## Scope
- Race dashboard from Overview and Progress; independent dated plans, four HYROX Singles 2026/27 divisions (Women Open, Men Open, Women Pro, Men Pro), eight 1 km runs interleaved with eight stations, official station quantities and load basis.
- A/B/C alternatives with individually editable run/station time goals and Roxzone budget; calculated aggregate vs goal, planned average pace and latest same-division race.
- Race-day start time, countdown, saved equipment checklist and editable warm-up, nutrition and review notes.
- Full, half (same division loads; half quantity), and custom training simulations. Explicit start creates a standalone program-only workout template and resumes via normal log/draft flow. No recurring weekly workout is introduced.
- Existing HYROX Live timing, next exercise and timestamp-based background reconciliation are reused. The race panel shows goal, time budget, measured checkpoint difference and projected finish conditional on the remaining planned targets. Projection becomes unknown for skips, nonconsecutive completion, changed workout or early review, rather than inventing times.
- Official race results entered manually (not live on the race floor); separate from training logs/Analytics, including optional actual splits, Roxzone, penalty and official total. Unknown values stay null. Comparison is restricted to matched divisions; full comparable simulations can be compared against the latest race in the same class. Half/custom results compare against their own plan only.
- Additive optional `raceMode.version=1` data with validation and snapshots. Existing training/draft data remains unchanged by editing race goals. PWA update blocked while Race edits are unsaved. Failed saves retain input. Old backups without Race remain valid.

## Automated checks
- Node: 1,254 tests passed (25 new tests). Includes official quantities, independent strategies, unknown results and penalty, comparison, simulations, projection, UI controller/storage error, existing Live logging, schema and M15 PWA cache compatibility.
- `git diff --check`: passed.
- New `tests/browser-race-mode.py`: Python syntax verified. Attempted Chromium launch failed because `/usr/lib/chromium/chromium` is missing; neither new nor full browser suite is verified in this environment. Complete it in Codex/Codespace before approval.
- Codex Cloud CLI returned HTTP 401; local Codex CLI could not write due to sandbox restrictions; implementation performed in the available coding workspace instead.

## Next quality gate (before PR or publish)
1. In a clean checkout run `node --test tests/*.test.cjs` and every executable `tests/browser-*.py` (20 existing scripts + new Race script). Browser scripts should run from a clone named Hybrid-Performance-Hub; new script can use any folder.
2. On desktop and iPhone Safari / installed PWA: create two plans, change division; verify eight runs/stations, quantities and load basis. Exercise A/B/C independent edits and aggregate times; validate invalid time/date, save/cancel, equipment checklist and reload.
3. Enter complete and partial official results; check penalty and discrepancy, same-division comparison, missing values and no extra training record.
4. Start full, half and custom simulation (include/exclude/change quantities), check correct next part, target and actual separation, current checkpoint/projection, explicit transition, skips and review, pause/lock/background/resume, partial save and resume with unchanged log ID. Check log/Analytics counts once. Confirm no repeating weekly session is introduced.
5. Check full simulation vs same-division race; half/custom or unmatched actual quantities must not imply a like-for-like comparison.
6. Verify Norwegian/English, narrow screens (320, 375, 393 px), desktop, offline loading, old export/import and new JSON roundtrip, simulated storage failure, and retention of existing data/drafts. Existing PWA updates should retain the complete M15 cache until the new shell is ready.

## Limitations
- Training simulation only; a phone must not be used on the official HYROX race floor. Actual official results are entered after the event. Scope is Singles only, not Doubles/Relay/Adaptive.
- iOS may suspend JavaScript and audio; elapsed time is reconstructed on return, but locked-screen audio/native continuous execution cannot be guaranteed in the current PWA. No GPS, Garmin, online official results import, cloud synchronization or native app in this milestone.
- Race form edits are held in memory until explicit save (navigation and PWA-update guards); standard Live draft persistence is reused for simulations. No auto-confirmation of actual quantities. Race result is separate from the training-log reset action.
- Official rulebook reference: HYROX Singles 2026/27 rulebook (division presets). Verify current rules against the event before competing.
