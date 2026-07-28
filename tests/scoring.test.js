/**
 * Unit tests for src/lib/scoring.js.
 *
 * Run with: npm test   (node --test, no test-runner dependency)
 *
 * Golden numbers come from tools/scoring_reference.py, an independently written
 * Python port of the same spec. The brief referenced
 * ../backend/scripts/scoring_reference.py, which does not exist in this
 * checkout -- when it appears, regenerate these values from it instead.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  CATEGORIES,
  SUM_EPSILON,
  bandFor,
  categoryScore,
  defaultWeights,
  marginalShares,
  normaliseWeights,
  scoreAddress,
} from '../src/lib/scoring.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(readFileSync(join(here, '..', 'fixtures', 'sample.json'), 'utf8'));

/** Assert two floats agree to within the stated invariant tolerance. */
const near = (actual, expected, msg) =>
  assert.ok(
    Math.abs(actual - expected) < 1e-9,
    `${msg}: expected ${expected}, got ${actual} (delta ${Math.abs(actual - expected)})`,
  );

const sig = (category, severity, id = `${category}_${severity}`) => ({ id, category, severity });

// ---------------------------------------------------------------------------
// Step 1: saturating OR within a category
// ---------------------------------------------------------------------------

test('categoryScore: empty category scores 0', () => {
  assert.equal(categoryScore([]), 0);
});

test('categoryScore: single signal passes its severity through', () => {
  near(categoryScore([sig('ransomware', 85)]), 85, 'single signal');
});

test('categoryScore: saturates rather than adding linearly', () => {
  // Two 50s must give 75, not 100.
  near(categoryScore([sig('a', 50), sig('a', 50)]), 75, 'two 50s');
  // Three 50s: 100 * (1 - 0.5^3) = 87.5
  near(categoryScore([sig('a', 50), sig('a', 50), sig('a', 50)]), 87.5, 'three 50s');
});

test('categoryScore: never exceeds 100 and a 100 pins the category', () => {
  const score = categoryScore([sig('a', 100), sig('a', 60), sig('a', 30)]);
  near(score, 100, 'saturated at 100');
});

test('categoryScore: is order independent', () => {
  const a = categoryScore([sig('a', 85), sig('a', 60), sig('a', 20)]);
  const b = categoryScore([sig('a', 20), sig('a', 85), sig('a', 60)]);
  near(a, b, 'order independence');
});

// ---------------------------------------------------------------------------
// Step 2: weighted average across ACTIVE categories only
// ---------------------------------------------------------------------------

test('THE CRITICAL CASE: a lone OFAC hit scores 100, not 20', () => {
  const result = scoreAddress([sig('sanctions', 100)]);
  near(result.finalScore, 100, 'lone sanctions hit');
  assert.equal(result.band, 'High');
  assert.equal(result.totalActiveWeight, 1, 'only one category in the denominator');
});

test('empty categories stay out of the denominator', () => {
  // sanctions=100, ransomware=50, three silent categories.
  // Correct: (100 + 50) / 2 = 75. Wrong (all five): 150 / 5 = 30.
  const result = scoreAddress([sig('sanctions', 100), sig('ransomware', 50)]);
  near(result.finalScore, 75, 'two active categories');
  assert.equal(result.totalActiveWeight, 2);
});

test('a zero weight removes the category from numerator AND denominator', () => {
  const signals = [sig('sanctions', 100), sig('ransomware', 50)];
  // Zeroing ransomware must leave sanctions alone at 100, not average to 50.
  const result = scoreAddress(signals, { ransomware: 0 });
  near(result.finalScore, 100, 'ransomware zeroed out');
  assert.equal(result.totalActiveWeight, 1);
  assert.equal(result.categories.find((c) => c.category === 'ransomware').active, false);
});

test('weights scale the average as expected', () => {
  const signals = [sig('sanctions', 100), sig('ransomware', 50)];
  // (3*100 + 1*50) / 4 = 87.5
  near(scoreAddress(signals, { sanctions: 3 }).finalScore, 87.5, 'sanctions weighted 3x');
});

test('no signals at all scores 0 / Low with no contributions', () => {
  const result = scoreAddress([]);
  assert.equal(result.finalScore, 0);
  assert.equal(result.band, 'Low');
  assert.equal(result.totalActiveWeight, 0);
  assert.deepEqual(result.contributions, []);
});

test('all weights zeroed scores 0 rather than dividing by zero', () => {
  const zeroed = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
  const result = scoreAddress([sig('sanctions', 100)], zeroed);
  assert.equal(result.finalScore, 0);
  assert.ok(Number.isFinite(result.finalScore), 'must not be NaN or Infinity');
  assert.deepEqual(result.contributions, []);
});

