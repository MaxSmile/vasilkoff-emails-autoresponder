import { z } from 'zod';
import { updateSettingsSchema } from '../schemas';
import { container } from '../app/container';
import { assertAdmin } from '../util/auth';
import { callable } from './helpers';

export const adminSettingsGet = callable(z.object({}).passthrough(), async (request) => {
  await assertAdmin(request, container.state);
  return container.adminService.getSettings();
});

export const adminSettingsUpdate = callable(updateSettingsSchema, async (request) => {
  const uid = await assertAdmin(request, container.state);
  return container.adminService.updateSettings(request.data, uid);
});
