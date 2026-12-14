export type ProcessorTerminalStatus =
  | 'IGNORE'
  | 'REVIEW'
  | 'DRAFTED'
  | 'ANSWERED'
  | 'DEFERRED'
  | 'UNCERTAIN'
  | 'FAILED'
  | 'SKIPPED';

export type ProcessorProgressStatus = 'CLAIMED' | 'RETRY' | 'DRAFT_INTENT' | 'SEND_INTENT';

export type ProcessorStatus = ProcessorTerminalStatus | ProcessorProgressStatus;

export type GeminiAction = 'ANSWER' | 'DEFER' | 'DRAFT' | 'IGNORE';

export interface GlobalSettings {
  enabled: boolean;
  autoSend: boolean;
  replyDelayHours: number;
  maxEmailsPerRun: number;
  maxExecutionSeconds: number;
  maxRetries: number;
  maxAutoRepliesPerUnresolvedThread: number;
  minConfidence: number;
  maxThreadMessages: number;
  maxInputCharacters: number;
  maxOutputTokens: number;
  maxDailyModelCalls: number;
  dailySummary: boolean;
  availabilityMessage: string;
  activationAt: string | null;
}

export interface AiConfig {
  provider: 'gemini';
  model: string;
  updatedAt: string;
}

export interface Profile {
  id: string;
  enabled: boolean;
  displayName: string;
  ownerAddress: string;
  aliases: string[];
  recipientAliases?: string[];
  signature: string;
  approvedSenderAlias: string | null;
  knowledgeVersion: string | null;
  allowedTopics: string[];
  restrictedTopics: string[];
  availabilityOverride: string | null;
  safeAutoSendTopics: string[];
  fixedDeferReply: string | null;
  updatedAt: string;
}

export interface KnowledgeVersion {
  profileId: string;
  versionId: string;
  markdown: string;
  published: boolean;
  createdAt: string;
  publishedAt: string | null;
}

export interface GmailMessageLite {
  id: string;
  threadId: string;
  internalDateMs: number;
  labelIds: string[];
  headers: Record<string, string>;
  snippet: string;
  bodyText: string;
}

export interface GmailThread {
  threadId: string;
  messages: GmailMessageLite[];
}

export interface DiscoveryCursor {
  pageToken: string | null;
  lastRescanAt: string | null;
}

export interface DiscoveredCandidate {
  threadId: string;
  messageId: string;
}

export interface GeminiDecision {
  action: GeminiAction;
  confidence: number;
  reason: string;
  reply: string | null;
  requiresFollowup: boolean;
}

export interface ClaimRecord {
  id: string;
  threadId: string;
  profileId: string;
  status: ProcessorStatus;
  attempts: number;
  nextRetryAt: string | null;
  intentId: string | null;
  correlationId: string | null;
  gmailResultId: string | null;
  reason: string;
  model: string | null;
  knowledgeVersionId: string | null;
  inputTokens: number;
  outputTokens: number;
  createdAt: string;
  updatedAt: string;
}

export interface Lease {
  key: string;
  owner: string;
  token: number;
  expiresAt: string;
}

export interface RunSummary {
  runId: string;
  processed: number;
  drafted: number;
  answered: number;
  deferred: number;
  skipped: number;
  review: number;
  ignored: number;
  failed: number;
}

export interface ActivityEvent {
  createdAt: string;
  runId: string;
  messageId: string;
  threadId: string;
  profileId: string;
  status: ProcessorStatus;
  reason: string;
  metadata: Record<string, string | number | boolean | null>;
}
