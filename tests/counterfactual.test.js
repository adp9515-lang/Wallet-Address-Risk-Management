/**
 * Unit tests for src/lib/counterfactual.js.
 *
 * Run with: npm test   (node --test, no test-runner dependency)
 *
 * Asserted against the real fixture, whose baseline is 82.41 at default weights.
 *
 * The load-bearing test here is `the score goes UP, not down`. The brief as
 * written said to compute this by setting the sanctions weight to 0, which on
 * this fixture gives 78.01 -- a DROP -- while the sentence on screen claims to
 * be showing a compliance officer's view. A compliance officer weights sanctions
 * up, so that pairing would have stated something false. These tests pin the
 * direction so the contradiction cannot quietly come back.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  COUNTERFACTUAL_CATEGORY,
  COUNTERFACTUAL_WEIGHT,
  counterfactual,
} from '../src/lib/counterfactual.js';
import { presetById } from '../src/lib/presets.js';
import { CATEGORIES, defaultWeights, scoreAddress } from '../src/lib/scoring.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(readFileSync(join(here, '..', 'fixtures', 'sample.json'), 'utf8'));

const near = (actual, expected, msg) =>
  assert.ok(
    Math.abs(actual - expected) < 1e-9,
    `${msg}: expected ${expected}, got ${actual} (delta ${Math.abs(actual - expected)})`,
  );

/** Run the counterfactual against the fixture at a given set of weights. */
const run = (weights, signals = fixture.signals) =>
  counterfactual(signals, weights, scoreAddress(signals, weights));

const sig = (category, severity, id = `${category}_${severity}`) => ({ id, category, severity });

// ---------------------------------------------------------------------------
// The fixture numbers
// ---------------------------------------------------------------------------

test('GOLDEN: at default weights the fixture goes 82.41 -> 87.44', () => {
  const weights = defaultWeights();
  const baseline = scoreAddress(fixture.signals, weights).finalScore;
  near(baseline, 82.41, 'baseline is the documented fixture score');

  const cf = run(weights);
  assert.ok(cf, 'the line is shown');

  // sanctions 3.0, the other four still 1.0:
  //   (3*100 + 96 + 67.5 + 78.55 + 70) / 7  =  612.05 / 7
  near(cf.score, 612.05 / 7, 'counterfactual score');
  near(cf.score, 87.43571428571428, 'counterfactual score, literal');
  near(cf.baseline, 82.41, 'baseline carried through');
  near(cf.delta, 612.05 / 7 - 82.41, 'delta');
  assert.equal(cf.band, 'High');
});

test('THE CRITICAL DIRECTION: weighting sanctions up RAISES the score', () => {
  // If this ever fails, the counterfactual has been reverted to zeroing
  // sanctions, and the sentence on screen is claiming a compliance officer
  // considers this address safer than the baseline does.
  const cf = run(defaultWeights());
  assert.ok(cf.delta > 0, `expected a rise, got a delta of ${cf.delta}`);
  assert.ok(cf.score > cf.baseline, `${cf.score} must exceed ${cf.baseline}`);

  // For contrast, this is what zeroing would have produced.
  const zeroed = scoreAddress(fixture.signals, { ...defaultWeights(), sanctions: 0 }).finalScore;
  near(zeroed, 78.0125, 'the rejected reading');
  assert.ok(zeroed < 82.41, 'which is a drop — hence the contradiction');
});

test('it re-weights only sanctions, leaving the other four alone', () => {
  const weights = presetById('behavioral').weights;
  const baseline = scoreAddress(fixture.signals, weights).finalScore;
  near(baseline, 498.125 / 6.5, 'behavioral baseline');

  const cf = run(weights);
  // Only sanctions moves: 0.5 -> 3.0. obfuscation and transaction_profile stay 2.5.
  //   (3*100 + 0.5*96 + 2.5*67.5 + 2.5*78.55 + 0.5*70) / 9  =  748.125 / 9
  near(cf.score, 748.125 / 9, 'behavioral counterfactual');
  near(cf.score, 83.125, 'behavioral counterfactual, literal');
  assert.ok(cf.delta > 0, 'still a rise');
});

test('it tracks the other weights rather than pinning to one preset', () => {
  // A full-preset-swap implementation would return the same number regardless
  // of where the other sliders are. These must differ.
  const a = run(defaultWeights()).score;
  const b = run(presetById('behavioral').weights).score;
  const c = run(presetById('ransomware').weights).score;
  assert.notEqual(a, b, 'default vs behavioral');
  assert.notEqual(b, c, 'behavioral vs ransomware analyst');
});

// ---------------------------------------------------------------------------
// When the line must NOT be shown
// ---------------------------------------------------------------------------

test('hidden when there is no sanctions signal to re-weight', () => {
  // The brief's guard: otherwise the sentence compares the score to itself.
  const noSanctions = fixture.signals.filter((s) => s.category !== COUNTERFACTUAL_CATEGORY);
  assert.ok(noSanctions.length > 0, 'still has other signals');
  assert.equal(run(defaultWeights(), noSanctions), null);
});

test('hidden when there are no signals at all', () => {
  assert.equal(run(defaultWeights(), []), null);
});

test('hidden when sanctions is already at the counterfactual weight', () => {
  // Both halves of "X instead of Y" would be the same number.
  const weights = { ...defaultWeights(), [COUNTERFACTUAL_CATEGORY]: COUNTERFACTUAL_WEIGHT };
  assert.equal(run(weights), null);

  // The compliance preset already sets sanctions to 3.0, so it hides too.
  assert.equal(presetById('compliance').weights[COUNTERFACTUAL_CATEGORY], COUNTERFACTUAL_WEIGHT);
  assert.equal(run(presetById('compliance').weights), null);
});

test('shown when sanctions has signals but is currently weighted to zero', () => {
  // Zero weight excludes the category, so re-weighting it to 3.0 is a real and
  // interesting change -- this is not the "nothing to compare" case.
  const cf = run({ ...defaultWeights(), sanctions: 0 });
  assert.ok(cf, 'the line is shown');
  near(cf.baseline, 78.0125, 'baseline excludes sanctions');
  near(cf.score, 612.05 / 7, 'counterfactual includes it at 3.0');
  assert.ok(cf.delta > 0);
});

test('hidden when the change is too small to be visible at two decimals', () => {
  // A delta under half of the last displayed place would render "X instead of X".
  const weights = { ...defaultWeights(), [COUNTERFACTUAL_CATEGORY]: COUNTERFACTUAL_WEIGHT - 0.0001 };
  assert.equal(run(weights), null);
});

test('returns null rather than throwing on a missing result', () => {
  assert.equal(counterfactual(fixture.signals, defaultWeights(), null), null);
  assert.equal(counterfactual(), null);
});

test('a sanctions-only address still produces a sensible line', () => {
  // One category active: raising its weight cannot change a one-category
  // average, so there is nothing to show.
  const signals = [sig('sanctions', 100)];
  assert.equal(run(defaultWeights(), signals), null, 'lone category — no change possible');

  // Add a second category and the trade-off becomes real.
  const two = [sig('sanctions', 100), sig('obfuscation', 40)];
  const cf = run(defaultWeights(), two);
  assert.ok(cf, 'two categories — the line appears');
  near(cf.baseline, 70, '(100 + 40) / 2');
  near(cf.score, 340 / 4, '(3*100 + 40) / 4');
  assert.ok(cf.delta > 0);
});

test('the counterfactual category is one of the five real categories', () => {
  assert.ok(CATEGORIES.includes(COUNTERFACTUAL_CATEGORY));
});
