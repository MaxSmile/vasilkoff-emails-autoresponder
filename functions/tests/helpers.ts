import { DEFAULT_SETTINGS } from '../src/config';
import type { GeminiGateway } from '../src/ports/geminiGateway';
import type { DraftOrSendInput, GmailGateway } from '../src/ports/gmailGateway';
import type { EventPage, EventQuery, StateRepository } from '../src/ports/stateRepository';
import type {
  AiConfig,
  ActivityEvent,
  ClaimRecord,
  DiscoveryCursor,
  DiscoveredCandidate,
  GeminiDecision,
  GlobalSettings,
  GmailThread,
  KnowledgeVersion,
  Lease,
  Profile,
} from '../src/types';

export class InMemoryState implements StateRepository {
  settings: GlobalSettings = { ...DEFAULT_SETTINGS };
  aiConfig: AiConfig = {
    provider: 'gemini',
    model: 'gemini-2.0-flash',
    updatedAt: '2025-01-01T00:00:00.000Z',
  };
  lease: Lease | null = null;
  cursor: DiscoveryCursor = { pageToken: null, lastRescanAt: null };
  claims = new Map<string, ClaimRecord>();
  threadReplies = new Map<string, number>();
  usage = new Map<string, number>();
  activity: ActivityEvent[] = [];
  profiles: Profile[] = [];
  knowledge = new Map<string, KnowledgeVersion[]>();
  followups: Array<Record<string, unknown>> = [];

  async getSettings(): Promise<GlobalSettings> {
    return { ...this.settings };
  }
  async updateSettings(patch: Partial<GlobalSettings>): Promise<GlobalSettings> {
    this.settings = { ...this.settings, ...patch };
    return this.getSettings();
  }
  async getAiConfig(): Promise<AiConfig> {
    return { ...this.aiConfig };
  }
  async updateAiConfig(config: AiConfig): Promise<AiConfig> {
    this.aiConfig = { ...config };
    return { ...this.aiConfig };
  }
  async appendAudit(): Promise<void> {}

  async acquireLease(owner: string, ttlMs: number, now: Date): Promise<Lease | null> {
    if (
      this.lease &&
      Date.parse(this.lease.expiresAt) > now.getTime() &&
      this.lease.owner !== owner
    ) {
      return null;
    }
    this.lease = {
      key: 'global-email-processor',
      owner,
      token: (this.lease?.token ?? 0) + 1,
      expiresAt: new Date(now.getTime() + ttlMs).toISOString(),
    };
    return this.lease;
  }
  async checkLease(lease: Lease, now: Date): Promise<boolean> {
    return Boolean(
      this.lease &&
        this.lease.owner === lease.owner &&
        this.lease.token === lease.token &&
        Date.parse(this.lease.expiresAt) > now.getTime(),
    );
  }
  async releaseLease(lease: Lease): Promise<void> {
    if (this.lease?.owner === lease.owner && this.lease.token === lease.token) {
      this.lease = null;
    }
  }

  async getScanCursor(): Promise<DiscoveryCursor> {
    return { ...this.cursor };
  }
  async saveScanCursor(cursor: DiscoveryCursor): Promise<void> {
    this.cursor = { ...cursor };
  }

