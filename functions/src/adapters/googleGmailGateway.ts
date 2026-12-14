import { Buffer } from 'node:buffer';
import { google } from 'googleapis';
import type { gmail_v1 } from 'googleapis';
import { buildRawReplyMime } from '../domain/mime';
import type { DiscoveryCursor, DiscoveredCandidate, GmailMessageLite, GmailThread } from '../types';
import type { DraftOrSendInput, GmailGateway } from '../ports/gmailGateway';

interface GmailAuth {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  redirectUri: string;
  userId: string;
}

const parseHeaders = (headers: gmail_v1.Schema$MessagePartHeader[] | undefined): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const header of headers ?? []) {
    if (!header.name || !header.value) {
      continue;
    }
    out[header.name.toLowerCase()] = header.value;
  }
  return out;
};

const decodeBody = (payload: gmail_v1.Schema$MessagePart | undefined): string => {
  const fromPayload = payload?.body?.data;
  const textPart = payload?.parts?.find((part) => part?.mimeType === 'text/plain')?.body?.data;
  const htmlPart = payload?.parts?.find((part) => part?.mimeType === 'text/html')?.body?.data;
  const raw = fromPayload ?? textPart ?? htmlPart;
  if (!raw) {
    return '';
  }
  const normalized = raw.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64').toString('utf8').replace(/<[^>]*>/g, ' ');
};

const toMessageLite = (message: gmail_v1.Schema$Message): GmailMessageLite => ({
  id: message.id ?? '',
  threadId: message.threadId ?? '',
  internalDateMs: Number(message.internalDate ?? 0),
  labelIds: message.labelIds ?? [],
  headers: parseHeaders(message.payload?.headers ?? undefined),
  snippet: message.snippet ?? '',
  bodyText: decodeBody(message.payload ?? undefined)
});

export class GoogleGmailGateway implements GmailGateway {
  private readonly gmail;
  private readonly userId: string;
  private readonly labelCache = new Map<string, string>();

  constructor(auth: GmailAuth) {
    const oauth2 = new google.auth.OAuth2(auth.clientId, auth.clientSecret, auth.redirectUri);
    oauth2.setCredentials({ refresh_token: auth.refreshToken });
    this.gmail = google.gmail({ version: 'v1', auth: oauth2 });
    this.userId = auth.userId;
  }

  async discoverInboxCandidates(cursor: DiscoveryCursor, limit: number, activationAt: string): Promise<{ candidates: DiscoveredCandidate[]; nextCursor: DiscoveryCursor }> {
    const afterDate = activationAt.slice(0, 10);
    const list = await this.gmail.users.messages.list({
      userId: this.userId,
      maxResults: Math.max(1, Math.min(50, limit)),
      pageToken: cursor.pageToken ?? undefined,
      q: `in:inbox after:${afterDate}`
    });

    const candidates = (list.data.messages ?? []).map((msg) => ({
      threadId: msg.threadId ?? '',
      messageId: msg.id ?? ''
    }));

    const nextCursor: DiscoveryCursor = {
      pageToken: list.data.nextPageToken ?? null,
      lastRescanAt: new Date().toISOString()
    };

    return { candidates, nextCursor };
  }

  async getThread(threadId: string): Promise<GmailThread | null> {
    const thread = await this.gmail.users.threads.get({ userId: this.userId, id: threadId, format: 'full' });
    const messages = (thread.data.messages ?? []).map((message) => toMessageLite(message));
    if (messages.length === 0) {
      return null;
    }
    return { threadId, messages };
  }

  async createDraft(input: DraftOrSendInput): Promise<{ draftId: string }> {
    const raw = buildRawReplyMime(input);
    const created = await this.gmail.users.drafts.create({
      userId: this.userId,
      requestBody: {
        message: {
          threadId: input.threadId,
          raw
        }
      }
    });
    return { draftId: created.data.id ?? '' };
  }

  async sendMessage(input: DraftOrSendInput): Promise<{ messageId: string }> {
    const raw = buildRawReplyMime(input);
    const sent = await this.gmail.users.messages.send({
      userId: this.userId,
      requestBody: {
        threadId: input.threadId,
        raw
      }
    });
    return { messageId: sent.data.id ?? '' };
  }

  async ensureLabels(labelNames: string[]): Promise<Record<string, string>> {
    const list = await this.gmail.users.labels.list({ userId: this.userId });
    const all = new Map<string, string>();
    for (const label of list.data.labels ?? []) {
      if (label.name && label.id) {
        all.set(label.name, label.id);
      }
    }

    for (const name of labelNames) {
      if (!all.has(name)) {
        const created = await this.gmail.users.labels.create({
          userId: this.userId,
          requestBody: { name, labelListVisibility: 'labelShow', messageListVisibility: 'show' }
        });
        if (created.data.id) {
          all.set(name, created.data.id);
        }
      }
    }

    const result: Record<string, string> = {};
    for (const name of labelNames) {
      const id = all.get(name);
      if (id) {
        result[name] = id;
        this.labelCache.set(name, id);
      }
    }
    return result;
  }

  async applyLabel(threadId: string, labelId: string): Promise<void> {
    const thread = await this.gmail.users.threads.get({ userId: this.userId, id: threadId, format: 'minimal' });
    const lastMessageId = thread.data.messages?.[thread.data.messages.length - 1]?.id;
    if (!lastMessageId) {
      return;
    }
    await this.gmail.users.messages.modify({
      userId: this.userId,
      id: lastMessageId,
      requestBody: { addLabelIds: [labelId] }
    });
  }
}
