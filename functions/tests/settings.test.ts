import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/config';
import { adminSettingsUpdateSchema, globalSettingsSchema } from '../src/schemas';

describe('global settings defaults', () => {
  it('match specification defaults exactly', () => {
    const parsed = globalSettingsSchema.parse({});
    expect(parsed).toEqual(DEFAULT_SETTINGS);
    expect(parsed).toEqual({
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
      activationAt: null,
    });
  });

  it('requires explicit confirmation for activation and live sending', () => {
    expect(adminSettingsUpdateSchema.safeParse({ enabled: true }).success).toBe(false);
    expect(adminSettingsUpdateSchema.safeParse({ autoSend: true }).success).toBe(false);
    expect(
      adminSettingsUpdateSchema.safeParse({
        autoSend: true,
        confirmation: 'CONFIRM_SETTINGS_CHANGE',
      }).success,
    ).toBe(true);
  });
});
