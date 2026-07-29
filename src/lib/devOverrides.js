/**
 * TEMPORARY -- dev-only response overrides. DELETE THIS FILE BEFORE THURSDAY.
 *
 * Removal is one import and one call site in App.jsx, plus this file.
 *
 * There is no backend yet, so two states the UI has to handle correctly cannot
 * be produced for real: `degraded: true` and `cached: true`. The fixture is
 * committed with both false, and editing it to check the UI means either
 * remembering to revert or shipping a fixture that no longer matches what the
 * backend will actually send on the happy path.
 *
 * So these force the states from the URL instead, and only ever in a dev build:
 *
 *   ?degraded=1   degraded response carrying sample warnings
 *   ?degraded=1&warnings=  degraded with an EMPTY warnings array (legal, and
 *                          the case the banner is most likely to get wrong)
 *   ?cached=1     cached response, for the badge
 *   ?noedges=1    nodes with no flows between them
 *   ?nograph=1    no graph at all
 *   ?notaint=1    no taint paths found
 *
 * `import.meta.env.DEV` is statically false in a production build, so the whole
 * body is dead code that Vite drops -- the query params do nothing in `npm run
 * build` output even if this file outlives Thursday. That is a backstop, not a
 * reason to keep it.
 */

/** Stand-in warnings, written to look like something the backend would send. */
const SAMPLE_WARNINGS = [
  'Ransomwhere dataset unavailable (HTTP 503) — ransomware signals were skipped for this address.',
  'Esplora returned only the 25 most recent transactions; counterparty analysis is partial.',
];

export function applyDevOverrides(payload) {
  if (!import.meta.env?.DEV || !payload) return payload;
  if (typeof window === 'undefined') return payload;

  const params = new URLSearchParams(window.location.search);
  const on = (name) => params.get(name) === '1';

  const flags = ['degraded', 'cached', 'noedges', 'nograph', 'notaint'];
  if (!flags.some(on)) return payload;

  const next = { ...payload };

  if (on('degraded')) {
    next.degraded = true;
    // `?warnings=` (present but empty) exercises the empty-list branch.
    next.warnings = params.get('warnings') === '' ? [] : SAMPLE_WARNINGS;
  }
  if (on('cached')) next.cached = true;

  // Empty states. The fixture is fully populated, so these are the only way to
  // see what an address with nothing to show actually looks like.
  if (on('noedges')) next.graph = { ...next.graph, edges: [] };
  if (on('nograph')) next.graph = { nodes: [], edges: [] };
  if (on('notaint')) next.taint_paths = [];

  return next;
}
