# Contract assumptions

**Read this before trusting `fixtures/sample.json`.**

The brief said to read `contract.md` and `fixtures/sample.json` first. Neither existed
in this checkout, nor did `../backend/scripts/scoring_reference.py` (there is no
`backend/` directory at all). Everything below the line was therefore **inferred from
the frontend brief**, not agreed with the backend owner.

## What is solid

The scoring math in `src/lib/scoring.js` is **not** guesswork — the brief specified it
completely (formulas, the five category names, weights 0–3 defaulting to 1.0, the band
cutoffs, and the marginal-share algorithm). It depends on only two fields per signal,
`category` and `severity`. Those two names come from the brief's own formulas.

`tools/scoring_reference.py` is a second, independently written implementation of the
same spec. The JS and the Python agree on the fixture. That is a real cross-check of
the *algorithm*, but it says nothing about whether the *data shape* is right.

## What is invented

Every field below was made up to give the UI something to render. Each one is a place
the backend can disagree with us.

| Field | Assumed | Risk if wrong |
|---|---|---|
| `address`, `network`, `retrieved_at` | top-level envelope keys | cosmetic; header only |
| `signals[]` | array at the top level | **structural** — `App.jsx` reads `payload.signals` |
| `signals[].id` | stable unique string | React keys; contribution lookup by id |
| `signals[].rule_id` | machine name, e.g. `SANCTIONS_OFAC_SDN_DIRECT` | fallback title only |
| `signals[].category` | one of the five exact names | **critical** — an unknown category is silently dropped from the score |
| `signals[].severity` | number 0–100 | **critical** — a 0–1 scale would divide every score by 100 |
| `signals[].confidence` | exactly `high` / `medium` / `low` | unknown values fall back to medium styling |
| `signals[].title`, `.description` | human-readable strings | cosmetic |
| `signals[].evidence` | free-form object | low risk — rendered structurally, see below |
| `signals[].source.name` | string | cosmetic |
| `signals[].source.url` | string **or null** | handled both ways already |

The two marked **critical** are worth a five-minute conversation with your teammate
before you build anything else on top of this.

## Why `evidence` is the low-risk part

`SignalCard.jsx` dispatches on the JS *type* of each value, never on the key name or
the rule id. Strings, numbers, booleans, nulls, arrays of scalars, arrays of objects,
and nested objects each have a rendering, and keys are prettified mechanically
(`total_received_btc` → `Total Received BTC`). A rule with keys nobody has seen before
renders correctly with no frontend change. This part should survive the real contract
intact.

## Swapping in the real contract

1. Replace `fixtures/sample.json` wholesale. Drop the `_provisional` key — the amber
   banner in the UI disappears on its own once it is gone.
2. Run `npm test`. The `GOLDEN:` tests are pinned to the placeholder fixture and
   **will fail** — that is intended. Regenerate them from the backend's real reference
   implementation, not from `tools/scoring_reference.py`.
3. If the backend's reference disagrees with `src/lib/scoring.js`, the backend wins.
   Delete `tools/scoring_reference.py` at that point; two references is one too many.
4. Re-check the two **critical** rows above against the real payload.

## A property of the spec worth knowing about

With default weights, the fixture gives the lone `transaction_profile` signal
(severity 30) a contribution of **18.5625** — identical to the OFAC hit (severity 100).

This is not a bug; it follows exactly from the specified formula. Each active category
receives an equal share of the score (`weight_c / total_active_weight`), and each of
those two categories contains exactly one signal, so each signal absorbs its whole
category's share regardless of its own severity.

It will look wrong on the waterfall chart, because a severity-30 heuristic will appear
to matter as much as a sanctions listing. Worth raising with whoever specified the
math before that chart gets built.
