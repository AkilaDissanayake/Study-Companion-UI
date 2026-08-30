import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ChatTab from './ChatTab';
import { AuthProvider } from '../context/AuthContext';
import * as api from '../services/api';

vi.mock('../services/api');

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function renderChatTab() {
  return render(
    <AuthProvider>
      <ChatTab activeSessionId={null} setActiveSessionId={() => {}} setRefreshSidebarTrigger={() => {}} />
    </AuthProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ChatTab streaming send flow', () => {
  it('renders streamed tokens incrementally (not all at once) and settles into the final text', async () => {
    api.sendChatMessage.mockImplementation(async (question, sessionId, { onToken, onDone }) => {
      await wait(50); // leaves a moment where the "thinking" indicator is visible pre-first-token
      onToken('Hello ');
      await wait(200); // gives the ~70ms throttled flush a chance to render this chunk alone
      onToken('world!');
      onDone({ session_id: 'session-xyz', status: 'CORRECT', used_tools: false });
    });

    renderChatTab();

    fireEvent.change(screen.getByLabelText('Chat message'), { target: { value: 'Explain mitosis' } });
    fireEvent.click(screen.getByLabelText('Send message'));

    // Thinking indicator shows while waiting for the first token.
    expect(screen.getByRole('status', { name: /AI Tutor is thinking/i })).toBeInTheDocument();

    // The first chunk renders on its own before the second one arrives.
    await waitFor(() => expect(screen.getByText('Hello', { exact: false })).toBeInTheDocument());
    expect(screen.queryByText(/world!/)).not.toBeInTheDocument();

    // Full text settles once the stream completes.
    await waitFor(() => expect(screen.getByText('Hello world!')).toBeInTheDocument());
    expect(screen.queryByRole('status', { name: /AI Tutor is thinking/i })).not.toBeInTheDocument();
  });

  it('captures the streamed session id and reuses it on the next send', async () => {
    api.sendChatMessage.mockImplementation(async (question, sessionId, { onToken, onDone }) => {
      onToken('Sure, here you go.');
      onDone({ session_id: 'session-xyz', status: 'BYPASSED_CRAG', used_tools: false });
    });

    renderChatTab();

    fireEvent.change(screen.getByLabelText('Chat message'), { target: { value: 'Hi' } });
    fireEvent.click(screen.getByLabelText('Send message'));

    await waitFor(() => expect(screen.getByText('Sure, here you go.')).toBeInTheDocument());
    expect(api.sendChatMessage).toHaveBeenNthCalledWith(1, 'Hi', null, expect.any(Object));

    fireEvent.change(screen.getByLabelText('Chat message'), { target: { value: 'And mitochondria?' } });
    fireEvent.click(screen.getByLabelText('Send message'));

    await waitFor(() => expect(api.sendChatMessage).toHaveBeenCalledTimes(2));
    expect(api.sendChatMessage).toHaveBeenNthCalledWith(2, 'And mitochondria?', 'session-xyz', expect.any(Object));
  });

  it('shows an error bubble when the stream rejects', async () => {
    api.sendChatMessage.mockRejectedValue(new Error('Internal Server Error'));

    renderChatTab();

    fireEvent.change(screen.getByLabelText('Chat message'), { target: { value: 'Hi' } });
    fireEvent.click(screen.getByLabelText('Send message'));

    await waitFor(() => expect(screen.getByText(/System Error/i)).toBeInTheDocument());
    expect(screen.getByText(/Internal Server Error/i)).toBeInTheDocument();
  });
});
