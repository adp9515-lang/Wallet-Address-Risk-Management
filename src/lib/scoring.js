/**
 * Scoring math for Bitcoin address risk.
 *
 * Pure functions only: no React, no fetch, no I/O. Everything here is
 * deterministic and depends solely on its arguments, so it can be unit tested
 * directly and ported to the backend if the reference implementation drifts.
 *
 * See docs/SCORING.md for the derivation of the marginal-share algorithm.
 */

/** The five risk categories. This list is exhaustive and ordered for display. */
export const CATEGORIES = [
  'sanctions',
  'ransomware',
  'obfuscation',
  'transaction_profile',
  'counterparty',
];

export const DEFAULT_WEIGHT = 1.0;
export const WEIGHT_MIN = 0;
export const WEIGHT_MAX = 3;

/** Band thresholds. A score is in a band when score < cutoff, top band catches the rest. */
const BANDS = [
  { name: 'Low', cutoff: 25 },
  { name: 'Moderate', cutoff: 50 },
  { name: 'Elevated', cutoff: 75 },
  { name: 'High', cutoff: Infinity },
];

/** Tolerance for the "contributions sum to finalScore" invariant, given float math. */
export const SUM_EPSILON = 1e-9;

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/** Severity is a 0-100 number; anything else is treated as 0 rather than NaN-poisoning the score. */
function safeSeverity(signal) {
  const raw = Number(signal?.severity);
  return Number.isFinite(raw) ? clamp(raw, 0, 100) : 0;
}

/** Every category at its default weight. */
export function defaultWeights() {
  return Object.fromEntries(CATEGORIES.map((c) => [c, DEFAULT_WEIGHT]));
}

/**
 * Fill in missing categories with the default and clamp everything to [0, 3].
 * Unknown keys are dropped so a stale weight can't leak into the denominator.
 *
 * Only a real number (or a numeric string) counts as a weight. This matters more
 * than it looks: Number(null), Number(''), Number([]) and Number(false) are all
 * 0, so a naive coercion would read an *absent* weight as an explicit zero and
 * silently drop that category from the denominator — turning a missing config
 * value into a wrong score. Absent means "default 1.0"; only a deliberate 0
 * removes a category.
 */
export function normaliseWeights(partial = {}) {
  const out = {};
  for (const c of CATEGORIES) {
    const raw = partial?.[c];
    const num =
      typeof raw === 'number'
        ? raw
        : typeof raw === 'string' && raw.trim() !== ''
          ? Number(raw)
          : NaN;
    out[c] = Number.isFinite(num) ? clamp(num, WEIGHT_MIN, WEIGHT_MAX) : DEFAULT_WEIGHT;
  }
  return out;
}

/** Group signals by category, preserving input order within each. */
export function groupByCategory(signals = []) {
  const groups = Object.fromEntries(CATEGORIES.map((c) => [c, []]));
  for (const s of signals) {
    if (groups[s?.category]) groups[s.category].push(s);
  }
  return groups;
}

/**
 * Step 1 — saturating (probabilistic) OR within a category:
 *   categoryScore = 100 * (1 - product of (1 - severity_i/100))
 *
 * Two 50s combine to 75, not 100: each additional signal closes part of the
 * remaining gap rather than adding linearly.
 */
export function categoryScore(signals = []) {
  if (signals.length === 0) return 0;
  let remaining = 1;
  for (const s of signals) {
    remaining *= 1 - safeSeverity(s) / 100;
  }
  return 100 * (1 - remaining);
}

/**
 * Marginal share of each signal within its category, normalised to sum to 1.
 *
 * Signals are sorted by descending severity; each takes credit for the portion
 * of the gap it closes (running * severity), where `running` is the unclosed
 * fraction before that signal. The strongest signal therefore gets the largest
 * share, and weaker overlapping signals are discounted rather than double-counted.
 *
 * Returns an array of { signal, share } in the original input order.
 */
