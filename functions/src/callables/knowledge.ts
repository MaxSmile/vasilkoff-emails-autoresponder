import { z } from 'zod';
import { container } from '../app/container';
import { assertAdmin } from '../util/auth';
import { callable } from './helpers';

export const adminKnowledgeListVersions = callable(
  z.object({ profileId: z.string().trim().min(1) }),
  async (request) => {
    await assertAdmin(request, container.state);
    return { versions: await container.adminService.listKnowledgeVersions(request.data.profileId) };
  },
);

export const adminKnowledgeCreateVersion = callable(
  z.object({ profileId: z.string().trim().min(1), markdown: z.string().min(1).max(120000) }),
  async (request) => {
    const uid = await assertAdmin(request, container.state);
    const version = await container.adminService.createKnowledgeVersion(
      request.data.profileId,
      request.data.markdown,
      uid,
    );
    return { version };
  },
);

export const adminKnowledgePublishVersion = callable(
  z.object({ profileId: z.string().trim().min(1), versionId: z.string().trim().min(1) }),
  async (request) => {
    const uid = await assertAdmin(request, container.state);
    await container.adminService.publishKnowledge(
      request.data.profileId,
      request.data.versionId,
      uid,
    );
    return { ok: true };
  },
);
