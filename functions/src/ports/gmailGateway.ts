import type { DiscoveredCandidate, DiscoveryCursor, GmailThread } from '../types';

export interface DraftOrSendInput {
  threadId: string;
  to: string;
  from: string;
  subject: string;
  inReplyTo: string;
  references: string[];
  bodyText: string;
  correlationId: string;
}

export interface GmailGateway {
  discoverInboxCandidates(
    cursor: DiscoveryCursor,
    limit: number,
    activationAt: string,
    replyDelayHours: number,
  ): Promise<{ candidates: DiscoveredCandidate[]; nextCursor: DiscoveryCursor }>;
  getThread(threadId: string): Promise<GmailThread | null>;
  listDraftThreadIds(): Promise<Set<string>>;
  createDraft(input: DraftOrSendInput): Promise<{ draftId: string }>;
  sendMessage(input: DraftOrSendInput): Promise<{ messageId: string }>;
  ensureLabels(labelNames: string[]): Promise<Record<string, string>>;
  applyLabel(threadId: string, labelId: string): Promise<void>;
}
