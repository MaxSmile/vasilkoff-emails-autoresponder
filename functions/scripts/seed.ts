import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { DEFAULT_SETTINGS } from '../src/config';

const main = async (): Promise<void> => {
  const force = process.argv.includes('--force');
  if (getApps().length === 0) {
    initializeApp();
  }

  const db = getFirestore();
  const now = new Date().toISOString();
  const settingsRef = db.collection('settings').doc('global');
  if (!(await settingsRef.get()).exists || force) {
    await settingsRef.set(DEFAULT_SETTINGS, { merge: false });
  }

  const profiles = [
    { id: 'personal', displayName: 'Personal' },
    { id: 'vasilkoff', displayName: 'Vasilkoff' },
    { id: 'voice-vpn', displayName: 'Voice VPN' },
    { id: 'snapsign', displayName: 'SnapSign' },
    { id: 'uaant', displayName: 'UAANT' },
  ];

  for (const profile of profiles) {
    const profileRef = db.collection('profiles').doc(profile.id);
    if (!(await profileRef.get()).exists || force) {
      await profileRef.set(
        {
          enabled: false,
          displayName: profile.displayName,
          ownerAddress: `${profile.id}@operator.invalid`,
          aliases: [`${profile.id}@operator.invalid`],
          recipientAliases: [],
          signature: '',
          approvedSenderAlias: null,
          knowledgeVersion: null,
          allowedTopics: [],
          restrictedTopics: [],
          availabilityOverride: null,
          safeAutoSendTopics: [],
          fixedDeferReply: null,
          updatedAt: now,
        },
        { merge: false },
      );
    }

    const knowledgePath = resolve(process.cwd(), '..', 'knowledge', `${profile.id}.md`);
    let markdown = `# ${profile.displayName}\n\n[operator content required]`;
    try {
      markdown = await readFile(knowledgePath, 'utf8');
    } catch {
      markdown = `# ${profile.displayName}\n\n[operator content required]`;
    }

    const versions = db.collection('knowledge').doc(profile.id).collection('versions');
    const existing = await versions.limit(1).get();
    if (!existing.empty && !force) {
      continue;
    }
    const versionId = `seed-${Date.now()}`;
    await versions.doc(versionId).set({
      profileId: profile.id,
      versionId,
      markdown,
      published: false,
      createdAt: now,
      publishedAt: null,
    });
  }

  console.log(
    'Seed complete: five profiles and unpublished knowledge prepared in disabled state; use --force only when replacing reviewed data is intended',
  );
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
