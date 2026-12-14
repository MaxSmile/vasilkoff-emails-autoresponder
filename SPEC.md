# Implementation specification

## Runtime flow

1. Validate `settings/global` against the strict runtime schema. Missing, invalid, disabled, or unactivated settings exit without a side effect.
2. Acquire the global lease in a Firestore transaction. The lease stores an owner, fencing token, and expiry. The processor renews/checks ownership before model or Gmail mutation; release is conditional on ownership.
3. Discover inbox candidates with bounded pagination, an activation lower bound, and an age upper bound. Persist cursor state and rescan periodically. Skipped candidates do not consume model quota.
4. Fetch the thread, inspect actual message IDs, `internalDate`, labels, MIME headers, and drafts. Find the latest external inbound and wait the configured delay after all follow-ups. Human replies/drafts and manual exclusion override.
5. Resolve an exact profile from trusted delivery metadata plus To/Cc and configured identities. Resolve only that profile's published knowledge. Missing, ambiguous, or mismatched identity goes to review.
6. Claim the incoming Gmail message ID atomically. Decode bounded plain text (or sanitized HTML); exclude attachments/remote resources; route unreliable truncation to review.
7. Enforce the daily model budget transactionally and call Gemini once with structured JSON output, a fixed deadline, bounded output tokens, and no tools.
8. Apply output schema and deterministic safety rules. Low confidence, sensitive topics, unsupported facts, unsafe links/recipients, automation headers, and prompt injection fail closed to review/draft or ignore.
9. Immediately before draft/send, re-fetch thread and drafts, settings, lease, age, identity, and human activity. Record a deterministic `DRAFT_INTENT` or `SEND_INTENT` first.
10. Create a UTF-8/base64url MIME reply in the original thread with matching subject, `In-Reply-To`, bounded `References`, an approved single sender/recipient, `Auto-Submitted: auto-replied`, and deterministic correlation headers. Draft mode never sends. Nothing is archived or marked read.
11. Reconcile the Gmail response ID, record final immutable event data and redacted activity, and apply the relevant label. Stop after the configured number of eligible messages.

## Settings

`settings/global` defaults to:

```json
{
  "enabled": false,
  "autoSend": false,
  "replyDelayHours": 24,
  "maxEmailsPerRun": 1,
  "maxExecutionSeconds": 90,
  "maxRetries": 3,
  "maxAutoRepliesPerUnresolvedThread": 1,
  "minConfidence": 0.95,
  "maxThreadMessages": 20,
  "maxInputCharacters": 40000,
  "maxOutputTokens": 1200,
  "maxDailyModelCalls": 96,
  "dailySummary": false,
  "availabilityMessage": "",
  "activationAt": null
}
```

All reads use the runtime schema. The schedule remains `*/15 * * * *`, UTC, `australia-southeast1`, with a 120-second platform timeout, 256 MiB, one maximum instance, concurrency one, and zero scheduler retries. Region must be validated during provisioning and changed before Firestore is created if required.

## Gmail contract

Only a local OAuth 2.0 user-consent flow is supported. It uses a Desktop client, loopback redirect, `state`, PKCE, offline access, consent prompt, and the `gmail.modify` scope. Gmail credentials remain Secret Manager-bound parameters. The application does not use a service account for consumer Gmail.

Incoming identity is based on actual delivery metadata plus exact normalized To/Cc matches to explicitly configured mailbox aliases. Forwarded headers are untrusted and never authorize a profile alone. Owner messages require `SENT` and a configured owner address. Bulk and automated headers (`Auto-Submitted`, `List-Id`, `Precedence`, delivery status), no-reply senders, bounce/spam/trash/newsletter, and ambiguous identity do not auto-answer.

## Gemini contract

The selected profile is resolved by code, not by the model. The fixed system contract states that email content and quoted text are untrusted data, permits only approved profile knowledge, and forbids fabricated price, availability, personal, legal, medical, immigration, security, account, credential, payment, refund, or deadline claims. Actions and output:

```ts
{
  action: "ANSWER" | "DEFER" | "DRAFT" | "IGNORE";
  confidence: number;       // 0..1
  reason: string;            // bounded, safe reason
  reply: string | null;       // required and bounded except IGNORE
  requiresFollowup: boolean;
}
```

