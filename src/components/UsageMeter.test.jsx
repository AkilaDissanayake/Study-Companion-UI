import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import UsageMeter from './UsageMeter';

vi.mock('../services/api', () => ({ getUsage: vi.fn() }));
import { getUsage } from '../services/api';

beforeEach(() => vi.clearAllMocks());

describe('UsageMeter', () => {
  it('shows the share of today\'s budget used', async () => {
    getUsage.mockResolvedValue({ used_today: 75000, daily_budget: 300000, unlimited: false, remaining: 225000 });
    render(<UsageMeter />);
    expect(await screen.findByText("25% of today's AI budget used")).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: 'AI usage today' })).toHaveAttribute('aria-valuenow', '75000');
  });

  it('says when the limit is reached', async () => {
    getUsage.mockResolvedValue({ used_today: 310000, daily_budget: 300000, unlimited: false, remaining: 0 });
    render(<UsageMeter />);
    expect(await screen.findByText(/Daily AI limit reached/)).toBeInTheDocument();
  });

  it('shows nothing for unlimited plans or when usage cannot be loaded', async () => {
    getUsage.mockResolvedValue({ used_today: 5, daily_budget: 0, unlimited: true, remaining: null });
    const { container, rerender } = render(<UsageMeter refreshKey={1} />);
    await Promise.resolve();
    expect(container).toBeEmptyDOMElement();
    getUsage.mockRejectedValue(new Error('offline'));
    rerender(<UsageMeter refreshKey={2} />);
    await Promise.resolve();
    expect(container).toBeEmptyDOMElement();
  });

  it('refetches when refreshKey changes', async () => {
    getUsage.mockResolvedValue({ used_today: 1, daily_budget: 100, unlimited: false, remaining: 99 });
    const { rerender } = render(<UsageMeter refreshKey={0} />);
    await screen.findByText(/1% of today/);
    rerender(<UsageMeter refreshKey={1} />);
    expect(getUsage).toHaveBeenCalledTimes(2);
  });
});
