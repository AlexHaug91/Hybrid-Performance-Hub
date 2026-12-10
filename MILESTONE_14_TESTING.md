# Milepæl 14 – Performance Analytics 1.0

## Scope and data rules
- New read-only analytics in Progresjon: Overview, Running, Strength and HYROX.
- 7/30/90/365 calendar days including today, compared with the same number of immediately preceding days. Local calendar date; no UTC-day shift.
- Only saved completed logs (including legacy records without a status). Partial logs, drafts, plans and skipped/unconfirmed entries are excluded. Latest saved log ID wins. No new storage key, schema, migration or change to log saving.
- Duration and RPE use only recorded valid values; coverage is displayed. Missing measurements are shown as a dash; zero completed sessions is a genuine zero.
- Running distance adds actual running segments, including HYROX running (not counted twice). Pace and speed are weighted by actual distance/time from matched entries. Rest segments are excluded. The best exact 1/5/10 km recorded segments require actual distance and time, distance-based entry or HYROX actual data; not estimated from shorter or timed segments. Legacy distance-only logs do not imply a time.
- Strength: max recorded load, reps and kg × reps volume, plus estimated 1RM (Epley, 1–10 reps; one rep = actual load). Stable library ID or normalized name + recorded unit separates exercises and load conventions. Per-hand/sled weights are not added to the total kg volume, but are displayed per exercise; legacy aggregate weight has no synthetic reps or estimated 1RM.
- HYROX: station results, best comparison and time trend only within matching recorded distances, reps, load and load basis; loaded stations require a recorded load, not the planned load. Custom and strength stations without standardized comparable metrics are not ranked.
- Charts and date tables show recorded points; prior-period values are separate. Existing weight, weekly session and exercise charts remain available under Other progress. Norwegian/English; no network dependency.
- PWA resource release: analytics-20261210-1; ten shell resources. Complete previous Live (nine) and Fuel (seven) releases remain eligible for retention. Visible app version and schema remain unchanged.

## Automated verification
Base: main dc1c2504e001475156a049c72c492ba5d8cc4ecb.
- `node --test tests/*.test.cjs`: 1185 passed, 0 failed (30 new tests; 29 analytics, 1 PWA).
- Browser regression script added: `tests/browser-performance-analytics.py` (320/375/393/1280 px, localization, controls, storage and offline).
- Chromium cannot launch in the implementation environment: executable `/usr/lib/chromium/chromium` is absent. Browser regression results are **not verified**. Run all 20 browser scripts in an installed Chromium environment before manual acceptance.
- Python syntax check of new browser test passed. Existing Node tests unremoved.

## Browser verification
In an isolated development copy with Python Playwright and Chromium installed:
```sh
node --test tests/*.test.cjs
for f in tests/browser-*.py; do python "$f" || exit 1; done
```
The repository's browser scripts expect `/usr/bin/chromium`.

## Combined physical iPhone checklist (after browser suite passes)
Use feature branch test URL, not production. Export an optional backup before testing, and use temporary test sessions if needed.
1. Progresjon opens on the analytics overview without errors.
2. All four analytics categories selectable.
3. Each of the four date periods selectable.
4. Current and previous period dates do not overlap.
5. Saved completed sessions included; ongoing sessions excluded.
6. Missing RPE and duration not displayed as zero; coverage counts correct.
7. Running distance matches confirmed saved results, not planned/skipped segments.
8. Pace/speed use only matching actual distance and elapsed time.
9. Exact 5 km timed distance result appears as best segment; split shorter segments do not create a 5 km best.
10. Strength: 75 kg × 5 reps = 375 kg volume; estimated 1RM = 87.5 kg.
11. Skipped/unconfirmed sets and missing reps do not add volume.
12. Exercise selection changes chart and separates per-hand/total weight.
13. HYROX: identical stations/distances/load/basis compare correctly; different load or distance not pooled.
14. Existing three progress charts accessible under Other progress.
15. English switch translates analytics labels and preserves data.
16. All tabs, controls and tables fit iPhone viewport without page-wide horizontal scrolling.
17. Offline reload opens analytics and retains saved results.
18. New/edit/delete saved test sessions update analytics without duplicate records; switch back to Log and confirm original data is intact.

Approval gates: no PR, merge or publication before Alex's explicit approval. Browser and physical iPhone tests outstanding.
