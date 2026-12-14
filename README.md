# Vasilkoff Emails Autoresponder

A fail-closed, draft-first Firebase application that inspects one eligible Gmail conversation on a 15-minute schedule and lets an approved Gemini Flash model draft, defer, or ignore a reply. Gmail remains the source of truth. The repository contains Firebase Functions, a Firebase Authentication/Hosting admin panel, Firestore rules, templates, tests, and operator tooling.

> Nothing in this repository deploys itself or enables sending. The global defaults are `enabled: false` and `autoSend: false`. Never deploy, provision billable services, or send email without explicit operator approval.

## Safety model

- The scheduler processes at most one eligible incoming message by default and never consumes a model call for an ineligible message.
- Human outgoing messages and human drafts, manual exclusion, a kill switch, malformed model output, missing knowledge, uncertain identity, low confidence, and sensitive topics fail closed.
- `autoSend: false` creates a tracked Gmail draft. Switching to live mode never sends pre-existing drafts.
- The processor never replies all, fetches URLs or attachments, reads arbitrary external tools, archives mail, or marks mail read.
- Gmail and Firestore are not an atomic transaction. The code records intents and reconciles Gmail correlation IDs after uncertain failures; duplicate prevention is best effort rather than exactly-once delivery.
- Confidence is only a heuristic. Deterministic topic, identity, recipient, retry, and automation limits are separate controls.
- Client Firestore access is denied. Every admin callable endpoint requires a Firebase ID token and a UID in server-managed `admins/{uid}`.

## Prerequisites

1. Use Node.js 22 and Firebase CLI 13 or newer.
2. Confirm that the Firebase/GCP project `vasilkoff-emails-autoresponder` exists and that you control it. Do not assume the project ID is available.
3. Enable Blaze billing, but set Google Cloud billing budgets and Gemini quota/cost controls. Budgets are alerts, not hard spending limits. Antigravity credits do not imply Gemini Developer API coverage.
4. Before creating Firestore, select its location deliberately; changing it is difficult. Confirm `australia-southeast1` is available for every selected service. If not, choose one region and change the region constant in `functions/src/config.ts` consistently before first provisioning.
5. Enable Firestore, Firebase Authentication (Google provider), Hosting, Functions, Cloud Scheduler, Secret Manager, Gmail API, and Gemini Developer API. Restrict Scheduler invoker IAM as documented by Firebase deployment.
6. Configure a Google OAuth consent screen and Desktop OAuth client. For development/external testing, refresh tokens that use Gmail restricted scopes commonly expire after seven days. Production/public use can require Google verification.
7. Configure the desired Gmail mailbox and verified send-as aliases. The MVP uses `gmail.modify`; identity discovery from `gmail.settings.basic` is intentionally not required.
8. Review Gemini API data terms and obtain operator consent before sending email content to the provider. Use an available, paid Flash model selected in settings; the application deliberately has no silent expensive fallback.

## Local setup and validation

```bash
npm --prefix functions ci
npm --prefix functions run lint
npm --prefix functions run format:check
npm --prefix functions run typecheck
npm --prefix functions test
npm --prefix functions run build
npm --prefix admin ci
npm --prefix admin run lint
npm --prefix admin run format:check
npm --prefix admin run typecheck
npm --prefix admin test
npm --prefix admin run build
```

Firebase emulators:

```bash
firebase emulators:start --project vasilkoff-emails-autoresponder
```

Tests use injected Gmail/Gemini/state adapters and do not send mail or call external APIs.

## Gmail authorization

Set Desktop OAuth client values locally without committing them, then run:

```bash
export GMAIL_CLIENT_ID='...'
export GMAIL_CLIENT_SECRET='...'
npm --prefix functions run authorize:gmail
```

The loopback authorization flow validates `state`, uses PKCE, requests offline access and consent, and pipes the refresh token directly to `gcloud secrets versions add`. It never prints the token or writes it to a tracked file. Set `GCP_PROJECT_ID` if not using the repository default. Create the Gmail secret before running the script, and ensure the local `gcloud` identity may add a version to that one secret.

Store Gmail credentials for deployed functions:

```bash
firebase login
firebase use vasilkoff-emails-autoresponder
firebase functions:secrets:set GMAIL_CLIENT_ID
firebase functions:secrets:set GMAIL_CLIENT_SECRET
firebase functions:secrets:set GMAIL_REFRESH_TOKEN
```

`gmail.modify` is bound only to processor functions. An `invalid_grant` is a terminal authorization condition that requires operator intervention, not endless retries. Revoke the app in the Google account, repeat consent, and overwrite the refresh token to rotate credentials.

## Gemini key rotation

The Gemini key is **not** a deployment-bound Functions secret and is never stored in Firestore or the browser. Create a dedicated secret, grant the processor runtime service account only Secret Accessor, and grant the key-management/admin runtime identity only the narrow version-management and access permissions needed by the implementation:

```bash
printf '%s' 'OPERATOR-SUPPLIED-KEY' | gcloud secrets create GEMINI_API_KEY \
  --project=vasilkoff-emails-autoresponder --data-file=-  # choose a name once and document it
```

Prefer `gcloud iam service-accounts ...` scoped to this one secret rather than project-wide Secret Admin. The processor resolves the latest enabled version at call time with `SecretManagerServiceClient`, so a replacement can take effect without redeploying. The admin panel accepts a proposed key only if a bounded fixed-prompt connection test succeeds; writes are serialized, metadata is audited, and raw keys/provider errors are never returned. If a rotation fails, the previous version remains active. To remove a key, first disable automation, then disable versions and confirm deletion intent in the panel. Use Secret Manager version rollback/disable controls to recover an earlier key; never recreate credentials in source control.

