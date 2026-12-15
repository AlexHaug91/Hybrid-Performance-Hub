# Milestone 17 – Performance Insights 2.0

Implementation candidate, based on published M16 main `de5d94a8ce07d0a3d3d6975aa292d34f89af8975`.
Feature branch: `feature/performance-insights-v2-m17`. PWA release: `insights-20261215-1`.

## Scope and data rules
- Expand Progress with a summary, running, strength, HYROX, personal records and goals. Keep previous period filters (7/30/90/365 days) and existing analytics.
- Weekly trends and session distribution derive from saved completed sessions, deduplicated by log ID. Week buckets use calendar Mondays, with partial weeks marked. Missing measurements are unknown instead of zero.
- Session-RPE load requires both recorded duration and RPE. Display measurement coverage and distinguish unknown values; this is not a physiological recovery score.
- Personal records use all saved history through today, not the chosen period. Use actual confirmed values, exact measured 1/5/10 km distances, exercise identity and weight units, comparable station quantities/load basis, and matching race division/rulebook. Ties are not new records; estimated 1RM is labeled and limited to 1–10 reps.
- Goals for measured running times, exercise weight, HYROX race time and completed sessions in the current calendar week. Optional `performanceGoals.version=1` data is additive. Validate imports and explicit saves; retain the editor on storage failure, and guard navigation and PWA reload while editing. No training records are written by this view.
- Focus suggestions are deterministic, use recorded data only, and distinguish low coverage from actual comparable time trends. No medical/recovery diagnosis, forecast, or implied causal finding.
- HYROX comparison reuses race-mode snapshots and comparison rules. Full simulations require matching actual amounts and measured times; half/custom or unmatched simulations do not imply comparable official results. Official results stay separate from training logs.
- Norwegian and English, responsive layouts, offline shell, previous storage keys, visible app version and root JSON version 1 retained.

## Automated checks (implementation candidate, 2026-12-15)
- `node --test tests/*.test.cjs`: **1,299 / 1,299 passed**, none skipped or failed (25 new Insights tests and 1 new PWA regression).
- `git diff --check`: passed.
- All 22 `tests/browser-*.py` scripts parsed successfully. New `browser-performance-insights.py` covers 320/375/393/430/1280 px, goals and storage failure, reload, language, offline, HYROX, backup and unchanged source data.
- Browser execution was attempted but blocked by missing Chromium executable at `/usr/lib/chromium/chromium`. **No browser pass is claimed.** Run the entire browser suite in a properly provisioned Codex environment before manual approval.
- Standalone Codex Cloud CLI returned authentication HTTP 401; implementation was performed in the available coding workspace instead. Separate Codex quality review is pending.

## Next quality gate
Run the entire Node and Chromium suite on the exact candidate commit. Independently review calculations, boundaries and UI/data integrity; fix and regression-test confirmed defects. Then conduct targeted manual checks (desktop, iPhone Safari and installed PWA):
1. **17A – Overview:** periods, weekly trends, sRPE coverage, classification and honest empty-state handling. Compare to known training log quantities.
2. **17B – Running/strength:** exact distance, weight units, historical records, ties, improvement, no result from skipped/planned/unconfirmed data.
3. **17C – HYROX:** same-class official result and full comparable simulation, unknown splits, no comparisons for half/custom/changed amounts.
4. **17D – Goals:** create/edit/delete all four types, progress, weekly reset by calendar week, invalid inputs, reload and persistence; training history unchanged.
5. **17E – Mobile:** narrow widths, no clipping/overflow; switch language; confirm readable charts and accessible controls; inspect offline reload.
6. **17F – Data integrity / regression:** existing logs, drafts, Live and Race preserved; old/new JSON round trips; failed storage retains unsaved goal inputs; PWA update blocked while editing and previous complete M16 cache retained until new resources ready.

Manual checks are pending. No new PR, merge or deployment is approved at this stage.
