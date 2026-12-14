import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { DEFAULT_SETTINGS } from '../src/config';

const main = async (): Promise<void> => {
  if (getApps().length === 0) {
    initializeApp();
  }

  const db = getFirestore();
  const now = new Date().toISOString();
  await db.collection('settings').doc('global').set(DEFAULT_SETTINGS, { merge: true });

  const profiles = [
    { id: 'personal', displayName: 'Personal', ownerAddress: 'owner@example.com' },
    { id: 'vasilkoff', displayName: 'Vasilkoff', ownerAddress: 'contact@vasilkoff.com' },
    { id: 'uaant', displayName: 'UAANT', ownerAddress: 'team@uaant.com' }
  ];

  for (const profile of profiles) {
    await db.collection('profiles').doc(profile.id).set(
      {
        enabled: false,
        displayName: profile.displayName,
        ownerAddress: profile.ownerAddress,
        aliases: [profile.ownerAddress],
        safeAutoSendTopics: [],
        fixedDeferReply: null,
        updatedAt: now
      },
      { merge: true }
    );

    const knowledgePath = resolve(process.cwd(), '..', 'knowledge', `${profile.id}.md`);
    let markdown = `# ${profile.displayName}\n\n[operator content required]`;
    try {
      markdown = await readFile(knowledgePath, 'utf8');
    } catch {
      markdown = `# ${profile.displayName}\n\n[operator content required]`;
    }

    const versionId = `seed-${Date.now()}`;
    await db.collection('knowledge').doc(profile.id).collection('versions').doc(versionId).set({
      profileId: profile.id,
      versionId,
      markdown,
      published: true,
      createdAt: now,
      publishedAt: now
    });
  }

  console.log('Seed complete: settings/profiles/knowledge prepared in disabled state');
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
