/**
 * The counterfactual line: what the score would be under a different weighting.
 *
 * Pure, so the numbers can be asserted in a unit test rather than eyeballed.
 *
 * ## Which counterfactual, and why
 *
 * This re-runs the score with the SANCTIONS weight raised to 3.0 -- a compliance
 * officer's view -- leaving every other weight exactly as the user has it. Only
 * one category moves, so the line answers "what does weighting sanctions
 * change?" rather than "what does a whole different preset look like?", and it
 * keeps tracking the sliders as they move.
 *
 * The brief originally specified zeroing sanctions instead. That was a
 * contradiction: the sentence says "weighted as a compliance officer would", and
 * a compliance officer weights sanctions UP, not out. On the fixture, zeroing
 * gives 78.01 (a DROP from 82.41), which would have the line claim a compliance
 * officer considers this address safer -- the opposite of true. contract.md's own
 * example reads "scores 91 instead of 82", i.e. the score rises. Resolved in
 * favour of raising the weight; see the note in the README.
 */

import { scoreAddress } from './scoring.js';

/** The category the counterfactual re-weights, and what it re-weights it to. */
export const COUNTERFACTUAL_CATEGORY = 'sanctions';
export const COUNTERFACTUAL_WEIGHT = 3.0;

/**
 * Scores are displayed to two decimals, so a delta below half of the last place
 * would render as "X instead of X" -- the same meaningless sentence the
 * no-signals guard exists to prevent.
 */
const VISIBLE_DELTA = 0.005;

/**
 * @param {Array} signals            the current signal list
 * @param {object} weights           the user's current weights
 * @param {object} result            the already-computed scoreAddress() result
 * @returns {{score, baseline, band, delta} | null}  null means render nothing
 */
export function counterfactual(signals = [], weights = {}, result = null) {
  if (!result) return null;

  // Guard from the brief: with no sanctions signal, re-weighting sanctions
  // cannot move the score, and the line would compare the score to itself.
  const sanctions = result.categories?.find((c) => c.category === COUNTERFACTUAL_CATEGORY);
  if (!sanctions || sanctions.signalCount === 0) return null;

  const alternative = scoreAddress(signals, {
    ...weights,
    [COUNTERFACTUAL_CATEGORY]: COUNTERFACTUAL_WEIGHT,
  });

  const delta = alternative.finalScore - result.finalScore;

  // Same guard, second cause: the user has already set sanctions to 3.0 (or
  // close enough that both sides round to the same displayed number).
  if (Math.abs(delta) < VISIBLE_DELTA) return null;

  return {
    score: alternative.finalScore,
    baseline: result.finalScore,
    band: alternative.band,
    delta,
  };
}
