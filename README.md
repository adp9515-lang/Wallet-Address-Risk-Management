# Bitcoin Address Risk Scorer — frontend

Explainable risk scoring for Bitcoin addresses. React + Vite + Tailwind.

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # scoring unit tests (node --test, no test-runner dependency)
npm run build
```

## Read this first

[contract.md](contract.md) is frozen and shared with the backend. Build against
`fixtures/sample.json`, which is a complete, realistic response with all five
categories populated. If the two sides disagree on a field, it goes in the shared
integration list — do not patch around it on one side.

## Layout

| Path | Role |
|---|---|
| `src/lib/scoring.js` | All scoring math. Pure functions — no React, no fetch. |
| `src/lib/waterfall.js` | Waterfall bar ordering and stacking geometry. Pure functions. |
| `src/lib/categories.js` | Category labels + the categorical colour palette. |
| `src/lib/api.js` | Fetch wrapper, falls back to the fixture. |
| `src/components/ScoreDial.jsx` | Score gauge, number always shown beside the band. |
| `src/components/Waterfall.jsx` | Waterfall chart — how the score was assembled. |
| `src/components/SignalList.jsx` | Signals grouped by category. |
| `src/components/SignalCard.jsx` | One signal, incl. the generic evidence renderer. |
| `src/components/NoSignals.jsx` | Shared "no risk indicators detected" empty state. |
| `tests/scoring.test.js` | 29 tests, including the contributions invariant. |
| `tests/waterfall.test.js` | 17 tests on the drawn geometry, incl. the rendered total. |
| `tools/scoring_reference.py` | Second implementation, used to cross-check the JS. |

Against the fixture: **82.41 / High**, with category scores sanctions 100,
ransomware 96, transaction_profile 78.55, counterparty 70, obfuscation 67.5.

`contract.md` names `scripts/scoring_reference.py` as the backend's reference
implementation. That file is not in this repo; `tools/scoring_reference.py` is a
separate implementation written here to cross-check the JS. When the backend's
lands, diff the two and delete ours.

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
consumes.

## The waterfall

One bar per signal, ordered by descending contribution, stacking from 0 up to the final
score. Recharts has no waterfall type, so each bar is a two-segment stack: an invisible
base holding the running total before that signal, and the visible contribution on top.

The geometry lives in `src/lib/waterfall.js` rather than in the component, so what the
chart actually draws can be asserted without a DOM. That separation is the point —
`tests/scoring.test.js` proves the *contributions* reconcile, and `tests/waterfall.test.js`
proves the *bars built from them* reconcile. A dropped bar, a stale sort, or a base
segment accumulating the wrong neighbour are all invisible to a sum over the
contributions array. Both mutations were checked: they fail the waterfall tests and pass
every scoring test.

The reference line is drawn at the dial's `finalScore`, not at the chart's own total, so
a mismatch between the two shows up as a visible gap instead of quietly agreeing with
itself.

Category colours are in `src/lib/categories.js` — the app's first *categorical* palette,
deliberately separate from the band and severity ramps, which encode magnitude rather
than identity. See that file's header for the validation results before changing a value.

## Not built yet

The network graph and the real API integration are still out of scope.
