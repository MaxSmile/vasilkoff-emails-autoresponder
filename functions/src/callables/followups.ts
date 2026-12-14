import { z } from 'zod';
import { followupResolveSchema } from '../schemas';
import { container } from '../app/container';
import { assertAdmin } from '../util/auth';
import { callable } from './helpers';

export const adminFollowupsList = callable(
  z.object({ limit: z.number().int().min(1).max(200).default(50) }),
  async (request) => {
    await assertAdmin(request, container.state);
    return { followups: await container.adminService.listFollowups(request.data.limit ?? 50) };
  },
);

export const adminFollowupsResolve = callable(followupResolveSchema, async (request) => {
  const uid = await assertAdmin(request, container.state);
  await container.adminService.resolveFollowup(
    request.data.followupId,
    request.data.resolution,
    request.data.note,
    uid,
  );
  return { ok: true };
});
