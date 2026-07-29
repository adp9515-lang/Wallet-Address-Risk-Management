import { Database } from 'lucide-react';

import { formatCount, formatDate } from '../lib/format.js';

/**
 * Provenance: which intel sources were loaded, how big each one was, and when
 * it was last pulled.
 *
 * Every number on this screen traces back to something listed here, so the
 * panel is deliberately a full card with a heading rather than a footnote --
 * "scored 82" is an assertion, "scored 82 against an OFAC list of 522 entries
 * retrieved this morning" is a citation, and only the second one survives being
 * asked "says who?".
 *
 * Staleness is the thing a reader actually needs from this panel: an OFAC list
 * pulled six months ago will happily miss a designation made last week. The
 * retrieved-at date is therefore given equal weight to the record count, not
 * tucked into a tooltip.
 */

export default function SourcePanel({ sources = [] }) {
  const list = Array.isArray(sources) ? sources : [];

  return (
    <section
      className="rounded-2xl bg-slate-900/60 p-5 ring-1 ring-slate-800"
      aria-label="Intelligence sources used"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
          Sources used
        </h2>
        {list.length > 0 && (
          <span className="text-xs tabular-nums text-slate-500">
            {list.length} {list.length === 1 ? 'dataset' : 'datasets'}
          </span>
        )}
      </div>
      <p className="mt-1 text-xs text-slate-500">
        Every finding on this page traces back to one of these.
      </p>

      {list.length === 0 ? (
        // Not the same as "no signals". No sources means nothing was checked,
        // which makes the score above meaningless rather than merely low.
        <p className="mt-4 text-sm text-amber-300/80">
          No sources were reported for this analysis. Treat the score above as unsupported.
        </p>
      ) : (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((source, i) => {
            const retrieved = formatDate(source?.retrieved_at);
            const records = formatCount(source?.records);

            return (
              <li
                key={source?.name ?? i}
                className="rounded-xl border border-slate-800 bg-slate-950/40 p-3"
              >
                <div className="flex items-start gap-2">
                  <Database className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium break-words text-slate-200">
                      {source?.name ?? 'Unnamed source'}
                    </p>

                    <p className="mt-1.5 text-xs text-slate-400">
                      {records === null ? (
                        <span className="text-slate-600 italic">record count not reported</span>
                      ) : (
                        <>
                          <span className="font-medium tabular-nums text-slate-300">{records}</span>{' '}
                          {records === '1' ? 'record' : 'records'}
                        </>
                      )}
                    </p>

                    <p className="mt-0.5 text-xs text-slate-500">
                      {retrieved ? (
                        <>
                          retrieved{' '}
                          <time dateTime={source.retrieved_at} title={source.retrieved_at}>
                            {retrieved}
                          </time>
                        </>
                      ) : (
                        // contract.md: behavioural heuristics have no external
                        // source, so no retrieval time either. That is expected,
                        // not a gap -- word it so it does not read as an error.
                        <span className="italic">computed locally, not retrieved</span>
                      )}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
