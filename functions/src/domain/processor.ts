import { LEASE_DURATION_MS, LEASE_KEY } from '../config';
import { geminiDecisionSchema } from '../schemas';
import { evaluateEligibility } from './eligibility';
import { buildRawReplyMime } from './mime';
import { resolveProfile } from './profileResolver';
import { applyDecisionSafety } from './safety';
import { newId } from '../util/hash';
import { redactMessageId } from '../util/redaction';
import type { Clock } from '../util/clock';
import type { GeminiGateway } from '../ports/geminiGateway';
import type { GmailGateway } from '../ports/gmailGateway';
import type { StateRepository } from '../ports/stateRepository';
import type { GlobalSettings, GmailMessageLite, ProcessorStatus, RunSummary } from '../types';

interface ProcessorDeps {
  state: StateRepository;
  gmail: GmailGateway;
  gemini: GeminiGateway;
  clock: Clock;
}

const terminalStatusToLabel: Record<Extract<ProcessorStatus, 'ANSWERED' | 'DEFERRED' | 'REVIEW' | 'DRAFTED' | 'IGNORE' | 'FAILED'>, string> = {
  ANSWERED: 'AI/Answered',
  DEFERRED: 'AI/Deferred',
  REVIEW: 'AI/Review',
  DRAFTED: 'AI/Drafted',
  IGNORE: 'AI/Ignore',
  FAILED: 'AI/Error'
};

const pickLatestInbound = (messages: GmailMessageLite[]): GmailMessageLite | null => {
  const inbound = messages
    .filter((msg) => !(msg.labelIds.includes('SENT')))
    .sort((a, b) => b.internalDateMs - a.internalDateMs);
  return inbound[0] ?? null;
};

const latestOwnerActivityMs = (messages: GmailMessageLite[], ownerAddresses: string[]): number => {
  const owners = new Set(ownerAddresses.map((x) => x.toLowerCase()));
  const ownerMessages = messages.filter((msg) => {
    const from = (msg.headers.from ?? '').toLowerCase();
    return msg.labelIds.includes('SENT') && ownerAddresses.some((owner) => from.includes(owner.toLowerCase()));
  });
  return ownerMessages.reduce((acc, msg) => Math.max(acc, msg.internalDateMs), 0);
};

const dailyKey = (date: Date): string => date.toISOString().slice(0, 10);

export class EmailProcessor {
  constructor(private readonly deps: ProcessorDeps) {}