test('signals in unknown categories are ignored, not crashed on', () => {
  const result = scoreAddress([sig('sanctions', 100), sig('not_a_category', 90)]);
  near(result.finalScore, 100, 'unknown category dropped');
  assert.equal(result.totalActiveWeight, 1);
});

// ---------------------------------------------------------------------------
// Weights handling
// ---------------------------------------------------------------------------

test('weights default to 1.0 and clamp to [0, 3]', () => {
  assert.deepEqual(defaultWeights(), Object.fromEntries(CATEGORIES.map((c) => [c, 1.0])));
  const w = normaliseWeights({ sanctions: 99, ransomware: -5, obfuscation: 2.5 });
  assert.equal(w.sanctions, 3, 'clamped to max');
  assert.equal(w.ransomware, 0, 'clamped to min');
  assert.equal(w.obfuscation, 2.5, 'in-range value preserved');
  assert.equal(w.counterparty, 1.0, 'missing category defaults');
});

test('an ABSENT weight defaults to 1.0 and never reads as an explicit 0', () => {
  // Regression: Number(null), Number(''), Number([]) and Number(false) are all 0.
  // Coercing naively turns a missing config value into a zero weight, which drops
  // the category from the denominator and silently inflates the score.
  const w = normaliseWeights({
    sanctions: null,
    ransomware: undefined,
    obfuscation: '',
    transaction_profile: false,
    counterparty: [],
  });
  for (const c of CATEGORIES) {
    assert.equal(w[c], 1.0, `${c} must default to 1.0, not 0`);
  }

  // A null weight must not change the score.
  near(
    scoreAddress([sig('sanctions', 100), sig('ransomware', 50)], { ransomware: null }).finalScore,
    75,
    'null weight behaves as the default, not as 0',
  );

  // Non-numeric junk also defaults rather than zeroing.
  assert.equal(normaliseWeights({ sanctions: 'abc' }).sanctions, 1.0);
  // ...but a deliberate 0, in either number or string form, still means 0.
  assert.equal(normaliseWeights({ sanctions: 0 }).sanctions, 0);
  assert.equal(normaliseWeights({ sanctions: '0' }).sanctions, 0);
  assert.equal(normaliseWeights({ sanctions: '2.5' }).sanctions, 2.5);
});

// ---------------------------------------------------------------------------
// Step 3: bands
// ---------------------------------------------------------------------------

test('bands map to the documented ranges', () => {
  assert.equal(bandFor(0), 'Low');
  assert.equal(bandFor(24), 'Low');
  assert.equal(bandFor(24.999), 'Low');
  assert.equal(bandFor(25), 'Moderate');
  assert.equal(bandFor(49), 'Moderate');
  assert.equal(bandFor(50), 'Elevated');
  assert.equal(bandFor(74), 'Elevated');
  assert.equal(bandFor(74.25), 'Elevated', 'the fixture sits just under the High edge');
  assert.equal(bandFor(75), 'High');
  assert.equal(bandFor(100), 'High');
});

// ---------------------------------------------------------------------------
// Marginal shares
// ---------------------------------------------------------------------------

test('marginal shares always sum to 1', () => {
  const cases = [
    [sig('a', 85), sig('a', 60)],
    [sig('a', 10), sig('a', 90), sig('a', 45), sig('a', 45)],
    [sig('a', 100)],
    [sig('a', 0), sig('a', 0)], // degenerate: equal-share fallback
  ];
  for (const signals of cases) {
    const total = marginalShares(signals).reduce((s, x) => s + x.share, 0);
    near(total, 1, `shares sum to 1 for ${signals.length} signals`);
  }
});

test('the strongest signal takes the largest share', () => {
  const shares = marginalShares([sig('a', 30), sig('a', 90), sig('a', 60)]);
  const bySeverity = [...shares].sort((x, y) => y.signal.severity - x.signal.severity);
  assert.equal(bySeverity[0].signal.severity, 90);
  assert.ok(
    bySeverity[0].share > bySeverity[1].share && bySeverity[1].share > bySeverity[2].share,
    'shares strictly decrease with severity',
  );
});

test('marginal shares are returned in input order', () => {
  const signals = [sig('a', 30, 'first'), sig('a', 90, 'second')];
  const shares = marginalShares(signals);
  assert.equal(shares[0].signal.id, 'first');
  assert.equal(shares[1].signal.id, 'second');
});

test('all-zero-severity category splits shares equally', () => {
  const shares = marginalShares([sig('a', 0), sig('a', 0), sig('a', 0)]);
  for (const s of shares) near(s.share, 1 / 3, 'equal fallback share');
});

// ---------------------------------------------------------------------------
// THE INVARIANT: contributions sum to finalScore
// ---------------------------------------------------------------------------

