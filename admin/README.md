# Email autoresponder admin

React/Vite/TypeScript/Tailwind SPA for operating the email autoresponder. It uses Firebase Google sign-in and Firebase callable functions.

## Setup

```sh
npm install
cp .env.example .env
npm run dev
```

Set every Firebase value in `.env`. For a deployed build, configure the same `VITE_*` values in CI.

## Backend contract

The UI is deliberately a thin, typed client. All callable functions must independently authenticate the Firebase ID token **and** authorize the caller with a server-side administrator allowlist or custom claim. A valid Google login by itself is not admin access. API keys, Gmail refresh tokens, and OAuth client secrets must remain server-only; secret fields are write-only and are never returned by DTOs.

Functions are named in `src/lib/api.ts` and use its DTOs in `src/lib/types.ts`. Mutating operations should be idempotent where practical. `adminPublishKnowledge` creates immutable versions. `adminResolveFollowUp` is the only resolution endpoint exposed for queue actions. `adminGetGmailAuthUrl` must produce a cryptographically random state bound to the user; `adminConnectGmail` must validate it as part of the OAuth exchange rather than trusting a client-provided redirect.

The `VITE_FIREBASE_USE_EMULATORS=true` development setting connects Auth and Functions to their standard local emulators.

Callable names and request/response shapes may be mapped to an existing backend in `src/lib/api.ts` without coupling UI code to transport details.

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run build
```