  async run(owner: string): Promise<RunSummary> {
    const now = this.deps.clock.now();
    const nowIso = now.toISOString();
    const runId = newId();
    const summary: RunSummary = {
      runId,
      processed: 0,
      drafted: 0,
      answered: 0,
      deferred: 0,
      skipped: 0,
      review: 0,
      ignored: 0,
      failed: 0
    };

    await this.deps.state.startSchedulerRun(runId, nowIso);

    const settings = await this.deps.state.getSettings();
    if (!settings.enabled || !settings.activationAt) {
      await this.deps.state.finishSchedulerRun(runId, { ...summary, reason: 'settings-inactive' }, nowIso);
      return summary;
    }

    const lease = await this.deps.state.acquireLease(`${owner}:${runId}`, LEASE_DURATION_MS, now);
    if (!lease) {
      await this.deps.state.finishSchedulerRun(runId, { ...summary, reason: 'lease-not-acquired' }, nowIso);
      return summary;
    }

    try {
      const cursor = await this.deps.state.getScanCursor();
      const discovered = await this.deps.gmail.discoverInboxCandidates(cursor, settings.maxEmailsPerRun * 4, settings.activationAt);
      await this.deps.state.saveScanCursor(discovered.nextCursor);
      const labels = await this.deps.gmail.ensureLabels(Object.values(terminalStatusToLabel));

      for (const candidate of discovered.candidates.slice(0, settings.maxEmailsPerRun)) {
        summary.processed += 1;
        const okLease = await this.deps.state.checkLease(lease, this.deps.clock.now());
        if (!okLease) {
          break;
        }

        const thread = await this.deps.gmail.getThread(candidate.threadId);
        if (!thread || thread.messages.length === 0 || thread.messages.length > settings.maxThreadMessages) {
          summary.skipped += 1;
          continue;
        }

        const latestInbound = pickLatestInbound(thread.messages);
        if (!latestInbound) {
          summary.skipped += 1;
          continue;
        }

        const profiles = await this.deps.state.listProfiles();
        const resolved = resolveProfile(latestInbound, profiles);
        if (!resolved.ok) {
          summary.review += 1;
          await this.deps.state.createFollowup({
            messageId: latestInbound.id,
            threadId: latestInbound.threadId,
            profileId: 'unknown',
            reason: resolved.reason,
            status: 'open',
            createdAt: nowIso
          });
          continue;
        }

        const profile = resolved.value.profile;
        const claim = await this.deps.state.claimMessage(latestInbound.id, latestInbound.threadId, profile.id, now);
        if (!claim) {
          summary.skipped += 1;
          continue;
        }

        const ownerAddresses = [...profile.aliases, profile.ownerAddress];
        const latestOwnerMs = latestOwnerActivityMs(thread.messages, ownerAddresses);
        if (latestOwnerMs > latestInbound.internalDateMs) {
          claim.status = 'SKIPPED';
          claim.reason = 'owner-already-replied';
          claim.updatedAt = nowIso;
          await this.deps.state.saveClaim(claim);
          summary.skipped += 1;
          continue;
        }

        const threadAutoReplies = await this.deps.state.countAutoRepliesForThread(latestInbound.threadId);
        const eligibility = evaluateEligibility({
          settings,
          profile,
          ownerAddresses,
          latestInbound,
          latestInboundAtMs: latestInbound.internalDateMs,
          nowMs: now.getTime(),
          threadAutoReplies
        });

        if (!eligibility.eligible) {
          claim.status = 'SKIPPED';
          claim.reason = eligibility.reason;
          claim.updatedAt = nowIso;
          await this.deps.state.saveClaim(claim);
          summary.skipped += 1;
          continue;
        }

        const knowledge = await this.deps.state.getPublishedKnowledge(profile.id);
        if (!knowledge) {
          claim.status = 'REVIEW';
          claim.reason = 'knowledge-missing';
          claim.updatedAt = nowIso;
          await this.deps.state.saveClaim(claim);
          await this.deps.state.createFollowup({
            messageId: claim.id,
            threadId: claim.threadId,
            profileId: claim.profileId,
            reason: claim.reason,
            status: 'open',
            createdAt: nowIso
          });
          summary.review += 1;
          continue;
        }

        const budgetOk = await this.deps.state.reserveDailyBudget(dailyKey(now), settings.maxDailyModelCalls);
        if (!budgetOk) {
          claim.status = 'REVIEW';
          claim.reason = 'daily-budget-exceeded';
          claim.updatedAt = nowIso;
          await this.deps.state.saveClaim(claim);
          await this.deps.state.createFollowup({
            messageId: claim.id,
            threadId: claim.threadId,
            profileId: claim.profileId,
            reason: claim.reason,
            status: 'open',
            createdAt: nowIso
          });
          summary.review += 1;
          continue;
        }

        const composedInput = `${latestInbound.headers.subject ?? ''}\n\n${latestInbound.snippet}\n\n${latestInbound.bodyText}`.slice(
          0,
          settings.maxInputCharacters
        );
        const generated = await this.deps.gemini.generateDecision({
          messageText: composedInput,
          profileName: profile.displayName,
          knowledgeMarkdown: knowledge.markdown,
          availabilityMessage: settings.availabilityMessage,
          maxOutputTokens: settings.maxOutputTokens
        });

        const decision = geminiDecisionSchema.parse(generated.decision);
        const safe = applyDecisionSafety(decision, profile, settings.minConfidence);
        claim.model = 'gemini';
        claim.knowledgeVersionId = knowledge.versionId;
        claim.inputTokens = generated.usage.inputTokens;
        claim.outputTokens = generated.usage.outputTokens;

        if (!safe.accepted) {
          claim.status = 'REVIEW';
          claim.reason = safe.reason;
          claim.updatedAt = nowIso;
          await this.deps.state.saveClaim(claim);
          await this.deps.state.createFollowup({
            messageId: claim.id,
            threadId: claim.threadId,
            profileId: claim.profileId,
            reason: claim.reason,
            status: 'open',
            createdAt: nowIso
          });
          await this.deps.state.appendActivity({
            createdAt: nowIso,
            runId,
            messageId: redactMessageId(claim.id),
            threadId: claim.threadId,
            profileId: claim.profileId,
            status: claim.status,
            reason: claim.reason,
            metadata: { confidence: decision.confidence }
          });
          summary.review += 1;
          continue;
        }

        if (decision.action === 'IGNORE') {
          claim.status = 'IGNORE';
          claim.reason = decision.reason;
          claim.updatedAt = nowIso;
          await this.deps.state.saveClaim(claim);
          await this.deps.gmail.applyLabel(claim.threadId, labels['AI/Ignore']);
          await this.deps.state.appendActivity({
            createdAt: nowIso,
            runId,
            messageId: redactMessageId(claim.id),
            threadId: claim.threadId,
            profileId: claim.profileId,
            status: claim.status,
            reason: claim.reason,
            metadata: { action: decision.action }
          });
          summary.ignored += 1;
          continue;
        }

        const latestThread = await this.deps.gmail.getThread(candidate.threadId);
        if (!latestThread) {
          claim.status = 'FAILED';
          claim.reason = 'thread-refetch-failed';
          claim.updatedAt = nowIso;
          await this.deps.state.saveClaim(claim);
          summary.failed += 1;
          continue;
        }

        const references = latestThread.messages.map((msg) => msg.headers['message-id']).filter((x): x is string => Boolean(x));
        const inReplyTo = latestInbound.headers['message-id'] ?? latestInbound.id;
        const correlationId = `corr_${newId()}`;
        claim.correlationId = correlationId;

        const body = decision.reply ?? profile.fixedDeferReply ?? settings.availabilityMessage;
        if (!body) {
          claim.status = 'REVIEW';
          claim.reason = 'empty-reply-after-policy';
          claim.updatedAt = nowIso;
          await this.deps.state.saveClaim(claim);
          summary.review += 1;
          continue;
        }

        const io = {
          threadId: latestInbound.threadId,
          to: (latestInbound.headers.replyto ?? latestInbound.headers.from ?? '').replace(/.*<([^>]+)>.*/, '$1').trim(),
          from: resolved.value.matchedAlias,
          subject: latestInbound.headers.subject ?? '',
          inReplyTo,
          references,
          bodyText: body,
          correlationId
        };

        buildRawReplyMime(io);

        if (!settings.autoSend || decision.action === 'DRAFT' || decision.action === 'DEFER') {
          claim.status = 'DRAFT_INTENT';
          claim.intentId = `intent_${newId()}`;
          claim.reason = decision.reason;
          claim.updatedAt = nowIso;
          await this.deps.state.saveClaim(claim);
          const draft = await this.deps.gmail.createDraft(io);
          claim.status = decision.action === 'DEFER' ? 'DEFERRED' : 'DRAFTED';
          claim.gmailResultId = draft.draftId;
          claim.updatedAt = nowIso;
          await this.deps.state.saveClaim(claim);
          await this.deps.state.incrementThreadAutoReplies(claim.threadId, now);
          await this.deps.gmail.applyLabel(claim.threadId, labels[decision.action === 'DEFER' ? 'AI/Deferred' : 'AI/Drafted']);
          if (decision.requiresFollowup || decision.action === 'DEFER') {
            await this.deps.state.createFollowup({
              messageId: claim.id,
              threadId: claim.threadId,
              profileId: claim.profileId,
              reason: decision.reason,
              status: 'open',
              createdAt: nowIso
            });
          }
          summary[decision.action === 'DEFER' ? 'deferred' : 'drafted'] += 1;
        } else {
          claim.status = 'SEND_INTENT';
          claim.intentId = `intent_${newId()}`;
          claim.reason = decision.reason;
          claim.updatedAt = nowIso;
          await this.deps.state.saveClaim(claim);
          const sent = await this.deps.gmail.sendMessage(io);
          claim.status = 'ANSWERED';
          claim.gmailResultId = sent.messageId;
          claim.updatedAt = nowIso;
          await this.deps.state.saveClaim(claim);
          await this.deps.state.incrementThreadAutoReplies(claim.threadId, now);
          await this.deps.gmail.applyLabel(claim.threadId, labels['AI/Answered']);
          summary.answered += 1;
        }

        await this.deps.state.appendActivity({
          createdAt: nowIso,
          runId,
          messageId: redactMessageId(claim.id),
          threadId: claim.threadId,
          profileId: claim.profileId,
          status: claim.status,
          reason: claim.reason,
          metadata: {
            action: decision.action,
            confidence: decision.confidence,
            requiresFollowup: decision.requiresFollowup
          }
        });
      }

      await this.deps.state.finishSchedulerRun(runId, { ...summary }, this.deps.clock.now().toISOString());
      return summary;
    } catch (error) {
      await this.deps.state.finishSchedulerRun(runId, { ...summary, error: error instanceof Error ? error.message : 'unknown-error' }, this.deps.clock.now().toISOString());
      throw error;
    } finally {
      await this.deps.state.releaseLease(lease);
    }
  }
}
