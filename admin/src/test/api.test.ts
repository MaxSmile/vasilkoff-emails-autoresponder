import { vi } from 'vitest';

const callable = vi.hoisted(() => vi.fn());
vi.mock('firebase/functions', () => ({ httpsCallable: vi.fn(() => callable) }));
vi.mock('../lib/firebase', () => ({ functions: {} }));

import { call } from '../lib/api';

describe('callable client', () => {
  it('returns the typed callable data', async () => {
    callable.mockResolvedValueOnce({ data: { ok: true } });
    await expect(call('adminOperation', { value: 1 })).resolves.toEqual({ ok: true });
    expect(callable).toHaveBeenCalledWith({ value: 1 });
  });

  it('turns permission failures into a useful error', async () => {
    callable.mockRejectedValueOnce({
      code: 'permission-denied',
      message: 'Firebase: Admin privileges required. (permission-denied)',
    });
    await expect(call('adminOperation')).rejects.toThrow(
      'Access denied. Admin privileges required.',
    );
  });
});
