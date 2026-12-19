import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { loginWithPassword, getSidebarChats, registerApiHandlers } from './api';

const onUnauthorized = vi.fn();

function respond(status, body) {
  globalThis.fetch = vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body });
}

beforeEach(() => {
  vi.clearAllMocks();
  registerApiHandlers({ onUnauthorized });
});
afterEach(() => { delete globalThis.fetch; });

describe('session-expired handling', () => {
  it('a wrong password is a login error, not an expired session', async () => {
    respond(401, { detail: { status: 'error', message: 'Invalid email or password.' } });
    await expect(loginWithPassword({ email: 'a@b.c', password: 'x' })).rejects.toMatchObject({ status: 401, message: 'Invalid email or password.' });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('an unverified email is not an expired session either', async () => {
    respond(403, { detail: { status: 'error', message: 'Please verify your email before logging in.' } });
    await expect(loginWithPassword({ email: 'a@b.c', password: 'x' })).rejects.toMatchObject({ status: 403 });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('a 401 on a signed-in request still reports the expired session', async () => {
    respond(401, { detail: 'Session token has expired. Please log in again.' });
    await expect(getSidebarChats()).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledWith(401);
  });
});
