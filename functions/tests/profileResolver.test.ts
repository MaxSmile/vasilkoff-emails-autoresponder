import { describe, expect, it } from 'vitest';
import { resolveProfile } from '../src/domain/profileResolver';
import type { GmailMessageLite, Profile } from '../src/types';

const profile = (id: string, ownerAddress: string): Profile => ({
  id,
  enabled: true,
  displayName: id,
  ownerAddress,
  aliases: [ownerAddress],
  recipientAliases: [],
  signature: '',
  approvedSenderAlias: null,
  knowledgeVersion: null,
  allowedTopics: [],
  restrictedTopics: [],
  availabilityOverride: null,
  safeAutoSendTopics: [],
  fixedDeferReply: null,
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const message = (headers: Record<string, string>): GmailMessageLite => ({
  id: 'm',
  threadId: 't',
  internalDateMs: 1,
  labelIds: ['INBOX'],
  headers,
  snippet: '',
  bodyText: '',
});

describe('profile resolution', () => {
  it('rejects recipient headers without trusted Gmail delivery metadata', () => {
    expect(
      resolveProfile(message({ to: 'personal@example.com' }), [
        profile('personal', 'personal@example.com'),
      ]),
    ).toEqual({ ok: false, reason: 'trusted-delivery-metadata-missing' });
  });

  it('routes ambiguous aliases to review without cross-profile knowledge', () => {
    const shared = 'shared@example.com';
    expect(
      resolveProfile(message({ 'delivered-to': 'mailbox@example.com', to: shared }), [
        profile('one', shared),
        profile('two', shared),
      ]),
    ).toEqual({ ok: false, reason: 'profile-ambiguous' });
  });
});
