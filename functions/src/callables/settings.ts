import { z } from 'zod';
import { adminSettingsUpdateSchema } from '../schemas';
import { container } from '../app/container';
import { assertAdmin } from '../util/auth';
import { callable } from './helpers';

export const adminSettingsGet = callable(z.object({}).passthrough(), async (request) => {
  await assertAdmin(request, container.state);
  return container.adminService.getSettings();
});

export const adminSettingsUpdate = callable(adminSettingsUpdateSchema, async (request) => {
  const uid = await assertAdmin(request, container.state);
  const { confirmation: _confirmation, ...settings } = request.data;
  return container.adminService.updateSettings(settings, uid);
});
