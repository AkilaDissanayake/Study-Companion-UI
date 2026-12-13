// Helpers for AdminRoute (kept apart so the page file only exports components).

/** Totals over the period: sums, and averages weighted by each day's runs or ratings. */
export function summarize(days) {
  const sum = (key) => days.reduce((total, d) => total + (d[key] || 0), 0);
  const weighted = (key, weight) => {
    const w = days.filter((d) => d[key] != null).reduce((t, d) => t + d[weight], 0);
    return w ? days.reduce((t, d) => t + (d[key] != null ? d[key] * d[weight] : 0), 0) / w : null;
  };
  const p95s = days.map((d) => d.latency_p95_ms).filter((v) => v != null);
  return {
    runs: sum('runs'),
    tokens: sum('tokens'),
    errors: sum('errors'),
    ratings: sum('ratings'),
    webFallbackRate: weighted('web_fallback_rate', 'runs'),
    thumbsDownRate: weighted('thumbs_down_rate', 'ratings'),
    worstP95: p95s.length ? Math.max(...p95s) : null,
  };
}
