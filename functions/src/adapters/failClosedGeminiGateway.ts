import type { GeminiGateway } from '../ports/geminiGateway';

export class FailClosedGeminiGateway implements GeminiGateway {
  async generateDecision(): Promise<never> {
    throw new Error('external-apis-disabled');
  }
}
