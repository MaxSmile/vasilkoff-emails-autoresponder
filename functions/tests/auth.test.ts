import type { CallableRequest, HttpsError } from 'firebase-functions/v2/https';
import { describe, expect, it, vi } from 'vitest';
import { assertAdmin } from '../src/util/auth';

const request = (uid?: string) =>
  ({ auth: uid ? { uid } : undefined, data: {} }) as CallableRequest<Record<string, never>>;

describe('admin authorization', () => {
  it('rejects anonymous callers', async () => {
    const state = { isAdmin: vi.fn() };
    await expect(assertAdmin(request(), state as never)).rejects.toMatchObject({
      code: 'unauthenticated',
    } satisfies Partial<HttpsError>);
    expect(state.isAdmin).not.toHaveBeenCalled();
  });

  it('rejects authenticated callers outside the explicit allowlist', async () => {
    const state = { isAdmin: vi.fn().mockResolvedValue(false) };
    await expect(assertAdmin(request('user-1'), state as never)).rejects.toMatchObject({
      code: 'permission-denied',
    });
    expect(state.isAdmin).toHaveBeenCalledWith('user-1');
  });

  it('allows only an allowlisted administrator', async () => {
    const state = { isAdmin: vi.fn().mockResolvedValue(true) };
    await expect(assertAdmin(request('admin-1'), state as never)).resolves.toBe('admin-1');
  });
});
