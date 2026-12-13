/**
 * @file AdminRoute.jsx
 * @description Operational metrics for admins (users.is_admin), from
 * GET /admin/metrics: chat answers, latency, tokens, web fallback, errors and
 * answer ratings per UTC day. Non-admins are sent back to the overview.
 */
import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getAdminMetrics } from '../../services/api';
import { Card } from '../../components/ui';
import { summarize } from './adminMetrics';

const RANGES = [7, 14, 30];

const pct = (v) => (v == null ? '—' : `${Math.round(v * 100)}%`);
const secs = (ms) => (ms == null ? '—' : `${(ms / 1000).toFixed(1)} s`);
const num = (v) => (v == null ? '—' : v.toLocaleString());

function Stat({ label, value, hint }) {
  return (
    <Card padding="var(--space-4)">
      <div style={{ fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)' }}>{label}</div>
      <div style={{ fontSize: '1.6rem', fontWeight: 600, color: 'var(--color-text-primary)', fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {hint && <div style={{ fontSize: 'var(--font-size-caption, 12px)', color: 'var(--color-text-tertiary)' }}>{hint}</div>}
    </Card>
  );
}

/** One horizontal bar per day; the label column keeps exact values readable. */
function DailyBars({ title, days, valueKey, format }) {
  const max = Math.max(1, ...days.map((d) => d[valueKey] || 0));
  return (
    <Card padding="var(--space-4)">
      <h3 style={{ margin: '0 0 var(--space-3)', fontSize: 'var(--font-size-body)', fontWeight: 600 }}>{title}</h3>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
        {days.map((d) => (
          <li key={d.day} style={{ display: 'grid', gridTemplateColumns: '84px 1fr 72px', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{d.day.slice(5)}</span>
            <span aria-hidden="true" style={{ height: 10, borderRadius: 4, background: 'var(--color-surface-hover)' }}>
              <span style={{ display: 'block', height: '100%', borderRadius: 4, width: `${((d[valueKey] || 0) / max) * 100}%`, background: 'var(--color-primary-500)' }} />
            </span>
            <span style={{ fontSize: 12, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{format(d[valueKey])}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function AdminRoute() {
  const { isAdmin, isLoading: isAuthLoading } = useAuth();
  const [range, setRange] = useState(7);
  const [metrics, setMetrics] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    getAdminMetrics(range)
      .then((res) => { if (!cancelled) { setMetrics(res.data); setError(''); } })
      .catch((err) => { if (!cancelled) setError(err.message || 'Could not load metrics.'); });
    return () => { cancelled = true; };
  }, [isAdmin, range]);

  if (isAuthLoading) return null;
  if (!isAdmin) return <Navigate to="/dashboard/overview" replace />;

  const days = metrics?.days || [];
  const totals = summarize(days);
  const startup = metrics?.since_startup;

  return (
    <div style={{ padding: 'var(--space-6)', display: 'grid', gap: 'var(--space-4)', maxWidth: 1100 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Admin metrics</h1>
        <div role="group" aria-label="Period" style={{ display: 'flex', gap: 4 }}>
          {RANGES.map((r) => (
            <button key={r} type="button" className="feedback-chip" aria-pressed={range === r} onClick={() => setRange(r)}>
              {r} days
            </button>
          ))}
        </div>
      </div>

      {error && <Card padding="var(--space-4)" role="alert">{error}</Card>}
      {!metrics && !error && <p>Loading metrics…</p>}

      {metrics && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 'var(--space-3)' }}>
            <Stat label="Chat answers" value={num(totals.runs)} hint={`last ${range} days`} />
            <Stat label="Slowest daily p95" value={secs(totals.worstP95)} />
            <Stat label="Tokens" value={num(totals.tokens)} />
            <Stat label="Web fallback" value={pct(totals.webFallbackRate)} hint="share of answers" />
            <Stat label="Thumbs down" value={pct(totals.thumbsDownRate)} hint={`${num(totals.ratings)} ratings`} />
            <Stat label="Errors" value={num(totals.errors)}
              hint={startup ? `${startup.responses_429} × 429, ${startup.responses_5xx} × 5xx since restart` : undefined} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 'var(--space-3)' }}>
            <DailyBars title="Chat answers per day" days={days} valueKey="runs" format={num} />
            <DailyBars title="Tokens per day" days={days} valueKey="tokens" format={num} />
            <DailyBars title="p95 latency per day" days={days} valueKey="latency_p95_ms" format={secs} />
            <DailyBars title="Thumbs-down rate per day" days={days} valueKey="thumbs_down_rate" format={pct} />
          </div>
        </>
      )}
    </div>
  );
}
