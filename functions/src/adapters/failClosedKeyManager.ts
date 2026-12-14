import type { KeyManager } from '../ports/keyManager';

export class FailClosedKeyManager implements KeyManager {
  async getGeminiApiKey(): Promise<string> {
    throw new Error('external-apis-disabled');
  }

  async rotateGeminiApiKey(): Promise<{ version: string }> {
    throw new Error('external-apis-disabled');
  }

  async disableGeminiKeys(): Promise<void> {
    throw new Error('external-apis-disabled');
  }

  async testGeminiApiKey(): Promise<{ ok: boolean; model: string }> {
    throw new Error('external-apis-disabled');
  }
}
