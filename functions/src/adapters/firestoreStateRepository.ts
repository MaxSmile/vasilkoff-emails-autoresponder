import { getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { DEFAULT_AI_CONFIG, DEFAULT_SETTINGS, LEASE_KEY } from '../config';
import { aiConfigSchema, globalSettingsSchema, profileSchema } from '../schemas';
import type {
  AiConfig,
  ActivityEvent,
  ClaimRecord,
  DiscoveryCursor,
  GlobalSettings,
  KnowledgeVersion,
  Lease,
  Profile,
} from '../types';
import type { EventPage, EventQuery, StateRepository } from '../ports/stateRepository';

const COLLECTIONS = {
  settings: 'settings',
  profiles: 'profiles',
  knowledge: 'knowledge',
  processedEmails: 'processedEmails',
  threadState: 'threadState',
  leases: 'leases',
  activity: 'activity',
  usage: 'usage',
  scanState: 'scanState',
  followups: 'followups',
  schedulerRuns: 'schedulerRuns',
  admins: 'admins',
  audit: 'audit',
} as const;

const nowIso = (): string => new Date().toISOString();
const ensureApp = (): void => {
  if (getApps().length === 0) {
    initializeApp();
  }
};

const claimFromData = (id: string, data: FirebaseFirestore.DocumentData): ClaimRecord => ({
  id,
  threadId: data.threadId,
  profileId: data.profileId,
  status: data.status,
  attempts: data.attempts,
  nextRetryAt: data.nextRetryAt ?? null,
  intentId: data.intentId ?? null,
  correlationId: data.correlationId ?? null,
  gmailResultId: data.gmailResultId ?? null,
  reason: data.reason ?? '',
  model: data.model ?? null,
  knowledgeVersionId: data.knowledgeVersionId ?? null,
  inputTokens: data.inputTokens ?? 0,
  outputTokens: data.outputTokens ?? 0,
  createdAt: data.createdAt,
  updatedAt: data.updatedAt,
});

export class FirestoreStateRepository implements StateRepository {
  private readonly db = (() => {
    ensureApp();
    return getFirestore();
  })();

  async getSettings(): Promise<GlobalSettings> {
    const snap = await this.db.collection(COLLECTIONS.settings).doc('global').get();
    const merged = { ...DEFAULT_SETTINGS, ...(snap.data() ?? {}) };
    return globalSettingsSchema.parse(merged);
  }

  async updateSettings(patch: Partial<GlobalSettings>, actorUid: string): Promise<GlobalSettings> {
    const updated = await this.db.runTransaction(async (tx) => {
      const ref = this.db.collection(COLLECTIONS.settings).doc('global');
      const snap = await tx.get(ref);
      const current = globalSettingsSchema.parse({ ...DEFAULT_SETTINGS, ...(snap.data() ?? {}) });
      const merged = globalSettingsSchema.parse({ ...current, ...patch });
      tx.set(ref, merged, { merge: false });
      tx.create(this.db.collection(COLLECTIONS.audit).doc(), {
        type: 'settings-update',
        actorUid,
        createdAt: nowIso(),
        patch,
      });
      return merged;
    });
    return updated;
  }

  async getAiConfig() {
    const snap = await this.db.collection(COLLECTIONS.settings).doc('ai').get();
    return aiConfigSchema.parse({ ...DEFAULT_AI_CONFIG, ...(snap.data() ?? {}) });
  }

  async updateAiConfig(config: AiConfig, actorUid: string) {
    const parsed = aiConfigSchema.parse(config);
    await this.db.runTransaction(async (tx) => {
      tx.set(this.db.collection(COLLECTIONS.settings).doc('ai'), parsed, { merge: false });
      tx.create(this.db.collection(COLLECTIONS.audit).doc(), {
        type: 'ai-config-update',
        actorUid,
        provider: parsed.provider,
        model: parsed.model,
        createdAt: nowIso(),
      });
    });
    return parsed;
  }

  async appendAudit(
    type: string,
    actorUid: string,
    metadata: Record<string, string | number | boolean | null>,
  ): Promise<void> {
    await this.db.collection(COLLECTIONS.audit).add({
      type,
      actorUid,
      ...metadata,
      createdAt: nowIso(),
    });
  }

  async acquireLease(owner: string, ttlMs: number, now: Date): Promise<Lease | null> {
    const lease = await this.db.runTransaction(async (tx) => {
      const ref = this.db.collection(COLLECTIONS.leases).doc(LEASE_KEY);
      const snap = await tx.get(ref);
      const existing = snap.data();
      const nowMs = now.getTime();
      const existingExpiry = existing ? Date.parse(existing.expiresAt as string) : 0;
      if (existing && existing.owner !== owner && existingExpiry > nowMs) {
        return null;
      }
      const token = (existing?.token ?? 0) + 1;
      const leaseValue: Lease = {
        key: LEASE_KEY,
        owner,
        token,
        expiresAt: new Date(nowMs + ttlMs).toISOString(),
      };
      tx.set(ref, leaseValue, { merge: false });
      return leaseValue;
    });
    return lease;
  }

  async checkLease(lease: Lease, now: Date): Promise<boolean> {
    const snap = await this.db.collection(COLLECTIONS.leases).doc(lease.key).get();
    if (!snap.exists) {
      return false;
    }
    const current = snap.data() as Lease;
    return (
      current.owner === lease.owner &&
      current.token === lease.token &&
      Date.parse(current.expiresAt) > now.getTime()
    );
  }

  async releaseLease(lease: Lease): Promise<void> {
    await this.db.runTransaction(async (tx) => {
      const ref = this.db.collection(COLLECTIONS.leases).doc(lease.key);
      const snap = await tx.get(ref);
      if (!snap.exists) {
        return;
      }
      const current = snap.data() as Lease;
      if (current.owner === lease.owner && current.token === lease.token) {
        tx.delete(ref);
      }
    });
  }

  async getScanCursor(): Promise<DiscoveryCursor> {
    const snap = await this.db.collection(COLLECTIONS.scanState).doc('inbox').get();
    return {
      pageToken: (snap.data()?.pageToken as string | undefined) ?? null,
      lastRescanAt: (snap.data()?.lastRescanAt as string | undefined) ?? null,
    };
  }

  async saveScanCursor(cursor: DiscoveryCursor): Promise<void> {
    await this.db.collection(COLLECTIONS.scanState).doc('inbox').set(cursor, { merge: false });
  }

  async claimMessage(
    messageId: string,
    threadId: string,
    profileId: string,
    now: Date,
  ): Promise<ClaimRecord | null> {
    return this.db.runTransaction(async (tx) => {
      const ref = this.db.collection(COLLECTIONS.processedEmails).doc(messageId);
      const existing = await tx.get(ref);
      if (existing.exists) {
        const status = (existing.data()?.status as string | undefined) ?? 'UNKNOWN';
        const nextRetryAt = Date.parse(String(existing.data()?.nextRetryAt ?? ''));
        if (status === 'DRAFT_INTENT' || status === 'SEND_INTENT' || status === 'UNCERTAIN') {
          return null;
        }
        if (status === 'RETRY' && Number.isFinite(nextRetryAt) && nextRetryAt > now.getTime()) {
          return null;
        }
        const terminal = [
          'IGNORE',
          'REVIEW',
          'DRAFTED',
          'ANSWERED',
          'DEFERRED',
          'UNCERTAIN',
          'FAILED',
          'SKIPPED',
        ];
        if (terminal.includes(status)) {
          return null;
        }
      }

      const createdAt = existing.exists
        ? (existing.data()?.createdAt as string)
        : now.toISOString();
      const attempts = existing.exists
        ? ((existing.data()?.attempts as number | undefined) ?? 0) + 1
        : 1;
      const claim: ClaimRecord = {
        id: messageId,
        threadId,
        profileId,
        status: 'CLAIMED',
        attempts,
        nextRetryAt: null,
        intentId: null,
        correlationId: null,
        gmailResultId: null,
        reason: '',
        model: null,
        knowledgeVersionId: null,
        inputTokens: 0,
        outputTokens: 0,
        createdAt,
        updatedAt: now.toISOString(),
      };
      tx.set(ref, claim, { merge: false });
      return claim;
    });
  }

  async getClaim(messageId: string): Promise<ClaimRecord | null> {
    const snap = await this.db.collection(COLLECTIONS.processedEmails).doc(messageId).get();
    return snap.exists ? claimFromData(messageId, snap.data() ?? {}) : null;
  }

  async saveClaim(claim: ClaimRecord): Promise<void> {
    await this.db
      .collection(COLLECTIONS.processedEmails)
      .doc(claim.id)
      .set(claim, { merge: false });
  }

  async countAutoRepliesForThread(threadId: string): Promise<number> {
    const snap = await this.db.collection(COLLECTIONS.threadState).doc(threadId).get();
    return Number(snap.data()?.autoReplyCount ?? 0);
  }

  async incrementThreadAutoReplies(threadId: string, now: Date): Promise<void> {
    await this.db
      .collection(COLLECTIONS.threadState)
      .doc(threadId)
      .set(
        {
          autoReplyCount: FieldValue.increment(1),
          updatedAt: now.toISOString(),
        },
        { merge: true },
      );
  }

  async reserveDailyBudget(dayKey: string, maxDaily: number): Promise<boolean> {
    return this.db.runTransaction(async (tx) => {
      const ref = this.db.collection(COLLECTIONS.usage).doc(`model-${dayKey}`);
      const snap = await tx.get(ref);
      const count = Number(snap.data()?.modelCalls ?? 0);
      if (count >= maxDaily) {
        return false;
      }

      tx.set(
        ref,
        {
          dayKey,
          modelCalls: count + 1,
          updatedAt: nowIso(),
        },
        { merge: true },
      );
      return true;
    });
  }

  async recordTokenUsage(dayKey: string, inputTokens: number, outputTokens: number): Promise<void> {
    await this.db
      .collection(COLLECTIONS.usage)
      .doc(`model-${dayKey}`)
      .set(
        {
          inputTokens: FieldValue.increment(inputTokens),
          outputTokens: FieldValue.increment(outputTokens),
          updatedAt: nowIso(),
        },
        { merge: true },
      );
  }

  async appendActivity(event: ActivityEvent): Promise<void> {
    await this.db.collection(COLLECTIONS.activity).add(event);
  }

  async queryEvents(query: EventQuery): Promise<EventPage> {
    let q: FirebaseFirestore.Query = this.db
      .collection(COLLECTIONS.activity)
      .orderBy('createdAt', 'desc')
      .limit(query.limit);
    if (query.status) {
      q = q.where('status', '==', query.status);
    }

    if (query.profileId) {
      q = q.where('profileId', '==', query.profileId);
    }
    if (query.fromIso) {
      q = q.where('createdAt', '>=', query.fromIso);
    }
    if (query.toIso) {
      q = q.where('createdAt', '<=', query.toIso);
    }
    if (query.cursor) {
      const cursorSnap = await this.db.collection(COLLECTIONS.activity).doc(query.cursor).get();
      if (cursorSnap.exists) {
        q = q.startAfter(cursorSnap);
      }
    }

    const snap = await q.get();
    const events = snap.docs.map((doc) => ({ ...(doc.data() as ActivityEvent) }));
    const nextCursor = snap.docs.length === query.limit ? snap.docs[snap.docs.length - 1].id : null;
    return { events, nextCursor };
  }

  async getSchedulerStatus() {
    const snap = await this.db
      .collection(COLLECTIONS.schedulerRuns)
      .orderBy('startedAt', 'desc')
      .limit(1)
      .get();
    if (snap.empty) return { lastStartedAt: null, lastCompletedAt: null };
    const data = snap.docs[0].data();
    return {
      lastStartedAt: (data.startedAt as string | undefined) ?? null,
      lastCompletedAt: (data.completedAt as string | undefined) ?? null,
    };
  }

  async getActivityCounts(): Promise<Record<string, number>> {
    const statuses = ['ANSWERED', 'DEFERRED', 'DRAFTED', 'IGNORE', 'REVIEW', 'UNCERTAIN', 'FAILED'];
    const counts = await Promise.all(
      statuses.map(async (status) => {
        const result = await this.db
          .collection(COLLECTIONS.activity)
          .where('status', '==', status)
          .count()
          .get();
        return [status, result.data().count] as const;
      }),
    );
    return Object.fromEntries(counts);
  }

  async getUsageByDay(limit: number) {
    const snap = await this.db
      .collection(COLLECTIONS.usage)
      .orderBy('dayKey', 'desc')
      .limit(limit)
      .get();
    return snap.docs.map((doc) => ({
      day: String(doc.data().dayKey),
      modelCalls: Number(doc.data().modelCalls ?? 0),
      inputTokens: Number(doc.data().inputTokens ?? 0),
      outputTokens: Number(doc.data().outputTokens ?? 0),
    }));
  }

  async listProfiles(): Promise<Profile[]> {
    const snap = await this.db.collection(COLLECTIONS.profiles).get();
    return snap.docs.map((doc) => profileSchema.parse({ id: doc.id, ...doc.data() }));
  }

  async upsertProfile(profile: Profile, actorUid: string): Promise<Profile> {
    await this.db
      .collection(COLLECTIONS.profiles)
      .doc(profile.id)
      .set(profileSchema.parse(profile), { merge: false });
    await this.db.collection(COLLECTIONS.audit).add({
      type: 'profile-upsert',
      actorUid,
      profileId: profile.id,
      createdAt: nowIso(),
    });
    return profile;
  }

  async deleteProfile(profileId: string, actorUid: string): Promise<void> {
    await this.db.collection(COLLECTIONS.profiles).doc(profileId).delete();
    await this.db.collection(COLLECTIONS.audit).add({
      type: 'profile-delete',
      actorUid,
      profileId,
      createdAt: nowIso(),
    });
  }

  async getPublishedKnowledge(profileId: string): Promise<KnowledgeVersion | null> {
    const snap = await this.db
      .collection(COLLECTIONS.knowledge)
      .doc(profileId)
      .collection('versions')
      .where('published', '==', true)
      .orderBy('publishedAt', 'desc')
      .limit(1)
      .get();
    if (snap.empty) {
      return null;
    }
    const doc = snap.docs[0];
    return {
      profileId,
      versionId: doc.id,
      markdown: String(doc.data().markdown ?? ''),
      published: Boolean(doc.data().published),
      createdAt: String(doc.data().createdAt),
      publishedAt: (doc.data().publishedAt as string | null | undefined) ?? null,
    };
  }

  async listKnowledgeVersions(profileId: string): Promise<KnowledgeVersion[]> {
    const snap = await this.db
      .collection(COLLECTIONS.knowledge)
      .doc(profileId)
      .collection('versions')
      .orderBy('createdAt', 'desc')
      .get();
    return snap.docs.map((doc) => ({
      profileId,
      versionId: doc.id,
      markdown: String(doc.data().markdown ?? ''),
      published: Boolean(doc.data().published),
      createdAt: String(doc.data().createdAt),
      publishedAt: (doc.data().publishedAt as string | null | undefined) ?? null,
    }));
  }

  async createKnowledgeVersion(
    version: KnowledgeVersion,
    actorUid: string,
  ): Promise<KnowledgeVersion> {
    await this.db
      .collection(COLLECTIONS.knowledge)
      .doc(version.profileId)
      .collection('versions')
      .doc(version.versionId)
      .set(version, { merge: false });
    await this.db.collection(COLLECTIONS.audit).add({
      type: 'knowledge-create',
      actorUid,
      profileId: version.profileId,
      versionId: version.versionId,
      createdAt: nowIso(),
    });
    return version;
  }

  async publishKnowledgeVersion(
    profileId: string,
    versionId: string,
    actorUid: string,
  ): Promise<void> {
    await this.db.runTransaction(async (tx) => {
      const versionsRef = this.db
        .collection(COLLECTIONS.knowledge)
        .doc(profileId)
        .collection('versions');
      const all = await tx.get(versionsRef);
      all.docs.forEach((doc) => {
        tx.update(doc.ref, { published: false, publishedAt: null });
      });
      tx.update(versionsRef.doc(versionId), { published: true, publishedAt: nowIso() });
      tx.create(this.db.collection(COLLECTIONS.audit).doc(), {
        type: 'knowledge-publish',
        actorUid,
        profileId,
        versionId,
        createdAt: nowIso(),
      });
    });
  }

  async createFollowup(input: {
    messageId: string;
    threadId: string;
    profileId: string;
    reason: string;
    status: 'open' | 'resolved' | 'dismissed';
    createdAt: string;
  }): Promise<string> {
    const doc = await this.db
      .collection(COLLECTIONS.followups)
      .add({ ...input, updatedAt: input.createdAt });
    return doc.id;
  }

  async listFollowups(limit: number): Promise<Array<Record<string, unknown>>> {
    const snap = await this.db
      .collection(COLLECTIONS.followups)
      .orderBy('createdAt', 'desc')
      .limit(limit)
      .get();
    return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  }

  async resolveFollowup(
    followupId: string,
    resolution: 'resolved' | 'dismissed',
    note: string,
    actorUid: string,
  ): Promise<void> {
    await this.db.collection(COLLECTIONS.followups).doc(followupId).set(
      {
        status: resolution,
        resolutionNote: note,
        resolvedBy: actorUid,
        updatedAt: nowIso(),
      },
      { merge: true },
    );
  }

  async startSchedulerRun(runId: string, nowIsoValue: string): Promise<void> {
    await this.db
      .collection(COLLECTIONS.schedulerRuns)
      .doc(runId)
      .set({ runId, startedAt: nowIsoValue, status: 'running' }, { merge: false });
  }

  async finishSchedulerRun(
    runId: string,
    summary: Record<string, unknown>,
    nowIsoValue: string,
  ): Promise<void> {
    await this.db.collection(COLLECTIONS.schedulerRuns).doc(runId).set(
      {
        status: 'completed',
        completedAt: nowIsoValue,
        summary,
      },
      { merge: true },
    );
  }

  async isAdmin(uid: string): Promise<boolean> {
    const snap = await this.db.collection(COLLECTIONS.admins).doc(uid).get();
    return snap.exists;
  }

  async bootstrapAdmin(uid: string, actor: string): Promise<void> {
    await this.db
      .collection(COLLECTIONS.admins)
      .doc(uid)
      .set({ uid, createdAt: nowIso(), createdBy: actor, role: 'admin' }, { merge: false });
  }
}

export const toFirestoreTimestamp = (iso: string): Timestamp => Timestamp.fromDate(new Date(iso));
