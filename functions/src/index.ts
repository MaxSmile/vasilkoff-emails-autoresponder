import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import { APP_REGION, PROCESSOR_SCHEDULE } from './config';
import { container } from './app/container';
import { adminDashboardGet } from './callables/dashboard';
import { adminEventsList } from './callables/events';
import { adminSettingsGet, adminSettingsUpdate } from './callables/settings';
import { adminProfilesDelete, adminProfilesList, adminProfilesUpsert } from './callables/profiles';
import {
  adminKnowledgeCreateVersion,
  adminKnowledgeListVersions,
  adminKnowledgePublishVersion,
} from './callables/knowledge';
import { adminKeyRemove, adminKeyRotate, adminKeyTest } from './callables/key';
import { adminFollowupsList, adminFollowupsResolve } from './callables/followups';
import { adminAiConfigGet, adminAiConfigUpdate } from './callables/ai';

const gmailClientId = defineSecret('GMAIL_CLIENT_ID');
const gmailClientSecret = defineSecret('GMAIL_CLIENT_SECRET');
const gmailRefreshToken = defineSecret('GMAIL_REFRESH_TOKEN');

export const processEmails = onSchedule(
  {
    region: APP_REGION,
    schedule: PROCESSOR_SCHEDULE,
    timeZone: 'Etc/UTC',
    timeoutSeconds: 120,
    memory: '256MiB',
    cpu: 'gcf_gen1',
    maxInstances: 1,
    concurrency: 1,
    retryCount: 0,
    secrets: [gmailClientId, gmailClientSecret, gmailRefreshToken],
  },
  async () => {
    try {
      await container.processor.run('scheduler');
    } catch (error) {
      const reason =
        error instanceof Error && error.message === 'gmail-authorization-failure'
          ? 'gmail-authorization-failure'
          : error instanceof Error && error.message === 'gmail-outcome-uncertain'
            ? 'gmail-outcome-uncertain'
            : 'processor-error';
      console.error(JSON.stringify({ event: 'processor-run-failed', reason }));
    }
  },
);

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
  adminFollowupsResolve,
  adminAiConfigGet,
  adminAiConfigUpdate,
};
