import { onSchedule } from 'firebase-functions/v2/scheduler';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { APP_REGION, PROCESSOR_SCHEDULE } from './config';
import { container } from './app/container';
import { assertAdmin } from './util/auth';
import { adminDashboardGet } from './callables/dashboard';
import { adminEventsList } from './callables/events';
import { adminSettingsGet, adminSettingsUpdate } from './callables/settings';
import { adminProfilesDelete, adminProfilesList, adminProfilesUpsert } from './callables/profiles';
import { adminKnowledgeCreateVersion, adminKnowledgeListVersions, adminKnowledgePublishVersion } from './callables/knowledge';
import { adminKeyRemove, adminKeyRotate, adminKeyTest } from './callables/key';
import { adminFollowupsList, adminFollowupsResolve } from './callables/followups';

export const processEmails = onSchedule(
  {
    region: APP_REGION,
    schedule: PROCESSOR_SCHEDULE,
    timeZone: 'UTC',
    timeoutSeconds: 120,
    memory: '256MiB',
    maxInstances: 1,
    concurrency: 1,
    retryCount: 0
  },
  async () => {
    await container.processor.run('scheduler');
  }
);

export const adminProcessEmailsNow = onCall({ region: APP_REGION }, async (request) => {
  await assertAdmin(request, container.state);
  try {
    return await container.processor.run(`admin:${request.auth?.uid ?? 'unknown'}`);
  } catch {
    throw new HttpsError('internal', 'Processor run failed');
  }
});

export {
  adminDashboardGet,
  adminEventsList,
  adminSettingsGet,
  adminSettingsUpdate,
  adminProfilesList,
  adminProfilesUpsert,
  adminProfilesDelete,
  adminKnowledgeListVersions,
  adminKnowledgeCreateVersion,
  adminKnowledgePublishVersion,
  adminKeyTest,
  adminKeyRotate,
  adminKeyRemove,
  adminFollowupsList,
  adminFollowupsResolve
};
