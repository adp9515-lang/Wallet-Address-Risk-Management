import { useId, useRef, useState } from 'react';

/**
 * A minimal tab set, following the WAI-ARIA tabs pattern.
 *
 * Hand-rolled rather than pulled from a library: this is ~40 lines of behaviour
 * against a project that ships four runtime dependencies, and the rest of the
 * app already hand-rolls its disclosures (Waterfall's table, SignalCard's
 * evidence) rather than importing a headless UI kit.
 *
 * Roving tabindex -- only the selected tab is in the tab order, and the arrow
 * keys move between tabs from there. Tabbing past the tablist lands in the
 * panel rather than walking through every tab, which is the whole point of the
 * pattern once there are more than two.
 *
 * Only the selected panel is mounted. These panels are self-contained cards
 * holding no state worth preserving across a switch, and keeping all three
 * mounted would leave the network graph's SVG in the document permanently.
 */
export default function Tabs({ tabs, label, initialId, className = '' }) {
  const [active, setActive] = useState(initialId ?? tabs[0]?.id);
  const base = useId();
  const refs = useRef({});

  const index = tabs.findIndex((t) => t.id === active);
  const current = tabs[index] ?? tabs[0];

  // Wraps at both ends, per the ARIA pattern.
  const select = (i) => {
    const next = tabs[(i + tabs.length) % tabs.length];
    setActive(next.id);
    refs.current[next.id]?.focus();
  };

  const onKeyDown = (e) => {
    const keys = {
      ArrowRight: () => select(index + 1),
      ArrowLeft: () => select(index - 1),
      Home: () => select(0),
      End: () => select(tabs.length - 1),
    };
    if (keys[e.key]) {
      e.preventDefault();
      keys[e.key]();
    }
  };

  return (
    <div className={className}>
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="flex gap-1 rounded-xl bg-slate-900/60 p-1 ring-1 ring-slate-800"
      >
        {tabs.map((tab) => {
          const selected = tab.id === active;
          const { Icon } = tab;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                refs.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`${base}-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(tab.id)}
              // min-h-11 is the 44px touch target; flex-1 keeps the three
              // equal-width so the control reads as a segmented switch.
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 ${
                selected
                  ? 'bg-slate-800 text-slate-100 ring-1 ring-slate-700'
                  : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
              }`}
            >
              {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* tabIndex on the panel so it is reachable after a switch even when the
          active panel holds nothing focusable -- the profile tab is all text. */}
      <div
        role="tabpanel"
        id={`${base}-panel-${current.id}`}
        aria-labelledby={`${base}-tab-${current.id}`}
        tabIndex={0}
        className="mt-4 rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
      >
        {current.panel}
      </div>
    </div>
  );
}
