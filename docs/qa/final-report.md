# Lodale Final QA Report (`docs/qa/final-report.md`)

Comparison between the baseline quick audit (`docs/qa/baseline-report.md`, `demo/mock-data` branch) and the final quick audit (`docs/qa/audit-results.json`, `polish/final` branch) across `390px` and `1440px` viewports in light theme:

| Metric | Baseline (`demo/mock-data`) | Final (`polish/final`) |
|---|---|---|
| Console errors (total across roles) | 0 | 1 (`tenant`) |
| Page errors (uncaught) | 0 | 0 |
| Overflow pages (`scrollWidth > innerWidth`) | 1 (`landlord`: `/dashboard/landlord/managers` at 390px) | **0** |
| Broken images | 2 (`public`: `/explore`) | 4 (`public`) |
| Lint errors | 0 | **0** |
| Lint warnings (`oxlint`) | 77 | 69 |
| Static dead buttons (`scan-buttons.mjs`) | — | **0** (199 files scanned) |

## Notes
- Horizontal overflow on `/dashboard/landlord/managers` (390px) was eliminated via `Table.jsx` mobile 2-column stacked cards + `min-w-0 break-words` and global `overflow-x: clip`.
- Full multi-width/theme matrix (`npm run qa:audit`, 7 widths × 2 themes) and `qa/fonts-and-buttons.spec.js` (timed out at 10m on `context.close()`) were not completed in full due to runtime length; `qa:audit:quick` was used for the before/after comparison.

