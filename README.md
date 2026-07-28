# Bitcoin Address Risk Scorer — frontend

Explainable risk scoring for Bitcoin addresses. React + Vite + Tailwind.

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # scoring unit tests (node --test, no test-runner dependency)
npm run build
```

## Read this first

`fixtures/sample.json` is a **placeholder**, not the backend contract — see
[CONTRACT-ASSUMPTIONS.md](CONTRACT-ASSUMPTIONS.md). The app shows an amber banner
while placeholder data is in use, and the banner disappears on its own once the real
fixture (without the `_provisional` key) replaces it.

## Layout

| Path | Role |
|---|---|
| `src/lib/scoring.js` | All scoring math. Pure functions — no React, no fetch. |
| `src/lib/api.js` | Fetch wrapper, falls back to the fixture. |
| `src/components/ScoreDial.jsx` | Score gauge, number always shown beside the band. |
| `src/components/SignalList.jsx` | Signals grouped by category + empty state. |
| `src/components/SignalCard.jsx` | One signal, incl. the generic evidence renderer. |
| `tests/scoring.test.js` | 25 tests, including the contributions invariant. |
| `tools/scoring_reference.py` | Second implementation, used to cross-check the JS. |

## The scoring model

1. **Within a category** — saturating OR: `100 * (1 - Π(1 - severityᵢ/100))`.
   Two 50s give 75, not 100.
2. **Across categories** — weighted average over **only** the categories that produced
   at least one signal and carry a non-zero weight. Averaging over all five would score
   a lone OFAC hit at 20 instead of 100.
3. **Bands** — 0–24 Low, 25–49 Moderate, 50–74 Elevated, 75–100 High. The number is
   always displayed next to the band.

Per-signal contribution:

```
contribution_i = (weight_c * categoryScore_c / sum of active weights) * marginalShare_i
```

Each category hands out its own weighted score, split between its signals by marginal
share. So a category scoring 100 out-contributes one scoring 30 at the same weight,
while weight stays an independent lever. Contributions sum to the final score — asserted
in the tests, including across 500 randomised inputs. This is what the waterfall chart
will consume.

## Not built yet

The waterfall chart, the network graph, and the real API integration are all out of
scope so far. `scoring.js` already returns the per-signal `contributions` the waterfall
will need.
