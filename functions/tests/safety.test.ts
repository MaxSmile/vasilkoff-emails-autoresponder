import { describe, expect, it } from 'vitest';
import { applyDecisionSafety } from '../src/domain/safety';
import { geminiDecisionSchema } from '../src/schemas';
import type { Profile } from '../src/types';

const profile: Profile = {
  id: 'p',
  enabled: true,
  displayName: 'P',
  ownerAddress: 'owner@example.com',
  aliases: ['owner@example.com'],
  signature: '',
  approvedSenderAlias: null,
  knowledgeVersion: null,
  allowedTopics: ['approved product'],
  restrictedTopics: ['refund'],
  availabilityOverride: null,
  safeAutoSendTopics: [],
  fixedDeferReply: null,
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('deterministic reply safety', () => {
  it('requires a null reply for IGNORE and follow-up for DEFER', () => {
    expect(
      geminiDecisionSchema.safeParse({
        action: 'IGNORE',
        confidence: 1,
        reason: 'automated',
        reply: 'x',
        requiresFollowup: false,
      }).success,
    ).toBe(false);
    expect(
      geminiDecisionSchema.safeParse({
        action: 'DEFER',
        confidence: 1,
        reason: 'owner',
        reply: 'A safe acknowledgement for review.',
        requiresFollowup: false,
      }).success,
    ).toBe(false);
  });

  it('routes low-confidence, sensitive and unsupported topics to review', () => {
    const base = {
      action: 'ANSWER' as const,
      confidence: 0.99,
      reason: 'faq',
      reply: 'A safe approved answer with enough detail.',
      requiresFollowup: false,
    };
    expect(
      applyDecisionSafety({ ...base, confidence: 0.9 }, profile, 0.95, 'approved product').accepted,
    ).toBe(false);
    expect(applyDecisionSafety(base, profile, 0.95, 'refund approved product').reason).toBe(
      'restricted-topic',
    );
    expect(applyDecisionSafety(base, profile, 0.95, 'unapproved concern').reason).toBe(
      'topic-not-approved',
    );
  });
});
