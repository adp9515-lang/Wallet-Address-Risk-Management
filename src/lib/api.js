/**
 * Fetch wrapper for address risk lookups, with a fixture fallback.
 *
 * Today's scope deliberately does NOT touch the real backend: with no
 * VITE_API_BASE_URL set (the default), every lookup resolves from
 * fixtures/sample.json without a network call. Point VITE_API_BASE_URL at the
 * backend when the teammate's endpoint is ready and it will hit the API,
 * falling back to the fixture on any failure.
 */

import sampleFixture from '../../fixtures/sample.json';

const API_BASE = import.meta.env?.VITE_API_BASE_URL ?? '';

/** Source of a result, so the UI can be honest about where numbers came from. */
export const SOURCE_API = 'api';
export const SOURCE_FIXTURE = 'fixture';

/**
 * Look up risk signals for an address.
 * Always resolves -- transport failures degrade to the fixture rather than throw.
 *
 * @returns {Promise<{data: object, source: string, reason?: string}>}
 */
export async function fetchAddressRisk(address, { maxHops = 2, signal } = {}) {
  if (!API_BASE) {
    return {
      data: sampleFixture,
      source: SOURCE_FIXTURE,
      reason: 'No VITE_API_BASE_URL configured — serving the local fixture.',
    };
  }

  try {
    // contract.md: POST /api/analyze, always HTTP 200. A non-200 means something
    // outside the contract went wrong, so it falls through to the fixture.
    const res = await fetch(`${API_BASE.replace(/\/$/, '')}/api/analyze`, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ address, max_hops: maxHops }),
    });
    if (!res.ok) throw new Error(`Backend returned ${res.status} ${res.statusText}`);
    return { data: await res.json(), source: SOURCE_API };
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    return {
      data: sampleFixture,
      source: SOURCE_FIXTURE,
      reason: `Backend unreachable (${err.message}) — serving the local fixture.`,
    };
  }
}
