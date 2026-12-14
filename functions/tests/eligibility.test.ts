import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/config';
import { evaluateEligibility } from '../src/domain/eligibility';
import type { GmailMessageLite, Profile } from '../src/types';

const profile: Profile = {
  id: 'personal',
  enabled: true,
  displayName: 'Personal',
  ownerAddress: 'owner@example.com',
  aliases: ['owner@example.com'],
  recipientAliases: [],
  signature: '',
  approvedSenderAlias: null,
  knowledgeVersion: null,
  allowedTopics: ['product'],
  restrictedTopics: [],
  availabilityOverride: null,
  safeAutoSendTopics: [],
  fixedDeferReply: null,
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const message: GmailMessageLite = {
  id: 'm1',
  threadId: 't1',
  internalDateMs: Date.parse('2026-01-01T00:00:00.000Z'),
  labelIds: ['INBOX', 'UNREAD'],
  headers: {
    from: 'Sender <sender@example.com>',
    to: 'owner@example.com',
    'message-id': '<m1@example.com>',
  },
  snippet: 'Product question',
  bodyText: 'Product question',
};

const evaluateAt = (ageMs: number, patch: Partial<GmailMessageLite> = {}) =>
  evaluateEligibility({
    settings: { ...DEFAULT_SETTINGS, enabled: true, activationAt: '2025-12-01T00:00:00.000Z' },
    profile,
    ownerAddresses: ['owner@example.com'],
    latestInbound: { ...message, ...patch },
    latestInboundAtMs: message.internalDateMs,
    nowMs: message.internalDateMs + ageMs,
    threadAutoReplies: 0,
  });

describe('mail eligibility', () => {
  it('skips at 23h59m and accepts at exactly 24h even when unread', () => {
    expect(evaluateAt(24 * 60 * 60 * 1000 - 60_000)).toEqual({
      eligible: false,
      reason: 'reply-delay-not-reached',
    });
    expect(evaluateAt(24 * 60 * 60 * 1000)).toEqual({ eligible: true, reason: 'eligible' });
  });

  it('rejects pre-activation messages', () => {
    const old = { ...message, internalDateMs: Date.parse('2025-11-01T00:00:00.000Z') };
    const result = evaluateEligibility({
      settings: { ...DEFAULT_SETTINGS, enabled: true, activationAt: '2025-12-01T00:00:00.000Z' },
      profile,
      ownerAddresses: ['owner@example.com'],
      latestInbound: old,
      latestInboundAtMs: old.internalDateMs,
      nowMs: Date.parse('2026-01-10T00:00:00.000Z'),
      threadAutoReplies: 0,
    });
    expect(result.reason).toBe('before-activation');
  });

  it.each([
    [{ headers: { ...message.headers, 'list-id': 'example' } }, 'automated-message'],
    [{ headers: { ...message.headers, from: 'mailer-daemon@example.com' } }, 'no-reply-sender'],
    [{ labelIds: ['INBOX', 'SPAM'] }, 'unsafe-label'],
    [{ headers: { ...message.headers, 'auto-submitted': 'auto-replied' } }, 'automated-message'],
  ])('fails closed for automated/bulk input', (patch, reason) => {
    expect(evaluateAt(48 * 60 * 60 * 1000, patch).reason).toBe(reason);
  });
});
