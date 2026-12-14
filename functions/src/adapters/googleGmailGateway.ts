import { Buffer } from 'node:buffer';
import { google } from 'googleapis';
import type { gmail_v1 } from 'googleapis';
import { buildRawReplyMime } from '../domain/mime';
import type { DiscoveryCursor, DiscoveredCandidate, GmailMessageLite, GmailThread } from '../types';
import type { DraftOrSendInput, GmailGateway } from '../ports/gmailGateway';

const requestOptions = { timeout: 20_000 };

interface GmailAuth {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  redirectUri: string;
  userId: string;
}

const parseHeaders = (
  headers: gmail_v1.Schema$MessagePartHeader[] | undefined,
): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const header of headers ?? []) {
    if (!header.name || !header.value) {
      continue;
    }
    out[header.name.toLowerCase()] = header.value;
  }
  return out;
};

const decodeData = (raw: string | null | undefined): string => {
  if (!raw) return '';
  const normalized = raw.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64').toString('utf8');
};

const collectMimeParts = (
  payload: gmail_v1.Schema$MessagePart | undefined,
  wanted: string,
): string[] => {
  if (!payload) return [];
  const own =
    payload.mimeType === wanted && payload.body?.data ? [decodeData(payload.body.data)] : [];
  return own.concat((payload.parts ?? []).flatMap((part) => collectMimeParts(part, wanted)));
};

const decodeBody = (payload: gmail_v1.Schema$MessagePart | undefined): string => {
  const plain = collectMimeParts(payload, 'text/plain');
  if (plain.length > 0) {
    return plain.join('\n');
  }
  const html = collectMimeParts(payload, 'text/html').join('\n');
  return html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p\s*>/gi, '\n\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(nbsp|amp|lt|gt);/gi, (_match, entity: string) => {
      const values: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>' };
      return values[entity.toLowerCase()] ?? _match;
    });
};

const toMessageLite = (message: gmail_v1.Schema$Message): GmailMessageLite => ({
  id: message.id ?? '',
  threadId: message.threadId ?? '',
  internalDateMs: Number(message.internalDate ?? 0),
  labelIds: message.labelIds ?? [],
  headers: parseHeaders(message.payload?.headers ?? undefined),
  snippet: message.snippet ?? '',
  bodyText: decodeBody(message.payload ?? undefined),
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

  async discoverInboxCandidates(
    cursor: DiscoveryCursor,
    limit: number,
    activationAt: string,
    replyDelayHours: number,
  ): Promise<{ candidates: DiscoveredCandidate[]; nextCursor: DiscoveryCursor }> {
    const afterDate = activationAt.slice(0, 10);
    const olderThan = Math.max(1, Math.ceil(replyDelayHours / 24));
    const request = {
      userId: this.userId,
      maxResults: Math.max(1, Math.min(50, limit)),
      pageToken: cursor.pageToken ?? undefined,
      q: `in:inbox -in:spam -in:trash -category:promotions -category:social -category:updates after:${afterDate} older_than:${olderThan}d`,
    };
    let list;
    try {
      list = await this.gmail.users.messages.list(request, requestOptions);
    } catch (error) {
      if (!request.pageToken) {
        throw error;
      }
      list = await this.gmail.users.messages.list(
        { ...request, pageToken: undefined },
        requestOptions,
      );
    }

    const candidates = (list.data.messages ?? []).map((msg) => ({
      threadId: msg.threadId ?? '',
      messageId: msg.id ?? '',
    }));

    const nextCursor: DiscoveryCursor = {
      pageToken: list.data.nextPageToken ?? null,
      lastRescanAt: new Date().toISOString(),
    };

    return { candidates, nextCursor };
  }

  async getThread(threadId: string): Promise<GmailThread | null> {
    const thread = await this.gmail.users.threads.get(
      { userId: this.userId, id: threadId, format: 'full' },
      requestOptions,
    );
    const messages = (thread.data.messages ?? []).map((message) => toMessageLite(message));
    if (messages.length === 0) {
      return null;
    }
    return { threadId, messages };
  }

  async listDraftThreadIds(): Promise<Set<string>> {
    const threadIds = new Set<string>();
    let pageToken: string | undefined;
    let pages = 0;
    do {
      const listed = await this.gmail.users.drafts.list(
        {
          userId: this.userId,
          maxResults: 100,
          pageToken,
        },
        requestOptions,
      );
      for (const draft of listed.data.drafts ?? []) {
        if (draft.message?.threadId) {
          threadIds.add(draft.message.threadId);
        }
      }
      pageToken = listed.data.nextPageToken ?? undefined;
      pages += 1;
    } while (pageToken && pages < 10);
    if (pageToken) {
      throw new Error('draft-scan-limit-exceeded');
    }
    return threadIds;
  }

  async createDraft(input: DraftOrSendInput): Promise<{ draftId: string }> {
    const raw = buildRawReplyMime(input);
    const created = await this.gmail.users.drafts.create(
      {
        userId: this.userId,
        requestBody: {
          message: {
            threadId: input.threadId,
            raw,
          },
        },
      },
      requestOptions,
    );
    return { draftId: created.data.id ?? '' };
  }

  async sendMessage(input: DraftOrSendInput): Promise<{ messageId: string }> {
    const raw = buildRawReplyMime(input);
    const sent = await this.gmail.users.messages.send(
      {
        userId: this.userId,
        requestBody: {
          threadId: input.threadId,
          raw,
        },
      },
      requestOptions,
    );
    return { messageId: sent.data.id ?? '' };
  }

  async ensureLabels(labelNames: string[]): Promise<Record<string, string>> {
    const list = await this.gmail.users.labels.list({ userId: this.userId }, requestOptions);
    const all = new Map<string, string>();
    for (const label of list.data.labels ?? []) {
      if (label.name && label.id) {
        all.set(label.name, label.id);
      }
    }

    for (const name of labelNames) {
      if (!all.has(name)) {
        const created = await this.gmail.users.labels.create(
          {
            userId: this.userId,
            requestBody: { name, labelListVisibility: 'labelShow', messageListVisibility: 'show' },
          },
          requestOptions,
        );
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
    const thread = await this.gmail.users.threads.get(
      { userId: this.userId, id: threadId, format: 'minimal' },
      requestOptions,
    );
    const lastMessageId = thread.data.messages?.[thread.data.messages.length - 1]?.id;
    if (!lastMessageId) {
      return;
    }
    await this.gmail.users.messages.modify(
      {
        userId: this.userId,
        id: lastMessageId,
        requestBody: { addLabelIds: [labelId] },
      },
      requestOptions,
    );
  }
}
