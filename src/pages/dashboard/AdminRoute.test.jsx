import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AdminRoute from './AdminRoute';
import { summarize } from './adminMetrics';

let auth = { isAdmin: true, isLoading: false };
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../services/api', () => ({ getAdminMetrics: vi.fn() }));
import { getAdminMetrics } from '../../services/api';

const DAYS = [
  { day: '2026-12-12', runs: 2, latency_p95_ms: 9000, tokens: 1000, web_fallback_rate: 0.5, errors: 1, ratings: 2, thumbs_down_rate: 0.5 },
  { day: '2026-12-13', runs: 6, latency_p95_ms: 4000, tokens: 3000, web_fallback_rate: 0.0, errors: 0, ratings: 0, thumbs_down_rate: null },
];

function renderAt() {
  return render(
    <MemoryRouter initialEntries={['/dashboard/admin']}>
      <Routes>
        <Route path="/dashboard/admin" element={<AdminRoute />} />
        <Route path="/dashboard/overview" element={<div>Overview page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  auth = { isAdmin: true, isLoading: false };
  getAdminMetrics.mockResolvedValue({ data: { days: DAYS, since_startup: { responses_429: 3, responses_5xx: 1 } } });
});

describe('AdminRoute', () => {
  it('shows totals and per-day bars for admins', async () => {
    renderAt();
    expect(await screen.findByText('Chat answers')).toBeInTheDocument();
    expect(getAdminMetrics).toHaveBeenCalledWith(7);
    expect(screen.getByText('8')).toBeInTheDocument();          // 2 + 6 answers
    expect(screen.getAllByText('9.0 s').length).toBeGreaterThan(0);   // slowest daily p95 (tile and bar)
    expect(screen.getByText('3 × 429, 1 × 5xx since restart')).toBeInTheDocument();
    expect(screen.getByText('Tokens per day')).toBeInTheDocument();
  });

  it('sends non-admins back to the overview without asking for metrics', async () => {
    auth = { isAdmin: false, isLoading: false };
    renderAt();
    expect(await screen.findByText('Overview page')).toBeInTheDocument();
    expect(getAdminMetrics).not.toHaveBeenCalled();
  });

  it('shows the error when metrics cannot be loaded', async () => {
    getAdminMetrics.mockRejectedValue(new Error('Only administrators can view metrics.'));
    renderAt();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Only administrators'));
  });
});

describe('summarize', () => {
  it('weights rates by the answers or ratings they come from', () => {
    const totals = summarize(DAYS);
    expect(totals.runs).toBe(8);
    expect(totals.webFallbackRate).toBeCloseTo(1 / 8);   // (0.5*2 + 0*6) / 8
    expect(totals.thumbsDownRate).toBe(0.5);             // the day with no ratings is ignored
    expect(totals.worstP95).toBe(9000);
  });
});
