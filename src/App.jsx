import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

import { SOURCE_FIXTURE, fetchAddressRisk } from './lib/api.js';
import { CATEGORIES, WEIGHT_MAX, WEIGHT_MIN, defaultWeights, scoreAddress } from './lib/scoring.js';
import NoSignals from './components/NoSignals.jsx';
import ScoreDial from './components/ScoreDial.jsx';
import SignalList from './components/SignalList.jsx';
import Waterfall from './components/Waterfall.jsx';

const CATEGORY_LABELS = {
  sanctions: 'Sanctions',
  ransomware: 'Ransomware',
  obfuscation: 'Obfuscation',
  transaction_profile: 'Transaction profile',
  counterparty: 'Counterparty',
};

/**
 * A range input that ignores the mouse wheel.
 *
 * Range inputs consume wheel events, so scrolling the page with the cursor over
 * a slider silently changes the weight -- and therefore the displayed score --
 * with no deliberate interaction. React registers wheel listeners passively at
 * the root, so preventDefault() only works from a directly attached
 * non-passive listener.
 */
function WeightSlider(props) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const blockWheel = (event) => event.preventDefault();
    el.addEventListener('wheel', blockWheel, { passive: false });
    return () => el.removeEventListener('wheel', blockWheel);
  }, []);

  return <input ref={ref} type="range" {...props} />;
}

/** Per-category weight sliders. Dropping one to 0 removes it from the average entirely. */
function WeightPanel({ weights, onChange, categories }) {
  const meta = Object.fromEntries(categories.map((c) => [c.category, c]));

  return (
    <section className="rounded-2xl bg-slate-900/60 p-5 ring-1 ring-slate-800">
      <h2 className="text-xs font-medium uppercase tracking-wider text-slate-400">Category weights</h2>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">
        Set a weight to 0 to drop that category from the score entirely.
      </p>

      <div className="mt-4 space-y-3">
        {CATEGORIES.map((category) => {
          const weight = weights[category];
          const info = meta[category];
          const muted = !info?.active;

          return (
            <div key={category}>
              <div className="flex items-baseline justify-between text-xs">
                <label htmlFor={`weight-${category}`} className={muted ? 'text-slate-600' : 'text-slate-300'}>
                  {CATEGORY_LABELS[category]}
                </label>
                <span className={`tabular-nums ${weight === 0 ? 'text-slate-600' : 'text-slate-400'}`}>
                  {weight.toFixed(1)}
                </span>
              </div>
              <WeightSlider
                id={`weight-${category}`}
                min={WEIGHT_MIN}
                max={WEIGHT_MAX}
                step={0.1}
                value={weight}
                onChange={(e) => onChange(category, Number(e.target.value))}
                className="mt-1 w-full accent-sky-500"
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default function App() {
  const [payload, setPayload] = useState(null);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [weights, setWeights] = useState(defaultWeights);

  useEffect(() => {
    const controller = new AbortController();
    // No address input yet -- today's scope is the fixture path only.
    fetchAddressRisk('fixture', { signal: controller.signal })
      .then(({ data, source, reason }) => {
        setPayload(data);
        setMeta({ source, reason });
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  const signals = payload?.signals ?? [];
  const result = useMemo(() => scoreAddress(signals, weights), [signals, weights]);
  const activeCount = result.categories.filter((c) => c.active).length;

  const setWeight = (category, value) => setWeights((w) => ({ ...w, [category]: value }));

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center gap-2 text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Loading signals…
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-slate-100">Bitcoin Address Risk</h1>
        <p className="mt-1 font-mono text-sm break-all text-slate-400">{payload?.address}</p>
        {meta?.source === SOURCE_FIXTURE && (
          <p className="mt-1 text-xs text-slate-500">{meta.reason}</p>
        )}
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-4 lg:sticky lg:top-8">
          <ScoreDial
            score={result.finalScore}
            band={result.band}
            activeCategories={activeCount}
            totalCategories={CATEGORIES.length}
          />
          <WeightPanel weights={weights} onChange={setWeight} categories={result.categories} />
        </div>

        {/* Both panels own an empty state so each is correct on its own, but
            stacking two identical "no risk indicators" cards would be silly --
            with nothing to show, the column renders it once. */}
        <div className="space-y-6">
          {signals.length === 0 ? (
            <NoSignals />
          ) : (
            <>
              <Waterfall contributions={result.contributions} finalScore={result.finalScore} />
              <SignalList signals={signals} categories={result.categories} />
            </>
          )}
        </div>
      </div>
    </main>
  );
}
