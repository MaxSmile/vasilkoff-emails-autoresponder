import type { ActivityEvent, ClaimRecord, DiscoveryCursor, GlobalSettings, KnowledgeVersion, Lease, Profile } from '../types';

export interface EventQuery {
  limit: number;
  cursor: string | null;
  status?: string | null;
  profileId?: string | null;
  fromIso?: string | null;
  toIso?: string | null;
}

export interface EventPage {
  events: ActivityEvent[];
  nextCursor: string | null;
}

export interface StateRepository {
  getSettings(): Promise<GlobalSettings>;
  updateSettings(patch: Partial<GlobalSettings>, actorUid: string): Promise<GlobalSettings>;

  acquireLease(owner: string, ttlMs: number, now: Date): Promise<Lease | null>;
  checkLease(lease: Lease, now: Date): Promise<boolean>;
  releaseLease(lease: Lease): Promise<void>;

  getScanCursor(): Promise<DiscoveryCursor>;
  saveScanCursor(cursor: DiscoveryCursor): Promise<void>;

  claimMessage(messageId: string, threadId: string, profileId: string, now: Date): Promise<ClaimRecord | null>;
  getClaim(messageId: string): Promise<ClaimRecord | null>;
  saveClaim(claim: ClaimRecord): Promise<void>;

  countAutoRepliesForThread(threadId: string): Promise<number>;
  incrementThreadAutoReplies(threadId: string, now: Date): Promise<void>;

  reserveDailyBudget(dayKey: string, maxDaily: number): Promise<boolean>;

  appendActivity(event: ActivityEvent): Promise<void>;
  queryEvents(query: EventQuery): Promise<EventPage>;

  listProfiles(): Promise<Profile[]>;
  upsertProfile(profile: Profile, actorUid: string): Promise<Profile>;
  deleteProfile(profileId: string, actorUid: string): Promise<void>;

  getPublishedKnowledge(profileId: string): Promise<KnowledgeVersion | null>;
  listKnowledgeVersions(profileId: string): Promise<KnowledgeVersion[]>;
  createKnowledgeVersion(version: KnowledgeVersion, actorUid: string): Promise<KnowledgeVersion>;
  publishKnowledgeVersion(profileId: string, versionId: string, actorUid: string): Promise<void>;

  createFollowup(input: {
    messageId: string;
    threadId: string;
    profileId: string;
    reason: string;
    status: 'open' | 'resolved' | 'dismissed';
    createdAt: string;
  }): Promise<string>;
  listFollowups(limit: number): Promise<Array<Record<string, unknown>>>;
  resolveFollowup(followupId: string, resolution: 'resolved' | 'dismissed', note: string, actorUid: string): Promise<void>;

  startSchedulerRun(runId: string, nowIso: string): Promise<void>;
  finishSchedulerRun(runId: string, summary: Record<string, unknown>, nowIso: string): Promise<void>;
}
