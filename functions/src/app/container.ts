import { APP_REGION, readRuntimeFlags } from '../config';
import { FirestoreStateRepository } from '../adapters/firestoreStateRepository';
import { GoogleGmailGateway } from '../adapters/googleGmailGateway';
import { GoogleGeminiGateway } from '../adapters/googleGeminiGateway';
import { SecretManagerKeyManager } from '../adapters/secretManagerKeyManager';
import { FailClosedGmailGateway } from '../adapters/failClosedGmailGateway';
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

const keyManager = runtime.externalApisEnabled
  ? new SecretManagerKeyManager(env('GCLOUD_PROJECT'), runtime.geminiSecretName, runtime.geminiModel)
  : new FailClosedKeyManager();

const gmail = runtime.externalApisEnabled
  ? new GoogleGmailGateway({
      clientId: env('GMAIL_CLIENT_ID'),
      clientSecret: env('GMAIL_CLIENT_SECRET'),
      refreshToken: env('GMAIL_REFRESH_TOKEN'),
      redirectUri: process.env.GMAIL_REDIRECT_URI ?? 'http://127.0.0.1:8089/oauth2callback',
      userId: runtime.gmailUserId
    })
  : new FailClosedGmailGateway();

const gemini = runtime.externalApisEnabled ? new GoogleGeminiGateway(keyManager, runtime.geminiModel) : new FailClosedGeminiGateway();

export const container = {
  region: APP_REGION,
  state,
  keyManager,
  adminService: new AdminService(state, keyManager),
  processor: new EmailProcessor({ state, gmail, gemini, clock: systemClock })
};
