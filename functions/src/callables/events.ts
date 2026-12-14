import { eventQuerySchema } from '../schemas';
import { container } from '../app/container';
import { assertAdmin } from '../util/auth';
import { callable } from './helpers';

export const adminEventsList = callable(eventQuerySchema, async (request) => {
  await assertAdmin(request, container.state);
  return container.adminService.listEvents({
    limit: request.data.limit ?? 50,
    cursor: request.data.cursor ?? null,
    status: request.data.status ?? null,
    profileId: request.data.profileId ?? null,
    fromIso: request.data.fromIso ?? null,
    toIso: request.data.toIso ?? null,
  });
});
