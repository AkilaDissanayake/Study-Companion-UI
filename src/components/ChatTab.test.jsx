import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import ChatRoute from '../pages/dashboard/ChatRoute';
import { AuthProvider } from '../context/AuthContext';
import * as api from '../services/api';

vi.mock('../services/api');

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Shows the current URL and navigates the way the sidebar's chat list does.
function RouterHarness() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <div data-testid="location">{location.pathname + location.search}</div>
      <button type="button" onClick={() => navigate('/dashboard/chat?session=chat-B')}>Open chat B</button>
    </>
  );
}

// Rendered through ChatRoute, so the URL (?session=) behaves as in the app.
function renderChat(path = '/dashboard/chat') {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <ChatRoute />
        <RouterHarness />
      </MemoryRouter>
    </AuthProvider>
  );
}

const currentUrl = () => screen.getByTestId('location').textContent;

async function send(text) {
  fireEvent.change(screen.getByLabelText('Chat message'), { target: { value: text } });
  await waitFor(() => expect(screen.getByLabelText('Send message')).not.toBeDisabled());
  fireEvent.click(screen.getByLabelText('Send message'));
}

beforeEach(() => {
  vi.clearAllMocks();
  api.getChatHistory.mockImplementation(async (sessionId) => ({
    data: {
      chat_state: [
        { id: `${sessionId}-q`, role: 'user', text: `Earlier question in ${sessionId}` },
        { id: `${sessionId}-a`, role: 'bot', text: `Earlier answer in ${sessionId}`, feedback: null },
      ],
    },
  }));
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

    renderChat();
    await send('Explain mitosis');

    // Thinking indicator shows while waiting for the first token.
    expect(screen.getByRole('status', { name: /AI Tutor is thinking/i })).toBeInTheDocument();

    // The first chunk renders on its own before the second one arrives.
    await waitFor(() => expect(screen.getByText('Hello', { exact: false })).toBeInTheDocument());
    expect(screen.queryByText(/world!/)).not.toBeInTheDocument();

    // Full text settles once the stream completes.
    await waitFor(() => expect(screen.getByText('Hello world!')).toBeInTheDocument());
    expect(screen.queryByRole('status', { name: /AI Tutor is thinking/i })).not.toBeInTheDocument();
  });

  it('puts a new chat’s id in the URL without reloading it, and reuses it on the next send', async () => {
    api.sendChatMessage.mockImplementation(async (question, sessionId, { onToken, onDone }) => {
      onToken('Sure, here you go.');
      onDone({ session_id: 'session-xyz', message_id: 'm-1', status: 'BYPASSED_CRAG', used_tools: false });
    });

    renderChat();
    await send('Hi');

    await waitFor(() => expect(screen.getByText('Sure, here you go.')).toBeInTheDocument());
    expect(api.sendChatMessage).toHaveBeenNthCalledWith(1, 'Hi', null, expect.any(Object));

    // The URL (and therefore the sidebar's chat list) learns about the new chat…
    await waitFor(() => expect(currentUrl()).toBe('/dashboard/chat?session=session-xyz'));
    // …without reloading, and replacing, the conversation already on screen.
    expect(api.getChatHistory).not.toHaveBeenCalled();
    expect(screen.getByText('Hi')).toBeInTheDocument();

    await send('And mitochondria?');
    await waitFor(() => expect(api.sendChatMessage).toHaveBeenCalledTimes(2));
    expect(api.sendChatMessage).toHaveBeenNthCalledWith(2, 'And mitochondria?', 'session-xyz', expect.any(Object));
  });

  it('sends the next message to the chat the user opened from the sidebar, not the previous one', async () => {
    api.sendChatMessage.mockImplementation(async (question, sessionId, { onToken, onDone }) => {
      onToken('Answer.');
      onDone({ session_id: sessionId, message_id: 'm-2', status: 'CORRECT', used_tools: false });
    });

    renderChat('/dashboard/chat?session=chat-A');
    await screen.findByText('Earlier answer in chat-A');

    fireEvent.click(screen.getByText('Open chat B'));
    await screen.findByText('Earlier answer in chat-B');
    expect(screen.queryByText('Earlier answer in chat-A')).not.toBeInTheDocument();

    await send('Follow-up');
    await waitFor(() => expect(api.sendChatMessage).toHaveBeenCalledTimes(1));
    expect(api.sendChatMessage).toHaveBeenCalledWith('Follow-up', 'chat-B', expect.any(Object));
  });

  it('New Chat clears the conversation, and the next message starts a new chat', async () => {
    api.sendChatMessage.mockImplementation(async (question, sessionId, { onToken }) => {
      onToken('Fresh answer.');
    });

    renderChat('/dashboard/chat?session=chat-A');
    await screen.findByText('Earlier answer in chat-A');

    fireEvent.click(screen.getByRole('button', { name: /New Chat/ }));
    await waitFor(() => expect(currentUrl()).toBe('/dashboard/chat'));
    expect(screen.queryByText('Earlier answer in chat-A')).not.toBeInTheDocument();

    await send('Fresh question');
    await waitFor(() => expect(api.sendChatMessage).toHaveBeenCalledWith('Fresh question', null, expect.any(Object)));
  });

  it('an answer that finishes after the user opened another chat does not pull them back', async () => {
    let finish;
    api.sendChatMessage.mockImplementation((question, sessionId, { onToken, onDone }) => new Promise((resolve) => {
      onToken('Partial answer');
      finish = () => {
        onDone({ session_id: 'session-late', message_id: 'm-3', status: 'CORRECT', used_tools: false });
        resolve();
      };
    }));

    renderChat();
    await send('Slow question');
    await screen.findByText('Partial answer');

    fireEvent.click(screen.getByText('Open chat B'));
    await screen.findByText('Earlier answer in chat-B');

    await act(async () => {
      finish();
      await wait(20);
    });

    expect(currentUrl()).toBe('/dashboard/chat?session=chat-B');
    expect(screen.queryByText('Partial answer')).not.toBeInTheDocument();
  });

  it('swaps in the server message id on done so the answer can be rated', async () => {
    api.sendChatMessage.mockImplementation(async (question, sessionId, { onToken, onDone }) => {
      onToken('Mitosis is cell division.');
      onDone({ session_id: 'session-xyz', message_id: 'msg-server-1', status: 'CORRECT', used_tools: false });
    });
    api.submitMessageFeedback.mockResolvedValue({});

    renderChat();
    await send('Explain mitosis');

    const up = await screen.findByRole('button', { name: 'Helpful' });
    fireEvent.click(up);

    expect(api.submitMessageFeedback).toHaveBeenCalledWith(
      'session-xyz', 'msg-server-1', { rating: 'up', reasons: [], comment: null }
    );
    await waitFor(() => expect(screen.getByText('Thanks for your feedback!')).toBeInTheDocument());
  });

  it('shows an error bubble when the stream rejects', async () => {
    api.sendChatMessage.mockRejectedValue(new Error('Internal Server Error'));

    renderChat();
    await send('Hi');

    await waitFor(() => expect(screen.getByText(/System Error/i)).toBeInTheDocument());
    expect(screen.getByText(/Internal Server Error/i)).toBeInTheDocument();
  });
});

describe('ChatTab daily limit', () => {
  it('shows the limit message instead of a connection error when the budget is used up', async () => {
    api.sendChatMessage.mockRejectedValue(Object.assign(new Error("You've reached today's AI usage limit. It resets at midnight UTC."), { status: 429 }));
    renderChat();
    await send('Explain entropy');
    expect(await screen.findByText(/Daily AI limit reached\./)).toBeInTheDocument();
    expect(screen.queryByText(/Connection failed/)).not.toBeInTheDocument();
  });
});
