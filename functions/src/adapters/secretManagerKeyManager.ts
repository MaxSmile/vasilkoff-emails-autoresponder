import { SecretManagerServiceClient } from '@google-cloud/secret-manager';
import { GoogleGenAI } from '@google/genai';
import type { KeyManager } from '../ports/keyManager';

export class SecretManagerKeyManager implements KeyManager {
  private readonly client = new SecretManagerServiceClient();

  constructor(
    private readonly projectId: string,
    private readonly secretName: string,
  ) {}

  private secretPath(): string {
    return `projects/${this.projectId}/secrets/${this.secretName}`;
  }

  async getGeminiApiKey(): Promise<string> {
    const [version] = await this.client.accessSecretVersion({
      name: `${this.secretPath()}/versions/latest`,
    });
    const data = version.payload?.data?.toString('utf8') ?? '';
    if (!data) {
      throw new Error('gemini-key-missing');
    }
    return data;
  }

  async rotateGeminiApiKey(candidate: string, model: string): Promise<{ version: string }> {
    await this.testGeminiApiKey(candidate, model);
    const [version] = await this.client.addSecretVersion({
      parent: this.secretPath(),
      payload: { data: Buffer.from(candidate, 'utf8') },
    });
    return { version: version.name ?? '' };
  }

  async disableGeminiKeys(): Promise<void> {
    const [versions] = await this.client.listSecretVersions({ parent: this.secretPath() });
    for (const version of versions) {
      if (version.name && version.state === 'ENABLED') {
        await this.client.disableSecretVersion({ name: version.name });
      }
    }
  }

  async testGeminiApiKey(
    candidate: string,
    model: string,
  ): Promise<{ ok: boolean; model: string }> {
    const ai = new GoogleGenAI({ apiKey: candidate, httpOptions: { timeout: 10_000 } });
    const result = await ai.models.generateContent({
      model,
      contents: 'Return JSON {"ok":true} and nothing else.',
      config: { temperature: 0, maxOutputTokens: 16 },
    });
    if (!result.text) {
      throw new Error('gemini-test-failed-empty');
    }
    return { ok: true, model };
  }
}