  async claimMessage(
    messageId: string,
    threadId: string,
    profileId: string,
    now: Date,
  ): Promise<ClaimRecord | null> {
    if (this.claims.has(messageId)) {
      return null;
    }
    const claim: ClaimRecord = {
      id: messageId,
      threadId,
      profileId,
      status: 'CLAIMED',
      attempts: 1,
      nextRetryAt: null,
      intentId: null,
      correlationId: null,
      gmailResultId: null,
      reason: '',
      model: null,
      knowledgeVersionId: null,
      inputTokens: 0,
      outputTokens: 0,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    this.claims.set(messageId, claim);
    return claim;
  }

  async getClaim(messageId: string): Promise<ClaimRecord | null> {
    return this.claims.get(messageId) ?? null;
  }
  async saveClaim(claim: ClaimRecord): Promise<void> {
    this.claims.set(claim.id, { ...claim });
  }

  async countAutoRepliesForThread(threadId: string): Promise<number> {
    return this.threadReplies.get(threadId) ?? 0;
  }

  async incrementThreadAutoReplies(threadId: string): Promise<void> {
    this.threadReplies.set(threadId, (this.threadReplies.get(threadId) ?? 0) + 1);
  }

  async reserveDailyBudget(dayKey: string, maxDaily: number): Promise<boolean> {
    const current = this.usage.get(dayKey) ?? 0;
    if (current >= maxDaily) {
      return false;
    }
    this.usage.set(dayKey, current + 1);
    return true;
  }
  async recordTokenUsage(): Promise<void> {}

  async appendActivity(event: ActivityEvent): Promise<void> {
    this.activity.push(event);
  }

  async queryEvents(query: EventQuery): Promise<EventPage> {
    return { events: this.activity.slice(0, query.limit), nextCursor: null };
  }
  async getSchedulerStatus() {
    return { lastStartedAt: null, lastCompletedAt: null };
  }
  async getActivityCounts(): Promise<Record<string, number>> {
    return {};
  }
  async getUsageByDay() {
    return [];
  }

  async listProfiles(): Promise<Profile[]> {
    return [...this.profiles];
  }
  async upsertProfile(profile: Profile): Promise<Profile> {
    this.profiles = this.profiles.filter((item) => item.id !== profile.id).concat(profile);
    return profile;
  }
  async deleteProfile(profileId: string): Promise<void> {
    this.profiles = this.profiles.filter((item) => item.id !== profileId);
  }

  async getPublishedKnowledge(profileId: string): Promise<KnowledgeVersion | null> {
    const versions = this.knowledge.get(profileId) ?? [];
    return versions.find((item) => item.published) ?? null;
  }

  async listKnowledgeVersions(profileId: string): Promise<KnowledgeVersion[]> {
    return [...(this.knowledge.get(profileId) ?? [])];
  }

  async createKnowledgeVersion(version: KnowledgeVersion): Promise<KnowledgeVersion> {
    this.knowledge.set(version.profileId, [
      ...(this.knowledge.get(version.profileId) ?? []),
      version,
    ]);
    return version;
  }

  async publishKnowledgeVersion(profileId: string, versionId: string): Promise<void> {
    const versions = (this.knowledge.get(profileId) ?? []).map((item) => ({
      ...item,
      published: item.versionId === versionId,
      publishedAt: item.versionId === versionId ? new Date().toISOString() : null,
    }));
    this.knowledge.set(profileId, versions);
  }

  async createFollowup(input: {
    messageId: string;
    threadId: string;
    profileId: string;
    reason: string;
    status: 'open' | 'resolved' | 'dismissed';
    createdAt: string;
  }): Promise<string> {
    const id = `f-${this.followups.length + 1}`;
    this.followups.push({ id, ...input });
    return id;
  }

  async listFollowups(limit: number): Promise<Array<Record<string, unknown>>> {
    return this.followups.slice(0, limit);
  }

  async resolveFollowup(
    followupId: string,
    resolution: 'resolved' | 'dismissed',
    note: string,
  ): Promise<void> {
    this.followups = this.followups.map((item) =>
      item.id === followupId ? { ...item, status: resolution, note } : item,
    );
  }

  async startSchedulerRun(): Promise<void> {}
  async finishSchedulerRun(): Promise<void> {}
}

export class FakeGmail implements GmailGateway {
  candidates: DiscoveredCandidate[] = [];
  threads = new Map<string, GmailThread>();
  drafts: DraftOrSendInput[] = [];
  sent: DraftOrSendInput[] = [];
  draftThreadIds = new Set<string>();

  async discoverInboxCandidates(
    cursor: DiscoveryCursor,
    _limit: number,
    _activationAt: string,
    _replyDelayHours: number,
  ): Promise<{ candidates: DiscoveredCandidate[]; nextCursor: DiscoveryCursor }> {
    return { candidates: this.candidates, nextCursor: cursor };
  }
  async getThread(threadId: string): Promise<GmailThread | null> {
    return this.threads.get(threadId) ?? null;
  }
  async listDraftThreadIds(): Promise<Set<string>> {
    return new Set(this.draftThreadIds);
  }
  async createDraft(input: DraftOrSendInput): Promise<{ draftId: string }> {
    this.drafts.push(input);
    return { draftId: `d-${this.drafts.length}` };
  }
  async sendMessage(input: DraftOrSendInput): Promise<{ messageId: string }> {
    this.sent.push(input);
    return { messageId: `s-${this.sent.length}` };
  }
  async ensureLabels(labelNames: string[]): Promise<Record<string, string>> {
    return Object.fromEntries(labelNames.map((name) => [name, `${name}-id`]));
  }
  async applyLabel(): Promise<void> {}
}

export class FakeGemini implements GeminiGateway {
  decision = {
    action: 'DRAFT' as const,
    confidence: 0.99,
    reason: 'needs-human-review',
    reply: 'Thank you for your message. I will review this and share a detailed response soon.',
    requiresFollowup: true,
  };

  async generateDecision(): Promise<{
    decision: GeminiDecision;
    usage: { inputTokens: number; outputTokens: number };
  }> {
    return { decision: this.decision, usage: { inputTokens: 10, outputTokens: 20 } };
  }
}
