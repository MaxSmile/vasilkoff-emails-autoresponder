import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';
import type {
  ActivityEvent,
  AiSettings,
  AiTestResult,
  DashboardData,
  EmailAccount,
  FollowUpSettings,
  FollowUpTask,
  GlobalSettings,
  KnowledgeItem,
  ListResult,
  Profile,
} from './types';

interface BackendProfile {
  id: string;
  enabled: boolean;
  displayName: string;
  ownerAddress: string;
  aliases: string[];
  recipientAliases?: string[];
  signature: string;
  approvedSenderAlias: string | null;
  knowledgeVersion: string | null;
  allowedTopics: string[];
  restrictedTopics: string[];
  availabilityOverride: string | null;
  safeAutoSendTopics: string[];
  fixedDeferReply: string | null;
  updatedAt: string;
}

interface BackendEvent {
  runId: string;
  messageId: string;
  threadId: string;
  profileId: string;
  status: string;
  reason: string;
  createdAt: string;
}

interface BackendSettings {
  enabled: boolean;
  autoSend: boolean;
  replyDelayHours: number;
  maxDailyModelCalls: number;
  maxOutputTokens: number;
  availabilityMessage: string;
  [key: string]: unknown;
}

export async function call<TRequest, TResponse>(name: string, data?: TRequest): Promise<TResponse> {
  const callable = httpsCallable<TRequest | undefined, TResponse>(functions, name);
  try {
    const result = await callable(data);
    return result.data;
  } catch (error) {
    const raw = error as { code?: string; message?: string };
    const message =
      raw.message?.replace(/^Firebase: /, '').replace(/ \(.*\)$/, '') ||
      'The request could not be completed.';
    throw new Error(raw.code === 'permission-denied' ? `Access denied. ${message}` : message);
  }
}

const toProfile = (value: BackendProfile): Profile => ({
  id: value.id,
  name: value.displayName,
  emailAddress: value.ownerAddress,
  description: value.allowedTopics.join(', '),
  enabled: value.enabled,
  signature: value.signature,
  aliases: value.aliases,
  recipientAliases: value.recipientAliases ?? [],
  approvedSenderAlias: value.approvedSenderAlias,
  knowledgeVersion: value.knowledgeVersion,
  allowedTopics: value.allowedTopics,
  restrictedTopics: value.restrictedTopics,
  availabilityOverride: value.availabilityOverride,
  safeAutoSendTopics: value.safeAutoSendTopics,
  fixedDeferReply: value.fixedDeferReply,
  updatedAt: value.updatedAt,
});

const toEvent = (event: BackendEvent, index: number): ActivityEvent => ({
  id: `${event.runId}-${event.messageId}-${index}`,
  type:
    event.status === 'ANSWERED' || event.status === 'DRAFTED'
      ? 'replied'
      : event.status === 'FAILED'
        ? 'error'
        : 'processed',
  message: event.reason,
  profileId: event.profileId,
  threadId: event.threadId,
  createdAt: event.createdAt,
  status:
    event.status === 'FAILED'
      ? 'failed'
      : event.status === 'REVIEW' || event.status === 'UNCERTAIN'
        ? 'pending'
        : 'success',
  processorStatus: event.status,
});

