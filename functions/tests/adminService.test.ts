import { describe, expect, it, vi } from 'vitest';
import { AdminService } from '../src/app/adminService';
import type { KeyManager } from '../src/ports/keyManager';
import { InMemoryState } from './helpers';

describe('admin key operations', () => {
  it('never returns proposed key bytes and audits metadata', async () => {
    const state = new InMemoryState();
    const audit = vi.spyOn(state, 'appendAudit');
    const keyManager: KeyManager = {
      getGeminiApiKey: vi.fn().mockResolvedValue('stored-secret'),
      rotateGeminiApiKey: vi.fn().mockResolvedValue({ version: 'projects/p/secrets/s/versions/7' }),
      disableGeminiKeys: vi.fn(),
      testGeminiApiKey: vi.fn().mockResolvedValue({ ok: true, model: 'gemini-2.0-flash' }),
    };
    const service = new AdminService(state, keyManager);

    const result = await service.rotateGeminiKey('proposed-secret', 'admin-1');
    expect(JSON.stringify(result)).not.toContain('proposed-secret');
    expect(audit).toHaveBeenCalledWith('gemini-key-rotate', 'admin-1', {
      model: 'gemini-2.0-flash',
      version: 'projects/p/secrets/s/versions/7',
    });
  });

  it('requires automation to be disabled before removing keys', async () => {
    const state = new InMemoryState();
    state.settings.enabled = true;
    const disable = vi.fn();
    const service = new AdminService(state, {
      getGeminiApiKey: vi.fn(),
      rotateGeminiApiKey: vi.fn(),
      disableGeminiKeys: disable,
      testGeminiApiKey: vi.fn(),
    });

    await expect(service.removeGeminiKeys('admin-1')).rejects.toThrow(
      'disable-automation-before-removing-key',
    );
    expect(disable).not.toHaveBeenCalled();
  });
});