Confirm quotas, current model availability, and billing in the Google AI/Cloud console before selecting a model in the panel. The default model identifier is intentionally displayed as configuration, not as a guarantee that a model is available in every project.

## Seed and inspect

Seed disabled templates without overwriting existing knowledge:

```bash
npm --prefix functions run seed
```

Run a read-only dry-run inspection (requires credentials, performs no send/draft/model call):

```bash
npm --prefix functions run inspect -- --limit 5
```

Local knowledge under `knowledge/*.md` contains placeholders only. Review it, explicitly replace placeholders, and publish immutable versions through the operator CLI/admin flow. Seeding never overwrites an existing version unless `--force` is supplied. Profiles and configured mailbox addresses are exact values; aliases are never inferred from domain names.

## Admin authentication

Enable Google sign-in in Firebase Authentication and add the Hosting and emulator domains to authorized domains. Authentication is not authorization. The bootstrap script is operator-only and uses Application Default Credentials:

```bash
gcloud auth application-default login
npm --prefix functions run bootstrap:admin -- --uid OPERATOR_FIREBASE_UID
```

The script only creates a server-managed `admins/{uid}` allowlist document. There is no public registration or self-grant endpoint. Do not import Admin SDK credentials into the browser.

## First deployment

```bash
firebase login
firebase use vasilkoff-emails-autoresponder
firebase functions:secrets:set GMAIL_CLIENT_ID
firebase functions:secrets:set GMAIL_CLIENT_SECRET
firebase functions:secrets:set GMAIL_REFRESH_TOKEN
# Provision and scope the dedicated Gemini secret as described above.
npm --prefix functions ci
npm --prefix functions run lint
npm --prefix functions test
npm --prefix functions run build
npm --prefix admin ci
npm --prefix admin run build
firebase deploy --only firestore:rules,firestore:indexes,functions,hosting \
  --project vasilkoff-emails-autoresponder
```

Deployment still cannot process mail: settings are disabled and profiles are disabled. After deployment:

1. Confirm the mailbox and verified aliases.
2. Bootstrap an administrator UID.
3. Replace placeholder knowledge and publish a version per profile.
4. Set profiles and recipient aliases explicitly; ensure aliases are unambiguous.
5. Set an activation timestamp. Historical messages earlier than it are never discovered.
6. Keep `autoSend: false`, enable the processor, and review labels/dashboard activity for at least one week.
7. Only then, with explicit profile approval, enable live sending. No automatic mode transition exists.

The default Hosting address is `https://vasilkoff-emails-autoresponder.web.app` if that project and default Hosting site are provisioned.

## Operations

- Disable automation immediately from the admin kill switch. It prevents new side effects but cannot cancel a Gmail request already submitted.
- Inspect function logs with `firebase functions:log` or Cloud Logging, filtering by `runId`. Bodies, prompts, addresses, and tokens are not logged.
- Inspect Cloud Scheduler and its restricted invoker in the Google Cloud console. The normal cadence remains `*/15 * * * *` in UTC; it is deployment configuration, not a setting.
- Monitor `AI/Uncertain`, repeated authorization failures, retry spikes, and backlog. The dashboard reports last/next estimated run, counters, token use, and follow-up items; its timestamps are estimates and are not SLA guarantees.
- At defaults, 96 mailboxes/day is the model ceiling. Increasing `maxEmailsPerRun` can clear a backlog, but a backlog can still push the actual reply later than 24h15m.
- To roll back code, redeploy a previously reviewed revision. To roll back knowledge, select a prior published version. To revoke Gmail access, remove the Google account grant and rotate the secret.

## Gmail behavior

Discovery is inbox-only by default, paginated, activation-bounded, age-filtered, and uses a durable scan cursor to limit starvation. Archived mail is not discovered unless the implementation/configuration is explicitly changed. Processing identifies owner activity by `SENT` plus configured identities, uses actual message IDs and `internalDate`, and waits from the latest substantive inbound. Read mail remains eligible. Bulk, newsletter, bounce, no-reply, autoresponder, spam/trash, manual-exclusion, existing draft, and already-answered cases skip safely.

Labels are created idempotently: `AI/Answered`, `AI/Deferred`, `AI/Review`, `AI/Ignore`, `AI/Disabled`, `AI/Priority`, `AI/Drafted`, and `AI/Error`. Labels may display at thread level even when applied to a message. Inbox state and read state are preserved. `AI/Ignore` and `AI/Disabled` do not replace the per-message decision record; `AI/Disabled` is the only permanent operator exclusion signal.

## Limitations

- No attachments, URL retrieval, Calendar, queues, vector database, external workflow tools, or separate server in the MVP.
- Forwarded headers are not trusted for identity authorization. Ambiguous profiles go to review.
- Gmail has no check-and-send atomic primitive, so a concurrent human send after the final check remains a residual race.
- Exactly-once sending cannot be guaranteed across Gmail and Firestore. Unknown outcomes become `UNCERTAIN` and require read-only reconciliation/manual resolution.
- Daily summaries are intentionally not implemented (disabled future work).
- Current CI verifies builds and mocks only; it neither deploys nor tests real Gmail/Gemini credentials. No deployment or live integration was performed by this repository setup.

See [SPEC.md](SPEC.md) for state transitions, settings, API contracts, security, and extension points.
