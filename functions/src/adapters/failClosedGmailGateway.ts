import type { DiscoveryCursor, GmailThread } from '../types';
import type { DraftOrSendInput, GmailGateway } from '../ports/gmailGateway';

const deny = (): never => {
  throw new Error('external-apis-disabled');
};

export class FailClosedGmailGateway implements GmailGateway {
  async discoverInboxCandidates(
    _cursor: DiscoveryCursor,
    _limit: number,
    _activationAt: string,
    _replyDelayHours: number,
  ) {
    return deny();
  }

  async getThread(_threadId: string): Promise<GmailThread | null> {
    return deny();
  }

  async listDraftThreadIds(): Promise<Set<string>> {
    return deny();
  }

  async createDraft(_input: DraftOrSendInput): Promise<{ draftId: string }> {
    return deny();
  }

  async sendMessage(_input: DraftOrSendInput): Promise<{ messageId: string }> {
    return deny();
  }

  async ensureLabels(_labelNames: string[]): Promise<Record<string, string>> {
    return deny();
  }

  async applyLabel(_threadId: string, _labelId: string): Promise<void> {
    deny();
  }
}
