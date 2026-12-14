import { z } from 'zod';
import { container } from '../app/container';
import { assertAdmin } from '../util/auth';
import { callable } from './helpers';

export const adminDashboardGet = callable(z.object({}).passthrough(), async (request) => {
  await assertAdmin(request, container.state);
  return container.adminService.dashboard();
});
