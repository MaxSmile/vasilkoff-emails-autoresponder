import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const main = async (): Promise<void> => {
  const arg = process.argv.find((value) => value.startsWith('--uid='));
  if (!arg) {
    throw new Error('Usage: npm run bootstrap:admin -- --uid=<firebase-uid>');
  }
  const uid = arg.split('=')[1];
  if (!uid) {
    throw new Error('uid is required');
  }

  if (getApps().length === 0) {
    initializeApp();
  }

  const db = getFirestore();
  await db.collection('admins').doc(uid).set({
    uid,
    role: 'admin',
    createdAt: new Date().toISOString(),
    createdBy: 'bootstrap-script',
  });

  console.log(`Admin bootstrap complete for uid=${uid}`);
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