const sumContributions = (r) => r.contributions.reduce((s, c) => s + c.contribution, 0);

const contributionOf = (result, id) =>
  result.contributions.find((c) => c.signal.id === id).contribution;

test('a category scoring 100 out-contributes one scoring 30 at equal weight', () => {
  // The regression this guards: an earlier formula scaled finalScore by the
  // weight fraction alone, dropping categoryScore. Two equally weighted
  // categories then got identical contributions no matter how they scored --
  // on the waterfall a severity-30 heuristic looked as important as an OFAC hit.
  const result = scoreAddress([
    sig('sanctions', 100, 'hot'),
    sig('transaction_profile', 30, 'cold'),
  ]);

  const hot = contributionOf(result, 'hot');
  const cold = contributionOf(result, 'cold');

  assert.ok(hot > cold, `expected the 100-scoring category to lead: ${hot} vs ${cold}`);
  // Both categories carry weight 1 of a total 2, so each hands out score/2.
  near(hot, 50, 'sanctions contribution');
  near(cold, 15, 'transaction_profile contribution');
  near(hot + cold, result.finalScore, 'still reconciles');

  // The ordering must follow categoryScore, not signal count: one strong signal
  // beats two weak ones in another category at the same weight.
  const mixed = scoreAddress([
    sig('sanctions', 90, 'single_strong'),
    sig('obfuscation', 20, 'weak_a'),
    sig('obfuscation', 20, 'weak_b'),
  ]);
  const strong = contributionOf(mixed, 'single_strong');
  const weakTotal = contributionOf(mixed, 'weak_a') + contributionOf(mixed, 'weak_b');
  assert.ok(strong > weakTotal, `expected 90 to beat two 20s: ${strong} vs ${weakTotal}`);
});

test('contributions scale with categoryScore at equal weight, across the range', () => {
  // Same weight everywhere, so contribution order must exactly track category score.
  const result = scoreAddress([
    sig('sanctions', 100, 'a'),
    sig('ransomware', 75, 'b'),
    sig('obfuscation', 50, 'c'),
    sig('transaction_profile', 25, 'd'),
  ]);

  const ordered = ['a', 'b', 'c', 'd'].map((id) => contributionOf(result, id));
  for (let i = 1; i < ordered.length; i++) {
    assert.ok(
      ordered[i - 1] > ordered[i],
      `contribution ${i - 1} (${ordered[i - 1]}) must exceed ${i} (${ordered[i]})`,
    );
  }
  // Each is categoryScore / 4.
  near(ordered[0], 25, 'score 100 -> 25');
  near(ordered[3], 6.25, 'score 25 -> 6.25');
  near(sumContributions(result), result.finalScore, 'still reconciles');
});

test('weight still modulates contribution independently of score', () => {
  // A lower-scoring category can outrank a higher-scoring one if weighted up --
  // score drives the split, but weight is still a real lever.
  const result = scoreAddress(
    [sig('sanctions', 100, 'hot'), sig('transaction_profile', 30, 'cold')],
    { sanctions: 0.5, transaction_profile: 3 },
  );
  // sanctions: 0.5*100/3.5 = 14.2857, transaction_profile: 3*30/3.5 = 25.714
  near(contributionOf(result, 'hot'), (0.5 * 100) / 3.5, 'weighted-down sanctions');
  near(contributionOf(result, 'cold'), (3 * 30) / 3.5, 'weighted-up profile');
  assert.ok(contributionOf(result, 'cold') > contributionOf(result, 'hot'), 'weight can invert order');
  near(sumContributions(result), result.finalScore, 'still reconciles');
});

test('INVARIANT: contributions sum to finalScore (fixture)', () => {
  const result = scoreAddress(fixture.signals);
  near(sumContributions(result), result.finalScore, 'fixture contributions');
});

test('INVARIANT: contributions sum to finalScore across many shapes', () => {
  const cases = [
    { name: 'single signal', signals: [sig('sanctions', 100)] },
    { name: 'one per category', signals: CATEGORIES.map((c, i) => sig(c, (i + 1) * 17)) },
    {
      name: 'lopsided category',
      signals: [sig('ransomware', 90), sig('ransomware', 80), sig('ransomware', 70), sig('sanctions', 10)],
    },
    { name: 'zero severities', signals: [sig('obfuscation', 0), sig('obfuscation', 0)] },
    {
      name: 'zero severity beside a real hit',
      signals: [sig('obfuscation', 0), sig('sanctions', 100)],
    },
    { name: 'weighted', signals: [sig('sanctions', 100), sig('counterparty', 40)], weights: { sanctions: 3, counterparty: 0.5 } },
    { name: 'a category zeroed', signals: [sig('sanctions', 80), sig('ransomware', 60)], weights: { ransomware: 0 } },
  ];

  for (const { name, signals, weights } of cases) {
    const result = scoreAddress(signals, weights);
    const delta = Math.abs(sumContributions(result) - result.finalScore);
    assert.ok(delta < SUM_EPSILON, `${name}: contributions off by ${delta}`);
  }
});

