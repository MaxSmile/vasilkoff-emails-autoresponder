import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import { google } from 'googleapis';

const redact = (value: string): string =>
  createHash('sha256').update(value).digest('hex').slice(0, 12);

const main = async (): Promise<void> => {
  if (getApps().length === 0) {
    initializeApp();
  }

  const limitArg = process.argv.find((value) => value.startsWith('--limit='));
  const limit = Math.max(1, Math.min(20, Number(limitArg?.split('=')[1] ?? '5')));

  const db = getFirestore();
  const settings = await db.collection('settings').doc('global').get();
  const recent = await db.collection('activity').orderBy('createdAt', 'desc').limit(limit).get();
  const followups = await db
    .collection('followups')
    .where('status', '==', 'open')
    .limit(limit)
    .get();

  console.log('Settings:', settings.data() ?? null);
  console.log('Recent activity count:', recent.size);
  for (const doc of recent.docs) {
    const data = doc.data();
    console.log({
      id: doc.id,
      status: data.status,
      reason: data.reason,
      createdAt: data.createdAt,
      threadId: redact(String(data.threadId ?? '')),
    });
  }
  console.log('Open followups count:', followups.size);
  for (const doc of followups.docs) {
    const data = doc.data();
    console.log({
      id: doc.id,
      status: data.status,
      reason: data.reason,
      threadId: redact(String(data.threadId ?? '')),
      createdAt: data.createdAt,
    });
  }

  const clientId = process.env.GMAIL_CLIENT_ID;
  const clientSecret = process.env.GMAIL_CLIENT_SECRET;
  const refreshToken = process.env.GMAIL_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      'Set Gmail credentials in the local environment for the read-only mailbox probe.',
    );
  }
  const oauth = new google.auth.OAuth2(
    clientId,
    clientSecret,
    'http://127.0.0.1:8089/oauth2callback',
  );
  oauth.setCredentials({ refresh_token: refreshToken });
  const gmail = google.gmail({ version: 'v1', auth: oauth });
  const activationAt = String(settings.data()?.activationAt ?? '').slice(0, 10);
  if (!activationAt) {
    console.log('Mailbox probe skipped: activationAt is not configured.');
    return;
  }
  const candidates = await gmail.users.messages.list({
    userId: process.env.GMAIL_USER_ID ?? 'me',
    maxResults: limit,
    q: `in:inbox -in:spam -in:trash after:${activationAt} older_than:1d`,
  });
  console.log(`Read-only mailbox candidates: ${(candidates.data.messages ?? []).length}`);
  for (const candidate of candidates.data.messages ?? []) {
    console.log({
      messageId: redact(candidate.id ?? ''),
      threadId: redact(candidate.threadId ?? ''),
      mailAction: 'none',
      modelAction: 'none',
    });
  }
  console.log(
    'Inspection complete: no draft, send, label, model call, or mailbox mutation was made.',
  );
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
