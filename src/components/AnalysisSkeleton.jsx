/**
 * Placeholder for the dial, the waterfall, the signal list and the details
 * tabs while an analysis is in flight.
 *
 * A live analysis takes 10-20 seconds (contract.md), which is long enough that
 * a spinner alone reads as a hang. The skeleton holds the shape of the answer
 * so the page does not jump when it arrives, and the duration note tells the
 * reader the wait is expected rather than broken.
 *
 * It replaces the results rather than overlaying them: the previous address's
 * dial left visible under a spinner is a wrong number on screen, and this app
 * has exactly one job -- being right about a number.
 */

const Shimmer = ({ className = '' }) => (
  <div className={`animate-pulse rounded bg-slate-800/70 ${className}`} />
);

/** Bar heights for the fake waterfall. Descending, like the real one. */
const BAR_HEIGHTS = ['h-40', 'h-32', 'h-28', 'h-20', 'h-16', 'h-12', 'h-10', 'h-8'];

export default function AnalysisSkeleton() {
  return (
    <div role="status" aria-live="polite" aria-label="Analysing address" className="mt-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:items-start">
        {/* Dial column */}
        <div className="space-y-4">
          <section className="rounded-2xl bg-slate-900/60 p-6 ring-1 ring-slate-800">
            <Shimmer className="h-3 w-24" />
            <div className="mx-auto mt-4 flex h-52 w-full max-w-64 items-center justify-center">
              <div className="h-40 w-40 animate-pulse rounded-full border-[16px] border-slate-800/70" />
            </div>
            <div className="mt-4 space-y-2 border-t border-slate-800 pt-3">
              {[0, 1, 2, 3].map((i) => (
                <Shimmer key={i} className="h-2.5 w-full" />
              ))}
            </div>

            <p className="mt-4 text-center text-xs leading-relaxed text-slate-400">
              This can take 10-20 seconds against live data.
            </p>
          </section>

          <section className="rounded-2xl bg-slate-900/60 p-5 ring-1 ring-slate-800">
            <Shimmer className="h-3 w-32" />
            <div className="mt-4 space-y-3">
              {[0, 1, 2, 3, 4].map((i) => (
                <Shimmer key={i} className="h-2.5 w-full" />
              ))}
            </div>
          </section>
        </div>

        {/* Waterfall + signal list column */}
        <div className="space-y-6">
          <section className="rounded-2xl bg-slate-900/60 p-5 ring-1 ring-slate-800">
            <Shimmer className="h-3 w-40" />
            <div className="mt-6 flex h-[300px] items-end gap-3">
              {BAR_HEIGHTS.map((height, i) => (
                <div key={i} className="flex flex-1 flex-col justify-end">
                  <Shimmer className={height} />
                </div>
              ))}
            </div>
            <div className="mt-4 flex gap-3">
              {BAR_HEIGHTS.map((_, i) => (
                <Shimmer key={i} className="h-2 flex-1" />
              ))}
            </div>
          </section>

          {/* Collapsed-card shape: name, severity bar, the disclosure toggle.
              The explanation lives behind that toggle now, so a placeholder
              with two lines of body text would promise a taller card than
              actually arrives. */}
          <div className="space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <section key={i} className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                <Shimmer className="h-3.5 w-1/2" />
                <Shimmer className="mt-3 h-1.5 w-28" />
                <Shimmer className="mt-3 h-2.5 w-24" />
              </section>
            ))}
          </div>
        </div>
      </div>

      {/* Details tabs: the tablist is a fixed height, so holding its space
          keeps the results from shifting under the cursor when they land. */}
      <div className="mt-8 border-t border-slate-800 pt-6">
        <Shimmer className="h-3 w-16" />
        <div className="mt-3 flex gap-1 rounded-xl bg-slate-900/60 p-1 ring-1 ring-slate-800">
          {[0, 1, 2].map((i) => (
            <Shimmer key={i} className="h-11 flex-1" />
          ))}
        </div>
      </div>
    </div>
  );
}
