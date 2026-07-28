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

## Contribution formula — corrected 2026-07-27

The original brief specified:

```
contribution_i = finalScore * marginalShare_i * (weight_c / sum of active weights)
```

That dropped `categoryScore_c`, so two equally weighted categories produced identical
contributions however differently they scored. On the fixture, the lone
`transaction_profile` signal (severity 30) and the OFAC hit (severity 100) both came
out at **18.5625**.

The current formula is:

```
contribution_i = (weight_c * categoryScore_c / sum of active weights) * marginalShare_i
```

Same fixture, same weights, now: OFAC **25.0**, `transaction_profile` **7.5**. It still
sums to `finalScore` exactly — shares sum to 1 within a category, so each category hands
out precisely `weight_c * categoryScore_c / totalActiveWeight`, and those are the terms
of the weighted average.

Weight remains an independent lever: a low-scoring category weighted to 3 can still
out-contribute a high-scoring one weighted to 0.5. All three properties are covered in
`tests/scoring.test.js`.

**This diverges from what the brief originally specified.** If the backend implemented
the original formula, the two will disagree on every waterfall bar while agreeing on
every final score — the totals match, only the split differs. Worth confirming your
teammate made the same change.
