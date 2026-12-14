import { z } from 'zod';
import { container } from '../app/container';
import { aiConfigSchema } from '../schemas';
import { assertAdmin } from '../util/auth';
import { callable } from './helpers';

export const adminAiConfigGet = callable(z.object({}).passthrough(), async (request) => {
  await assertAdmin(request, container.state);
  return container.adminService.getAiStatus();
});

export const adminAiConfigUpdate = callable(aiConfigSchema, async (request) => {
  const uid = await assertAdmin(request, container.state);
  return container.adminService.updateAiConfig(
    { ...request.data, updatedAt: new Date().toISOString() },
    uid,
  );
});
