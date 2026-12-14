import { describe, expect, it } from 'vitest';
import { buildRawReplyMime } from '../src/domain/mime';

const valid = {
  to: 'sender@example.com',
  from: 'owner@example.com',
  subject: 'Привіт',
  inReplyTo: '<original@example.com>',
  references: ['<original@example.com>'],
  bodyText: 'Дякую за повідомлення.',
  correlationId: 'corr_test-1',
};

describe('reply MIME', () => {
  it('preserves threading, UTF-8 content and automation headers', () => {
    const raw = buildRawReplyMime(valid);
    const decoded = Buffer.from(raw, 'base64url').toString('utf8');
    expect(decoded).toContain('Subject: =?UTF-8?B?');
    expect(decoded).toContain('In-Reply-To: <original@example.com>');
    expect(decoded).toContain('References: <original@example.com>');
    expect(decoded).toContain('Auto-Submitted: auto-replied');
    expect(decoded).toContain('Message-ID: <corr_test-1@ai.local>');
    expect(decoded).toContain('Дякую за повідомлення.');
  });

  it('rejects header injection and reply-all-style recipient strings', () => {
    expect(() =>
      buildRawReplyMime({ ...valid, subject: 'Hello\r\nBcc: victim@example.com' }),
    ).toThrow('unsafe-subject-header');
    expect(() => buildRawReplyMime({ ...valid, to: 'a@example.com, b@example.com' })).toThrow(
      'unsafe-recipient-address',
    );
  });
});
