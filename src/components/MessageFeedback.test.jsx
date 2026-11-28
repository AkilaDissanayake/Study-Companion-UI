import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import MessageFeedback from './MessageFeedback';
import ChatMessage from './ChatMessage';

vi.mock('../services/api', () => ({
  submitMessageFeedback: vi.fn().mockResolvedValue({}),
  clearMessageFeedback: vi.fn().mockResolvedValue({}),
  downloadFileBlob: vi.fn(),
}));

const notifyError = vi.fn();
vi.mock('../context/NotificationContext', () => ({
  useNotify: () => ({ error: notifyError, success: vi.fn() }),
}));

import { submitMessageFeedback, clearMessageFeedback } from '../services/api';

// Mirrors ChatTab: feedback lives in the parent and flows back down as a prop.
function Harness({ initial = null }) {
  const [feedback, setFeedback] = useState(initial);
  return <MessageFeedback sessionId="s-1" messageId="m-1" feedback={feedback} onChange={setFeedback} />;
}

beforeEach(() => {
  vi.clearAllMocks();
  submitMessageFeedback.mockResolvedValue({});
  clearMessageFeedback.mockResolvedValue({});
});

describe('MessageFeedback', () => {
  it('saves a thumbs up and clears it when clicked again', async () => {
    render(<Harness />);
    const up = screen.getByRole('button', { name: 'Helpful' });

    fireEvent.click(up);
    expect(up).toHaveAttribute('aria-pressed', 'true');
    expect(submitMessageFeedback).toHaveBeenCalledWith('s-1', 'm-1', { rating: 'up', reasons: [], comment: null });
    await waitFor(() => expect(screen.getByText('Thanks for your feedback!')).toBeInTheDocument());

    fireEvent.click(up);
    expect(up).toHaveAttribute('aria-pressed', 'false');
    await waitFor(() => expect(clearMessageFeedback).toHaveBeenCalledWith('s-1', 'm-1'));
  });

  it('thumbs down saves immediately, opens the panel, and submits chosen reasons + comment', async () => {
    render(<Harness />);

    fireEvent.click(screen.getByRole('button', { name: 'Not helpful' }));
    expect(submitMessageFeedback).toHaveBeenCalledWith('s-1', 'm-1', { rating: 'down', reasons: [], comment: null });
    expect(screen.getByText('What went wrong?')).toBeInTheDocument();

    const submit = screen.getByRole('button', { name: 'Submit' });
    expect(submit).toBeDisabled();

    const chip = screen.getByRole('button', { name: 'Not accurate' });
    expect(chip).toHaveFocus();
    fireEvent.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    fireEvent.change(screen.getByLabelText('Anything else? (optional)'), { target: { value: ' Wrong formula ' } });

    fireEvent.click(submit);

    await waitFor(() => expect(screen.queryByText('What went wrong?')).not.toBeInTheDocument());
    expect(submitMessageFeedback).toHaveBeenLastCalledWith('s-1', 'm-1', {
      rating: 'down', reasons: ['inaccurate'], comment: 'Wrong formula',
    });
    expect(screen.getByText('Thanks for your feedback!')).toBeInTheDocument();
  });

  it('Skip and Escape close the panel but keep the thumbs-down rating', async () => {
    render(<Harness />);
    const down = screen.getByRole('button', { name: 'Not helpful' });

    fireEvent.click(down);
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.queryByText('What went wrong?')).not.toBeInTheDocument();
    expect(down).toHaveAttribute('aria-pressed', 'true');
    expect(down).toHaveFocus();

    // Re-open via a fresh thumbs-down (clear, then down again), then dismiss with Escape.
    fireEvent.click(down);
    await waitFor(() => expect(clearMessageFeedback).toHaveBeenCalled());
    fireEvent.click(down);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Not accurate' }), { key: 'Escape' });
    expect(screen.queryByText('What went wrong?')).not.toBeInTheDocument();
    expect(down).toHaveAttribute('aria-pressed', 'true');
  });

  it('restores feedback loaded from history', () => {
    render(<Harness initial={{ rating: 'down', reasons: ['unclear'], comment: null }} />);
    expect(screen.getByRole('button', { name: 'Not helpful' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('What went wrong?')).not.toBeInTheDocument();
  });

  it('reverts and shows an error toast when saving fails', async () => {
    submitMessageFeedback.mockRejectedValueOnce(new Error('Network error'));
    render(<Harness />);
    const up = screen.getByRole('button', { name: 'Helpful' });

    fireEvent.click(up);

    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Network error'));
    expect(up).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('ChatMessage feedback visibility', () => {
  const base = { role: 'bot', text: 'Answer', sessionId: 's-1', messageId: 'm-1', onFeedbackChange: vi.fn() };

  it('shows thumbs on a saved bot answer', () => {
    render(<ChatMessage {...base} />);
    expect(screen.getByRole('button', { name: 'Helpful' })).toBeInTheDocument();
  });

  it.each([
    ['while streaming', { isStreaming: true }],
    ['on error bubbles', { isError: true, messageId: 'error-1' }],
    ['before the server id arrives', { messageId: 'bot-123' }],
    ['on user messages', { role: 'user' }],
  ])('hides thumbs %s', (_, props) => {
    render(<ChatMessage {...base} {...props} />);
    expect(screen.queryByRole('button', { name: 'Helpful' })).not.toBeInTheDocument();
  });
});
