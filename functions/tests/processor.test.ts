import { describe, expect, it } from 'vitest';
import { EmailProcessor } from '../src/domain/processor';
import type { Profile } from '../src/types';
import { FakeGemini, FakeGmail, InMemoryState } from './helpers';

const profile: Profile = {
  id: 'personal',
  enabled: true,
  displayName: 'Personal',
  ownerAddress: 'owner@example.com',
  aliases: ['owner@example.com'],
  safeAutoSendTopics: ['general'],
  fixedDeferReply: 'Thanks, will follow up soon.',
  updatedAt: new Date().toISOString()
};

describe('EmailProcessor', () => {
  it('creates draft decision and followup in draft-only mode', async () => {
    const state = new InMemoryState();
    state.settings.enabled = true;
    state.settings.activationAt = '2026-01-01T00:00:00.000Z';
    state.settings.replyDelayHours = 0;
    state.settings.autoSend = false;
    state.profiles = [profile];
    await state.createKnowledgeVersion({
      profileId: profile.id,
      versionId: 'v1',
      markdown: 'Approved knowledge',
      published: true,
      createdAt: new Date().toISOString(),
      publishedAt: new Date().toISOString()
    });

    const gmail = new FakeGmail();
    gmail.candidates = [{ threadId: 't1', messageId: 'm1' }];
    gmail.threads.set('t1', {
      threadId: 't1',
      messages: [
        {
          id: 'm1',
          threadId: 't1',
          internalDateMs: new Date('2026-01-01T22:00:00.000Z').getTime(),
          labelIds: ['INBOX'],
          headers: {
            from: 'Sender <sender@example.com>',
            to: 'owner@example.com',
            subject: 'Need details',
            'message-id': '<msg1@example.com>'
          },
          snippet: 'please help',
          bodyText: 'Could you share details?'
        }
      ]
    });

    const processor = new EmailProcessor({
      state,
      gmail,
      gemini: new FakeGemini(),
      clock: { now: () => new Date('2026-01-02T00:00:00.000Z') }
    });

    const summary = await processor.run('tester');

    expect(summary.drafted).toBe(1);
    expect(gmail.drafts).toHaveLength(1);
    expect(state.followups).toHaveLength(1);
    expect(state.claims.get('m1')?.status).toBe('DRAFTED');
  });

  it('skips when disabled', async () => {
    const state = new InMemoryState();
    const processor = new EmailProcessor({
      state,
      gmail: new FakeGmail(),
      gemini: new FakeGemini(),
      clock: { now: () => new Date('2026-01-02T00:00:00.000Z') }
    });

    const summary = await processor.run('tester');
    expect(summary.processed).toBe(0);
  });
});