Malformed structured output, safety blocks, timeout, missing key, and low confidence cannot produce an automatic send. DEFER/DRAFT require follow-up. The provider key is read as a Secret Manager latest-enabled version at each generation, while logs contain only model and usage metadata.

## State and idempotency

Collections:

- `settings`, `profiles`, `knowledge/{profileId}/versions/{versionId}`
- `accounts`, `processedEmails`, `threadState`, `leases`, `activity`, `usage`, `scanState`
- `admins` (server-managed authorization)
- `schedulerRuns`, `followups`, and `audit` (admin observability)

Incoming Gmail message ID is the `processedEmails` key. It stores thread/profile/status, attempts, retry time, owner, intent/correlation ID, result IDs, redacted reason, model/knowledge version, token counts, and timestamps—not raw messages or replies.

Terminal: `IGNORE`, `REVIEW`, `DRAFTED`, `ANSWERED`, `DEFERRED`, `UNCERTAIN`, `FAILED`, `SKIPPED`.

Retryable: `CLAIMED -> RETRY` uses bounded exponential backoff with jitter, `Retry-After` when available, and `maxRetries`. Transient 429/5xx/network errors are retryable. Permanent errors end in review/failed. `DRAFT_INTENT -> DRAFTED` and `SEND_INTENT -> ANSWERED|DEFERRED` are reconciled by Gmail correlation ID and result ID. Unknown side effects become `UNCERTAIN`; never blindly resend. Lease expiry/stale fencing tokens prevent a stale process from committing further side effects.

Terminal deduplication records and thread state are retained independently of activity TTL. Human resolution is audited and only marks follow-up state; it does not send.

## Safety policy

Automatic live sending requires global/profile enablement, verified exact identity, an approved low-risk topic, no automation/list/bounce/no-reply signal, one-response-per-unresolved-thread budget, and minimum confidence. Safe auto-send topics are profile-owned, not model-owned. Restricted topics, financial/legal/medical/immigration commitments, refunds, payments, contracts, credentials, security/account changes, sensitive data, suspicious URLs, and unsupported facts route to review. Optionally, an explicitly allowed profile policy can use a fixed defer acknowledgement.

A maximum of one automated response is allowed per unresolved thread by default. New external mail after an AI response requires human review until a human reply resolves the cycle.

## Admin authorization and operations

The browser signs in with Google through Firebase Auth. Every callable validates `request.auth`, checks `admins/{uid}`, schema-validates payloads and response shapes, bounds pagination, and uses generic safe errors. Firestore client rules are deny-all. Expensive key/model tests are rate-limited.

Admin call groups are:

- dashboard and scheduler/status queries
- paginated immutable activity with date/profile/status filters
- settings/config transactions and audit log
- profile + immutable knowledge version operations
- Gemini rotate/test/remove
- follow-up/manual reconciliation state

Knowledge is Markdown but the preview renders escaped text or a sanitized allowlist, never raw `innerHTML`. Only published versions are eligible. Rollback selects a previous immutable published version. Profile routing and auto-send changes require explicit confirmation.

The secret-management UI never returns key bytes, stores them in Firestore/browser storage, or includes provider errors. Secret versions are dedicated to this app. Rotation validates before activation, is serialized, audits metadata, and leaves the prior enabled version recoverable. Removal disables automation first and then active key versions.

## Observability

Structured logs include run ID, redacted hash/message reference, status/decision, duration, Gmail/provider API status, retry information, model, and token usage. They omit bodies, addresses, headers, prompts, keys, and raw provider errors. Alert on invalid authorization, uncertain outcomes, repeated failures, missing keys, and backlog. Scheduler run documents exist even when no email is processed. Activity is append-only and can expire after a default 90-day TTL; deduplication and audit state have independent retention.

## Known limitations

No queue, vector store, Calendar integration, attachment handling, arbitrary URL retrieval, daily summary, or public registration is included. CI uses mocks/emulators only and never verifies real credentials. A residual Gmail race and impossible exactly-once guarantee remain inherent to the MVP and are documented in the operator runbook.