export function marginalShares(signals = []) {
  if (signals.length === 0) return [];

  // Sort a copy by descending severity; ties keep their relative input order so
  // the output is stable and reproducible across runs.
  const ordered = signals
    .map((signal, index) => ({ signal, index, severity: safeSeverity(signal) }))
    .sort((a, b) => b.severity - a.severity || a.index - b.index);

  let running = 1;
  let total = 0;
  const credits = new Array(signals.length).fill(0);

  for (const { index, severity } of ordered) {
    const credit = running * severity;
    credits[index] = credit;
    total += credit;
    running *= 1 - severity / 100;
  }

  // total === categoryScore analytically. When every severity is 0 the credits
  // are all 0 and there is no meaningful split, so fall back to an equal share.
  // This keeps the shares summing to exactly 1, which the contributions
  // invariant depends on even for a zero-scoring category.
  if (total === 0) {
    const equal = 1 / signals.length;
    return signals.map((signal) => ({ signal, share: equal }));
  }

  return signals.map((signal, i) => ({ signal, share: credits[i] / total }));
}

/** Band name for a score, e.g. 74.25 -> "Elevated". */
export function bandFor(score) {
  return BANDS.find((b) => score < b.cutoff).name;
}

/**
 * Full scoring pass.
 *
 * Step 2 — weighted average across ACTIVE categories only. A category is active
 * when it produced at least one signal AND carries a non-zero weight. This is
 * the whole ballgame: averaging over all five categories would score a lone
 * OFAC hit at 20 instead of 100.
 *
 * Step 3 — per-signal contribution:
 *   contribution_i = (weight_c * categoryScore_c / totalActiveWeight) * marginalShare_i
 *
 * The category's own score is the thing being divided up, so a category that
 * scored 100 hands out more than one that scored 30 at the same weight. An
 * earlier form scaled finalScore by the weight fraction alone, which dropped
 * categoryScore entirely and gave equal-weight categories equal bars however
 * badly they scored.
 *
 * Still sums to finalScore: shares sum to 1 within a category, so each category
 * contributes exactly weight_c * categoryScore_c / totalActiveWeight, and those
 * sum to the weighted average by definition. (Asserted at SUM_EPSILON in the
 * tests, including under randomised input.)
 *
 * @returns {{
 *   finalScore: number, band: string, totalActiveWeight: number,
 *   categories: Array<{category,score,weight,active,signalCount,weightFraction}>,
 *   contributions: Array<{signal,category,share,contribution}>
 * }}
 */
export function scoreAddress(signals = [], weightsInput = {}) {
  const weights = normaliseWeights(weightsInput);
  const groups = groupByCategory(signals);

  const categories = CATEGORIES.map((category) => {
    const catSignals = groups[category];
    const weight = weights[category];
    // Weight 0 removes the category from BOTH numerator and denominator.
    const active = catSignals.length > 0 && weight > 0;
    return {
      category,
      weight,
      active,
      signalCount: catSignals.length,
      score: categoryScore(catSignals),
      weightFraction: 0, // filled in below, once the denominator is known
    };
  });

  const totalActiveWeight = categories.reduce((sum, c) => sum + (c.active ? c.weight : 0), 0);

  // No signals at all, or every weighted-in category zeroed out by the user.
  if (totalActiveWeight === 0) {
    return {
      finalScore: 0,
      band: bandFor(0),
      totalActiveWeight: 0,
      categories,
      contributions: [],
    };
  }

  let weightedSum = 0;
  for (const c of categories) {
    if (!c.active) continue;
    c.weightFraction = c.weight / totalActiveWeight;
    weightedSum += c.weight * c.score;
  }
  const finalScore = weightedSum / totalActiveWeight;

  const contributions = [];
  for (const c of categories) {
    if (!c.active) continue;
    for (const { signal, share } of marginalShares(groups[c.category])) {
      contributions.push({
        signal,
        category: c.category,
        share,
        // weightFraction * score === weight_c * categoryScore_c / totalActiveWeight
        contribution: c.weightFraction * c.score * share,
      });
    }
  }

  return { finalScore, band: bandFor(finalScore), totalActiveWeight, categories, contributions };
}
