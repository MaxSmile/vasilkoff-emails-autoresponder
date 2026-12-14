import { z } from 'zod';
import { profileSchema } from '../schemas';
import { container } from '../app/container';
import { assertAdmin } from '../util/auth';
import { callable } from './helpers';

export const adminProfilesList = callable(z.object({}).passthrough(), async (request) => {
  await assertAdmin(request, container.state);
  return { profiles: await container.adminService.listProfiles() };
});

export const adminProfilesUpsert = callable(profileSchema, async (request) => {
  const uid = await assertAdmin(request, container.state);
  const profile = await container.adminService.upsertProfile(
    {
      id: request.data.id,
      enabled: request.data.enabled ?? false,
      displayName: request.data.displayName,
      ownerAddress: request.data.ownerAddress,
      aliases: request.data.aliases,
      recipientAliases: request.data.recipientAliases ?? [],
      signature: request.data.signature ?? '',
      approvedSenderAlias: request.data.approvedSenderAlias ?? null,
      knowledgeVersion: request.data.knowledgeVersion ?? null,
      allowedTopics: request.data.allowedTopics ?? [],
      restrictedTopics: request.data.restrictedTopics ?? [],
      availabilityOverride: request.data.availabilityOverride ?? null,
      safeAutoSendTopics: request.data.safeAutoSendTopics ?? [],
      fixedDeferReply: request.data.fixedDeferReply ?? null,
      updatedAt: request.data.updatedAt,
    },
    uid,
  );
  return { profile };
});

export const adminProfilesDelete = callable(
  z.object({ profileId: z.string().trim().min(1) }),
  async (request) => {
    const uid = await assertAdmin(request, container.state);
    await container.adminService.deleteProfile(request.data.profileId, uid);
    return { ok: true };
  },
);
