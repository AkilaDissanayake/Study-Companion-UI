import { describe, it, expect, vi, afterEach } from 'vitest';
import { sendChatMessage } from './api';

/**
 * Builds a fake fetch Response whose body is a ReadableStream emitting the
 * given raw text chunks (already-encoded SSE frames), to exercise
 * sendChatMessage's own stream-reading/parsing logic without a real server.
 */
function makeStreamResponse(rawChunks, { ok = true, status = 200 } = {}) {
  const encoder = new TextEncoder();
  let index = 0;
  const body = new ReadableStream({
    pull(controller) {
      if (index < rawChunks.length) {
        controller.enqueue(encoder.encode(rawChunks[index]));
        index += 1;
      } else {
        controller.close();
      }
    },
  });
  return { ok, status, body, json: async () => ({}) };
}

function sseFrame(payload) {
  return `data: ${JSON.stringify(payload)}\n\n`;
}

describe('sendChatMessage (streaming)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls onToken for each token frame in order, then onDone once at the end', async () => {
    const raw =
      sseFrame({ type: 'token', content: 'Hello ' }) +
      sseFrame({ type: 'token', content: 'world!' }) +
      sseFrame({ type: 'done', session_id: 'abc', status: 'CORRECT', used_tools: false });

    // Split the raw text mid-frame so the reassembly/buffering logic gets exercised too.
    const splitPoint = raw.indexOf('world');
    const chunks = [raw.slice(0, splitPoint), raw.slice(splitPoint)];

    globalThis.fetch = vi.fn().mockResolvedValue(makeStreamResponse(chunks));

    const onToken = vi.fn();
    const onDone = vi.fn();

    await sendChatMessage('hi', null, { onToken, onDone });

    expect(onToken).toHaveBeenCalledTimes(2);
    expect(onToken).toHaveBeenNthCalledWith(1, 'Hello ');
    expect(onToken).toHaveBeenNthCalledWith(2, 'world!');
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith({
      type: 'done',
      session_id: 'abc',
      status: 'CORRECT',
      used_tools: false,
    });
  });

  it('throws an ApiError on a non-OK HTTP response', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ detail: 'Not authenticated. Missing session token.' }),
    });

    await expect(sendChatMessage('hi', null, {})).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      message: 'Not authenticated. Missing session token.',
    });
  });

  it('throws a network ApiError when fetch itself rejects', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(sendChatMessage('hi', null, {})).rejects.toMatchObject({
      name: 'ApiError',
      isNetworkError: true,
    });
  });

  it('throws an ApiError when the stream itself emits an error frame', async () => {
    const raw = sseFrame({ type: 'error', message: 'Internal Server Error' });
    globalThis.fetch = vi.fn().mockResolvedValue(makeStreamResponse([raw]));

    await expect(sendChatMessage('hi', null, {})).rejects.toMatchObject({
      name: 'ApiError',
      message: 'Internal Server Error',
    });
  });
});
