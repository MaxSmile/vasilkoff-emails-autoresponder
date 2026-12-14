export interface KeyManager {
  getGeminiApiKey(): Promise<string>;
  rotateGeminiApiKey(candidate: string, model: string): Promise<{ version: string }>;
  disableGeminiKeys(): Promise<void>;
  testGeminiApiKey(candidate: string, model: string): Promise<{ ok: boolean; model: string }>;
}
