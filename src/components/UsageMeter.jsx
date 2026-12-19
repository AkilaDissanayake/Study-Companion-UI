/**
 * @file UsageMeter.jsx
 * @description Today's AI usage against the daily token budget (GET /usage),
 * shown under the chat input. Refetched whenever `refreshKey` changes, e.g.
 * after each answer or when the limit is hit. Renders nothing until usage is
 * known, and nothing for unlimited plans.
 */
import { useEffect, useState } from 'react';
import { getUsage } from '../services/api';

export default function UsageMeter({ refreshKey = 0 }) {
  const [usage, setUsage] = useState(null);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve(getUsage())
      .then((data) => { if (!cancelled && data && typeof data.used_today === 'number') setUsage(data); })
      .catch(() => {});   // a glanceable hint, never an error state
    return () => { cancelled = true; };
  }, [refreshKey]);

  if (!usage || usage.unlimited) return null;

  const share = Math.min(1, usage.used_today / Math.max(1, usage.daily_budget));
  const exhausted = usage.remaining === 0;
  const color = exhausted ? 'var(--color-danger)' : share >= 0.8 ? 'var(--color-warning, #b45309)' : 'var(--color-primary-500)';

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, fontSize: 12, color: 'var(--color-text-tertiary)' }}>
      <div
        role="meter"
        aria-label="AI usage today"
        aria-valuemin={0}
        aria-valuemax={usage.daily_budget}
        aria-valuenow={Math.min(usage.used_today, usage.daily_budget)}
        style={{ flex: '0 0 120px', height: 6, borderRadius: 3, background: 'var(--color-surface-hover)', overflow: 'hidden' }}
      >
        <div style={{ width: `${share * 100}%`, height: '100%', background: color }} />
      </div>
      <span>
        {exhausted
          ? 'Daily AI limit reached. It resets at midnight UTC.'
          : `${Math.round(share * 100)}% of today's AI budget used`}
      </span>
    </div>
  );
}
