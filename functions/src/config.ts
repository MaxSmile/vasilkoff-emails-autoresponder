import { globalSettingsSchema } from './schemas';
import type { GlobalSettings } from './types';

export const APP_REGION = 'australia-southeast1';
export const PROCESSOR_SCHEDULE = '*/15 * * * *';
export const LEASE_KEY = 'global-email-processor';
export const LEASE_DURATION_MS = 110_000;

export const DEFAULT_SETTINGS: GlobalSettings = globalSettingsSchema.parse({
  enabled: false,
  autoSend: false,
  replyDelayHours: 24,
  maxEmailsPerRun: 1,
  maxExecutionSeconds: 90,
  maxRetries: 3,
  maxAutoRepliesPerUnresolvedThread: 1,
  minConfidence: 0.95,
  maxThreadMessages: 20,
  maxInputCharacters: 40000,
  maxOutputTokens: 1200,
  maxDailyModelCalls: 96,
  dailySummary: false,
  availabilityMessage: '',
  activationAt: null
});

export interface RuntimeFlags {
  externalApisEnabled: boolean;
  gmailUserId: string;
  geminiModel: string;
  geminiSecretName: string;
}

export const readRuntimeFlags = (): RuntimeFlags => ({
  externalApisEnabled: process.env.ENABLE_EXTERNAL_APIS === 'true',
  gmailUserId: process.env.GMAIL_USER_ID ?? 'me',
  geminiModel: process.env.GEMINI_MODEL ?? 'gemini-2.0-flash',
  geminiSecretName: process.env.GEMINI_SECRET_NAME ?? 'GEMINI_API_KEY'
});