export const adminApi = {
  globalSettings: () => call<Record<string, never>, GlobalSettings>('adminSettingsGet', {}),
  saveGlobalSettings: (settings: GlobalSettings) =>
    call<GlobalSettings & { confirmation: string }, GlobalSettings>('adminSettingsUpdate', {
      ...settings,
      confirmation: 'CONFIRM_SETTINGS_CHANGE',
    }),
  dashboard: async (): Promise<DashboardData> => {
    const value = await call<
      Record<string, never>,
      {
        settings: BackendSettings;
        followupsOpen: number;
        recentEvents: BackendEvent[];
        scheduler: { lastStartedAt: string | null; lastCompletedAt: string | null };
        counts: Record<string, number>;
        tokenUsage: Array<{
          day: string;
          modelCalls: number;
          inputTokens: number;
          outputTokens: number;
        }>;
      }
    >('adminDashboardGet', {});
    const profiles = await adminApi.profiles();
    const events = value.recentEvents.map(toEvent);
    return {
      emailsProcessed: events.length,
      repliesSent: value.counts.ANSWERED ?? 0,
      pendingFollowUps: value.followupsOpen,
      activeProfiles: profiles.items.filter((profile) => profile.enabled).length,
      recentActivity: events,
      settings: value.settings,
      scheduler: value.scheduler,
      counts: value.counts,
      tokenUsage: value.tokenUsage,
    };
  },
  activity: async (limit = 50, cursor?: string): Promise<ListResult<ActivityEvent>> => {
    const value = await call<
      { limit: number; cursor: string | null },
      { events: BackendEvent[]; nextCursor: string | null }
    >('adminEventsList', { limit, cursor: cursor ?? null });
    return { items: value.events.map(toEvent), nextCursor: value.nextCursor ?? undefined };
  },
  profiles: async (): Promise<ListResult<Profile>> => {
    const value = await call<Record<string, never>, { profiles: BackendProfile[] }>(
      'adminProfilesList',
      {},
    );
    return { items: value.profiles.map(toProfile) };
  },
  saveProfile: async (profile: Omit<Profile, 'id'> & { id?: string }): Promise<Profile> => {
    const result = await call<BackendProfile, { profile: BackendProfile }>('adminProfilesUpsert', {
      id:
        profile.id ||
        profile.emailAddress
          .split('@')[0]
          .replace(/[^a-z0-9-]/gi, '-')
          .toLowerCase(),
      enabled: profile.enabled,
      displayName: profile.name,
      ownerAddress: profile.emailAddress,
      aliases: profile.aliases ?? [profile.emailAddress],
      recipientAliases: profile.recipientAliases ?? [],
      signature: profile.signature ?? '',
      approvedSenderAlias: profile.approvedSenderAlias ?? null,
      knowledgeVersion: profile.knowledgeVersion ?? null,
      allowedTopics: profile.allowedTopics ?? [],
      restrictedTopics: profile.restrictedTopics ?? [],
      availabilityOverride: profile.availabilityOverride ?? null,
      safeAutoSendTopics: profile.safeAutoSendTopics ?? [],
      fixedDeferReply: profile.fixedDeferReply ?? null,
      updatedAt: new Date().toISOString(),
    });
    return toProfile(result.profile);
  },
  deleteProfile: (id: string) =>
    call<{ profileId: string }, { ok: true }>('adminProfilesDelete', { profileId: id }),
  knowledge: async (): Promise<ListResult<KnowledgeItem>> => {
    const profiles = await adminApi.profiles();
    const groups = await Promise.all(
      profiles.items.map(async (profile) => {
        const response = await call<
          { profileId: string },
          {
            versions: Array<{
              profileId: string;
              versionId: string;
              markdown: string;
              published: boolean;
              createdAt: string;
              publishedAt: string | null;
            }>;
          }
        >('adminKnowledgeListVersions', { profileId: profile.id });
        return response.versions.map((version) => ({
          id: version.versionId,
          profileId: version.profileId,
          title: profile.name,
          content: version.markdown,
          slug: `${profile.id}-${version.versionId}`,
          tags: [profile.id],
          enabled: version.published,
          version: undefined,
          updatedAt: version.createdAt,
          publishedAt: version.publishedAt ?? undefined,
        }));
      }),
    );
    return { items: groups.flat() };
  },
  saveKnowledge: async (
    item: Omit<KnowledgeItem, 'id'> & { id?: string },
  ): Promise<KnowledgeItem> => {
    const profileId = item.profileId ?? item.tags?.[0];
    if (!profileId) throw new Error('Select a profile before publishing knowledge.');
    const result = await call<
      { profileId: string; markdown: string },
      {
        version: {
          profileId: string;
          versionId: string;
          markdown: string;
          published: boolean;
          createdAt: string;
          publishedAt: string | null;
        };
      }
    >('adminKnowledgeCreateVersion', { profileId, markdown: item.content });
    return {
      ...item,
      id: result.version.versionId,
      enabled: false,
      updatedAt: result.version.createdAt,
    };
  },
  publishKnowledge: async (
    item: Omit<KnowledgeItem, 'id'> & { id?: string },
  ): Promise<KnowledgeItem> => {
    const created = await adminApi.saveKnowledge(item);
    await call<{ profileId: string; versionId: string }, { ok: true }>(
      'adminKnowledgePublishVersion',
      { profileId: created.profileId ?? created.tags?.[0] ?? '', versionId: created.id },
    );
    return { ...created, enabled: true, publishedAt: new Date().toISOString() };
  },
  aiSettings: async (): Promise<AiSettings> => {
    const settings = await call<Record<string, never>, BackendSettings>('adminSettingsGet', {});
    const ai = await call<
      Record<string, never>,
      { provider: 'gemini'; model: string; hasApiKey: boolean }
    >('adminAiConfigGet', {});
    return {
      provider: 'gemini',
      model: ai.model,
      maxTokens: settings.maxOutputTokens,
      systemPrompt: 'Fixed server-side assistant policy',
      hasApiKey: ai.hasApiKey,
      dailyBudget: settings.maxDailyModelCalls,
    };
  },
  saveAiSettings: async (settings: AiSettings): Promise<AiSettings> => {
    await call<Partial<BackendSettings> & { confirmation: string }, BackendSettings>(
      'adminSettingsUpdate',
      {
        maxOutputTokens: settings.maxTokens,
        maxDailyModelCalls: settings.dailyBudget,
        confirmation: 'CONFIRM_SETTINGS_CHANGE',
      },
    );
    await call<
      { provider: 'gemini'; model: string; updatedAt: string },
      { provider: 'gemini'; model: string }
    >('adminAiConfigUpdate', {
      provider: 'gemini',
      model: settings.model,
      updatedAt: new Date().toISOString(),
    });
    return { ...settings, provider: 'gemini' };
  },
  rotateAiKey: async (apiKey: string): Promise<AiSettings> => {
    await call<{ candidate: string }, { version: string }>('adminKeyRotate', { candidate: apiKey });
    return { ...(await adminApi.aiSettings()), hasApiKey: true };
  },
  removeAiKey: async (): Promise<AiSettings> => {
    await call<{ confirm: 'REMOVE' }, { ok: true }>('adminKeyRemove', { confirm: 'REMOVE' });
    return { ...(await adminApi.aiSettings()), hasApiKey: false };
  },
  testAi: async (candidate: string): Promise<AiTestResult> => {
    const started = Date.now();
    const result = await call<{ candidate: string }, { ok: boolean; model: string }>(
      'adminKeyTest',
      { candidate },
    );
    return {
      content: result.ok ? 'Connection succeeded.' : 'Connection failed.',
      model: result.model,
      durationMs: Date.now() - started,
    };
  },
  accounts: async (): Promise<ListResult<EmailAccount>> => ({ items: [] }),
  followUp: async (): Promise<FollowUpSettings> => {
    const settings = await call<Record<string, never>, BackendSettings>('adminSettingsGet', {});
    return {
      enabled: settings.enabled,
      delayHours: settings.replyDelayHours,
      maxAttempts: 3,
      onlyBusinessHours: false,
      timezone: 'Etc/UTC',
      template: settings.availabilityMessage,
      weekdays: [1, 2, 3, 4, 5],
    };
  },
  followUpTasks: async (limit = 50): Promise<ListResult<FollowUpTask>> => {
    const result = await call<
      { limit: number },
      {
        followups: Array<{
          id: string;
          threadId: string;
          reason: string;
          status: string;
          createdAt: string;
        }>;
      }
    >('adminFollowupsList', { limit });
    return {
      items: result.followups.map((item) => ({
        id: item.id,
        recipient: item.threadId,
        subject: item.reason,
        attempt: 1,
        maxAttempts: 3,
        scheduledAt: item.createdAt,
        status:
          item.status === 'resolved'
            ? 'sent'
            : item.status === 'dismissed'
              ? 'cancelled'
              : 'pending',
        lastError: undefined,
      })),
    };
  },
  resolveFollowUp: async (
    id: string,
    resolution: 'resolved' | 'dismissed',
    note = 'Resolved by administrator',
  ): Promise<FollowUpTask> => {
    await call<
      { followupId: string; resolution: 'resolved' | 'dismissed'; note: string },
      { ok: true }
    >('adminFollowupsResolve', { followupId: id, resolution, note });
    return {
      id,
      recipient: '',
      attempt: 1,
      maxAttempts: 3,
      scheduledAt: new Date().toISOString(),
      status: resolution === 'resolved' ? 'sent' : 'cancelled',
    };
  },
  saveFollowUp: async (settings: FollowUpSettings): Promise<FollowUpSettings> => {
    await call<Partial<BackendSettings> & { confirmation: string }, BackendSettings>(
      'adminSettingsUpdate',
      {
        enabled: settings.enabled,
        replyDelayHours: settings.delayHours,
        availabilityMessage: settings.template,
        confirmation: 'CONFIRM_SETTINGS_CHANGE',
      },
    );
    return settings;
  },
};
