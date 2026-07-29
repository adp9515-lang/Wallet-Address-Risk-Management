import { Activity, ArrowDownLeft, ArrowUpRight, CalendarClock, Users, Wallet } from 'lucide-react';

import { formatBtcAmount, formatCount, formatDate } from '../lib/format.js';

/**
 * The `profile` object: what this address has actually done on-chain.
 *
 * This is the raw activity the signals were derived FROM, which is why it sits
 * near the bottom -- a reader arrives at the score first, then drills into the
 * signals, and only then asks "what does this address look like?". Several
 * signals quote these exact numbers in their evidence (the funnel pattern cites
 * unique_senders, unique_recipients and balance; the burst pattern cites the
 * first_seen window), so the two have to agree on screen.
 *
 * BTC amounts are rounded for display by lib/format.js. The fixture's
 * total_received is 7.99999999, which is float accumulation in the backend, not
 * a meaningfully precise number -- printing it raw makes the reader do the
 * rounding in their head and invites them to distrust the rest of the page.
 * Scoring never sees these strings.
 */

const MISSING = <span className="text-slate-600 italic">Not recorded</span>;

/** One stat. `value` is already formatted, or null when the field is absent. */
function Stat({ Icon, label, value, hint }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-xs text-slate-500">
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {label}
      </dt>
      {/* Wraps rather than truncates. A clipped "Mar 1, 2024, 12:00 PM UTC" is
          the one value on this card a reader cannot reconstruct from context. */}
      <dd className="mt-1 text-sm font-medium tabular-nums text-slate-200" title={hint}>
        {value ?? MISSING}
      </dd>
    </div>
  );
}

export default function ProfileStats({ profile }) {
  if (!profile) return null;

  const {
    first_seen,
    last_seen,
    tx_count,
    total_received,
    total_sent,
    balance,
    unique_senders,
    unique_recipients,
    active_days,
  } = profile;

  return (
    <section
      className="rounded-2xl bg-slate-900/60 p-5 ring-1 ring-slate-800"
      aria-label="Address activity profile"
    >
      <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
        Address profile
      </h2>
      <p className="mt-1 text-xs text-slate-500">
        On-chain activity the signals above were derived from. Amounts are rounded for display.
      </p>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3 lg:grid-cols-5">
        {/* The two dates carry their raw ISO value on the <time> element, so a
            copy-paste out of the page is still machine-readable. */}
        <Stat
          Icon={CalendarClock}
          label="First seen"
          value={
            first_seen ? <time dateTime={first_seen}>{formatDate(first_seen)}</time> : null
          }
          hint={first_seen ?? undefined}
        />
        <Stat
          Icon={CalendarClock}
          label="Last seen"
          value={last_seen ? <time dateTime={last_seen}>{formatDate(last_seen)}</time> : null}
          hint={last_seen ?? undefined}
        />
        <Stat Icon={Activity} label="Transactions" value={formatCount(tx_count)} />
        <Stat Icon={Activity} label="Active days" value={formatCount(active_days)} />
        <Stat
          Icon={Wallet}
          label="Balance"
          value={formatBtcAmount(balance)}
          hint={balance === null || balance === undefined ? undefined : `${balance} BTC`}
        />

        <Stat
          Icon={ArrowDownLeft}
          label="Total received"
          value={formatBtcAmount(total_received)}
          hint={
            total_received === null || total_received === undefined
              ? undefined
              : `${total_received} BTC`
          }
        />
        <Stat
          Icon={ArrowUpRight}
          label="Total sent"
          value={formatBtcAmount(total_sent)}
          hint={total_sent === null || total_sent === undefined ? undefined : `${total_sent} BTC`}
        />
        <Stat Icon={Users} label="Unique senders" value={formatCount(unique_senders)} />
        <Stat Icon={Users} label="Unique recipients" value={formatCount(unique_recipients)} />
      </dl>
    </section>
  );
}
