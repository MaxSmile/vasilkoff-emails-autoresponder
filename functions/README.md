# Functions workspace

Firebase Functions v2 Node 22 + strict TypeScript implementation for the delayed Gmail AI assistant MVP.

## Implemented
- Scheduled `processEmails` (`*/15 * * * *`, UTC, `australia-southeast1`, timeout 120s, 256MiB, maxInstances 1, concurrency 1, retry 0)
- Strict global settings schema with specification defaults
- Gmail discovery/thread inspection + reply draft/send MIME contract
- Firestore lease, per-message dedup claim, thread budget, daily model budget, scheduler runs, activity, followups, audit
- Gemini structured actions (`ANSWER`, `DEFER`, `DRAFT`, `IGNORE`) with fail-closed safety
- Admin callable groups: dashboard, events, settings, profiles, knowledge, key, followups
- Operator scripts: `authorize:gmail`, `seed`, `inspect`, `bootstrap:admin`

## Safety
- Defaults are disabled (`enabled:false`, `autoSend:false`)
- Processor Gmail credentials are bound only to the scheduled function; the Gemini key is accessed dynamically from Secret Manager and is never deployment-bound
- Tests use injected adapters and never call Gmail, Gemini, or Secret Manager
- No raw key bytes returned from key admin operations

## Commands
```bash
npm run ci
npm run authorize:gmail
npm run seed
npm run inspect -- --limit=5
npm run bootstrap:admin -- --uid=<firebase-uid>
```