test('INVARIANT: holds under randomised input', () => {
  // Deterministic LCG so a failure is reproducible.
  let seed = 20260727;
  const rand = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

  for (let iter = 0; iter < 500; iter++) {
    const count = Math.floor(rand() * 12);
    const signals = Array.from({ length: count }, (_, i) =>
      sig(CATEGORIES[Math.floor(rand() * CATEGORIES.length)], Math.round(rand() * 100), `s${i}`),
    );
    const weights = Object.fromEntries(
      CATEGORIES.map((c) => [c, Math.round(rand() * 6) / 2]), // 0, 0.5 ... 3
    );

    const result = scoreAddress(signals, weights);
    const delta = Math.abs(sumContributions(result) - result.finalScore);
    assert.ok(delta < SUM_EPSILON, `iter ${iter}: contributions off by ${delta}`);
    assert.ok(
      result.finalScore >= 0 && result.finalScore <= 100,
      `iter ${iter}: score ${result.finalScore} out of range`,
    );
  }
});

// ---------------------------------------------------------------------------
// Golden numbers from tools/scoring_reference.py
// ---------------------------------------------------------------------------

test('GOLDEN: fixture category scores match the reference implementation', () => {
  const result = scoreAddress(fixture.signals);
  const expected = {
    sanctions: 100, // one signal at 100
    ransomware: 96, // 100 * (1 - 0.05 * 0.80)
    obfuscation: 67.5, // 100 * (1 - 0.50 * 0.65)
    transaction_profile: 78.55, // 100 * (1 - 0.55 * 0.60 * 0.65)
    counterparty: 70, // one signal at 70
  };
  for (const [category, score] of Object.entries(expected)) {
    near(result.categories.find((c) => c.category === category).score, score, category);
  }
});

test('GOLDEN: fixture final score is 82.41 / High over all 5 active categories', () => {
  const result = scoreAddress(fixture.signals);
  near(result.finalScore, 82.41, 'final score');
  assert.equal(result.band, 'High');
  assert.equal(result.totalActiveWeight, 5, 'the real fixture populates every category');
  assert.deepEqual(
    result.categories.filter((c) => c.active).map((c) => c.category),
    ['sanctions', 'ransomware', 'obfuscation', 'transaction_profile', 'counterparty'],
  );
});

test('GOLDEN: the fixture exercises all five categories and 9 signals', () => {
  // Guards against a fixture swap silently narrowing coverage.
  assert.equal(fixture.signals.length, 9);
  const seen = new Set(fixture.signals.map((s) => s.category));
  assert.deepEqual([...seen].sort(), [...CATEGORIES].sort());
});

test('GOLDEN: fixture per-signal contributions match the reference implementation', () => {
  const result = scoreAddress(fixture.signals);
  // Full-precision values, copied from `python tools/scoring_reference.py --json`.
  // Do not retype these from the human-readable table -- it rounds to 6 decimals,
  // which is coarser than the 1e-9 tolerance these assertions use.
  //
  // Each category hands out weight_c * categoryScore_c / 5, split by marginal
  // share: sanctions 20, ransomware 19.2, counterparty 14, obfuscation 13.5,
  // transaction_profile 15.71.
  const expected = {
    'sanctions.direct_hit': { share: 1.0, contribution: 20.0 },
    'ransomware.known_address': { share: 0.9895833333333334, contribution: 19.0 },
    'ransomware.group_context': { share: 0.010416666666666676, contribution: 0.2 },
    'counterparty.flagged_neighbor': { share: 1.0, contribution: 14.0 },
    'obfuscation.peel_chain': { share: 0.7407407407407407, contribution: 10.0 },
    'obfuscation.rapid_forward': { share: 0.25925925925925924, contribution: 3.5 },
    'profile.collection_pattern': { share: 0.5728835136855506, contribution: 9.0 },
    'profile.burst_then_dormant': { share: 0.2800763844684914, contribution: 4.4 },
    'profile.round_value_payments': { share: 0.147040101845958, contribution: 2.31 },
  };

  assert.equal(result.contributions.length, 9);
  for (const c of result.contributions) {
    const want = expected[c.signal.id];
    assert.ok(want, `unexpected contribution for ${c.signal.id}`);
    near(c.share, want.share, `${c.signal.id} share`);
    near(c.contribution, want.contribution, `${c.signal.id} contribution`);
  }
});
