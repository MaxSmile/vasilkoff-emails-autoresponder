import type { GeminiDecision } from '../types';

export interface GeminiUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface GeminiGateway {
  generateDecision(input: {
    model: string;
    messageText: string;
    profileName: string;
    knowledgeMarkdown: string;
    availabilityMessage: string;
    maxOutputTokens: number;
  }): Promise<{ decision: GeminiDecision; usage: GeminiUsage }>;
}
