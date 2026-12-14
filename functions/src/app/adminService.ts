import { globalSettingsSchema, knowledgeVersionSchema, profileSchema } from '../schemas';
import { newId } from '../util/hash';
import type { KeyManager } from '../ports/keyManager';
import type { StateRepository } from '../ports/stateRepository';
import type { GlobalSettings, KnowledgeVersion, Profile } from '../types';

export class AdminService {
  constructor(
    private readonly state: StateRepository,
    private readonly keyManager: KeyManager
  ) {}

  async dashboard(): Promise<Record<string, unknown>> {
    const settings = await this.state.getSettings();
    const followups = await this.state.listFollowups(20);
    const events = await this.state.queryEvents({ limit: 20, cursor: null });
    return {
      settings,
      followupsOpen: followups.filter((f) => f.status === 'open').length,
      recentEvents: events.events
    };
  }

  async listEvents(query: { limit: number; cursor: string | null; status: string | null; profileId: string | null; fromIso: string | null; toIso: string | null }) {
    return this.state.queryEvents(query);
  }

  async getSettings(): Promise<GlobalSettings> {
    return this.state.getSettings();
  }

  async updateSettings(patch: Partial<GlobalSettings>, actorUid: string): Promise<GlobalSettings> {
    const validated = globalSettingsSchema.partial().parse(patch);
    return this.state.updateSettings(validated, actorUid);
  }

  async listProfiles(): Promise<Profile[]> {
    return this.state.listProfiles();
  }

  async upsertProfile(input: Profile, actorUid: string): Promise<Profile> {
    const parsed = profileSchema.parse(input);
    return this.state.upsertProfile(parsed, actorUid);
  }

  async deleteProfile(profileId: string, actorUid: string): Promise<void> {
    await this.state.deleteProfile(profileId, actorUid);
  }

  async listKnowledgeVersions(profileId: string): Promise<KnowledgeVersion[]> {
    return this.state.listKnowledgeVersions(profileId);
  }

  async createKnowledgeVersion(profileId: string, markdown: string, actorUid: string): Promise<KnowledgeVersion> {
    const now = new Date().toISOString();
    const version = knowledgeVersionSchema.parse({
      profileId,
      versionId: `v-${Date.now()}-${newId().slice(0, 8)}`,
      markdown,
      published: false,
      createdAt: now,
      publishedAt: null
    });
    return this.state.createKnowledgeVersion(version, actorUid);
  }

  async publishKnowledge(profileId: string, versionId: string, actorUid: string): Promise<void> {
    await this.state.publishKnowledgeVersion(profileId, versionId, actorUid);
  }

  async rotateGeminiKey(candidate: string): Promise<{ version: string }> {
    return this.keyManager.rotateGeminiApiKey(candidate);
  }

  async testGeminiKey(candidate: string): Promise<{ ok: boolean; model: string }> {
    return this.keyManager.testGeminiApiKey(candidate);
  }

  async removeGeminiKeys(): Promise<void> {
    await this.keyManager.disableGeminiKeys();
  }

  async listFollowups(limit: number): Promise<Array<Record<string, unknown>>> {
    return this.state.listFollowups(limit);
  }

  async resolveFollowup(followupId: string, resolution: 'resolved' | 'dismissed', note: string, actorUid: string): Promise<void> {
    await this.state.resolveFollowup(followupId, resolution, note, actorUid);
  }
}
