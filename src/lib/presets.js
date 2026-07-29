/**
 * Weight presets -- named points of view on the same evidence.
 *
 * Pure data plus two pure functions, no React, so the numbers can be asserted
 * in a unit test. A preset is just a full set of the five category weights;
 * applying one is a local state change with no network call.
 */

import { CATEGORIES } from './scoring.js';

/**
 * Adding a preset is adding an array entry. Every preset must name all five
 * categories -- a partial preset would silently inherit whatever the sliders
 * happened to be on, which is not a reproducible point of view.
 */
export const PRESETS = [
  {
    id: 'balanced',
    label: 'Balanced',
    description: 'Every category counts equally.',
    weights: {
      sanctions: 1.0,
      ransomware: 1.0,
      obfuscation: 1.0,
      transaction_profile: 1.0,
      counterparty: 1.0,
    },
  },
  {
    id: 'compliance',
    label: 'Compliance officer',
    description: 'A sanctions listing is the finding that carries legal weight.',
    weights: {
      sanctions: 3.0,
      ransomware: 0.5,
      obfuscation: 0.5,
      transaction_profile: 0.5,
      counterparty: 0.5,
    },
  },
  {
    id: 'ransomware',
    label: 'Ransomware analyst',
    description: 'Family attribution and who the address paid, above all else.',
    weights: {
      sanctions: 1.0,
      ransomware: 2.5,
      obfuscation: 0.5,
      transaction_profile: 0.5,
      counterparty: 2.0,
    },
  },
  {
    id: 'behavioral',
    label: 'Behavioral',
    description: 'Ignore the lists; judge the address on how it actually moves funds.',
    weights: {
      sanctions: 0.5,
      ransomware: 0.5,
      obfuscation: 2.5,
      transaction_profile: 2.5,
      counterparty: 0.5,
    },
  },
];

/**
 * Slider steps are 0.1 and preset values are exactly representable, so equality
 * would work -- but a tolerance keeps this honest if either ever changes.
 */
const WEIGHT_EPSILON = 1e-9;

/** Look up a preset by id. */
export const presetById = (id) => PRESETS.find((p) => p.id === id) ?? null;

/**
 * Which preset, if any, the current weights correspond to.
 *
 * Returns null the moment a slider is dragged away from a preset's values --
 * a highlighted button must mean "this is exactly what you are looking at",
 * never "this is roughly where you started".
 */
export function activePresetId(weights = {}) {
  const match = PRESETS.find((preset) =>
    CATEGORIES.every((category) => {
      const current = Number(weights?.[category]);
      return (
        Number.isFinite(current) && Math.abs(current - preset.weights[category]) < WEIGHT_EPSILON
      );
    }),
  );
  return match?.id ?? null;
}
