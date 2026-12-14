import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const main = async (): Promise<void> => {
  if (getApps().length === 0) {
    initializeApp();
  }

  const limitArg = process.argv.find((value) => value.startsWith('--limit='));
  const limit = Math.max(1, Math.min(20, Number(limitArg?.split('=')[1] ?? '5')));

  const db = getFirestore();
  const settings = await db.collection('settings').doc('global').get();
  const recent = await db.collection('activity').orderBy('createdAt', 'desc').limit(limit).get();
  const followups = await db.collection('followups').where('status', '==', 'open').limit(limit).get();

  console.log('Settings:', settings.data() ?? null);
  console.log('Recent activity count:', recent.size);
  for (const doc of recent.docs) {
    console.log(doc.id, doc.data());
  }
  console.log('Open followups count:', followups.size);
  for (const doc of followups.docs) {
    console.log(doc.id, doc.data());
  }
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
