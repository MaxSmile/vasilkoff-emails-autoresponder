import { APP_REGION, readRuntimeFlags } from '../config';
import { FirestoreStateRepository } from '../adapters/firestoreStateRepository';
import { GoogleGmailGateway } from '../adapters/googleGmailGateway';
import { GoogleGeminiGateway } from '../adapters/googleGeminiGateway';
import { SecretManagerKeyManager } from '../adapters/secretManagerKeyManager';
import { FailClosedGeminiGateway } from '../adapters/failClosedGeminiGateway';
import { FailClosedKeyManager } from '../adapters/failClosedKeyManager';
import { AdminService } from './adminService';
import { EmailProcessor } from '../domain/processor';
import { systemClock } from '../util/clock';

const env = (key: string): string => {
  const value = process.env[key];
  if (!value) {
    throw new Error(`missing-env-${key}`);
  }
  return value;
};

const runtime = readRuntimeFlags();
const state = new FirestoreStateRepository();

const projectId =
  process.env.GCLOUD_PROJECT ?? JSON.parse(process.env.FIREBASE_CONFIG ?? '{}').projectId ?? '';
const keyManager = projectId
  ? new SecretManagerKeyManager(projectId, runtime.geminiSecretName)
  : new FailClosedKeyManager();

const buildProcessor = (): EmailProcessor => {
  const gmail = new GoogleGmailGateway({
    clientId: env('GMAIL_CLIENT_ID'),
    clientSecret: env('GMAIL_CLIENT_SECRET'),
    refreshToken: env('GMAIL_REFRESH_TOKEN'),
    redirectUri: process.env.GMAIL_REDIRECT_URI ?? 'http://127.0.0.1:8089/oauth2callback',
    userId: runtime.gmailUserId,
  });

  const gemini =
    projectId && keyManager instanceof SecretManagerKeyManager
      ? new GoogleGeminiGateway(keyManager)
      : new FailClosedGeminiGateway();
  return new EmailProcessor({ state, gmail, gemini, clock: systemClock });
};

export const container = {
  region: APP_REGION,
  state,
  keyManager,
  adminService: new AdminService(state, keyManager),
  processor: {
    run: async (owner: string) => buildProcessor().run(owner),
  },
};
