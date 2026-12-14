export interface KeyManager {
  getGeminiApiKey(): Promise<string>;
  rotateGeminiApiKey(candidate: string): Promise<{ version: string }>;
  disableGeminiKeys(): Promise<void>;
  testGeminiApiKey(candidate: string): Promise<{ ok: boolean; model: string }>;
}
