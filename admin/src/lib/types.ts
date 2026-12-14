export type ID = string;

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

export interface DashboardData {
  emailsProcessed: number;
  repliesSent: number;
  pendingFollowUps: number;
  activeProfiles: number;
  recentActivity?: ActivityEvent[];
  period?: string;
  settings?: Record<string, unknown>;
  scheduler?: {
    lastStartedAt: string | null;
    lastCompletedAt: string | null;
  };
  counts?: Record<string, number>;
  tokenUsage?: Array<{
    day: string;
    modelCalls: number;
    inputTokens: number;
    outputTokens: number;
  }>;
}

export interface ActivityEvent {
  id: ID;
  type: 'processed' | 'replied' | 'follow_up' | 'error' | 'ignored';
  message: string;
  email?: string;
  profileId?: string;
  createdAt: string;
  status?: 'success' | 'pending' | 'failed';
  threadId?: string;
  processorStatus?: string;
}

export interface Profile {
  id: ID;
  name: string;
  emailAddress: string;
  description?: string;
  enabled: boolean;
  signature?: string;
  language?: string;
  knowledgeIds?: ID[];
  aliases?: string[];
  recipientAliases?: string[];
  approvedSenderAlias?: string | null;
  knowledgeVersion?: string | null;
  allowedTopics?: string[];
  restrictedTopics?: string[];
  availabilityOverride?: string | null;
  safeAutoSendTopics?: string[];
  fixedDeferReply?: string | null;
  updatedAt?: string;
}

export interface KnowledgeItem {
  id: ID;
  title: string;
  content: string;
  tags?: string[];
  enabled?: boolean;
  updatedAt?: string;
  version?: number;
  publishedAt?: string;
  slug?: string;
  profileId?: string;
}

export interface AiSettings {
  provider: 'gemini';
  model: string;
  maxTokens: number;
  systemPrompt: string;
  hasApiKey: boolean;
  apiKey?: string;
  dailyBudget: number;
}

export interface EmailAccount {
  id: ID;
  name: string;
  email: string;
  provider: 'gmail' | 'imap' | 'microsoft';
  enabled: boolean;
  hasCredentials: boolean;
  imapHost?: string;
  imapPort?: number;
  username?: string;
  password?: string;
  lastSyncAt?: string;
}

export interface FollowUpSettings {
  enabled: boolean;
  delayHours: number;
  maxAttempts: number;
  onlyBusinessHours: boolean;
  timezone: string;
  template: string;
  weekdays: number[];
}

export interface FollowUpTask {
  id: ID;
  recipient: string;
  subject?: string;
  attempt: number;
  maxAttempts: number;
  scheduledAt: string;
  status: 'pending' | 'sent' | 'cancelled' | 'failed';
  lastError?: string;
}

export interface AiTestResult {
  content: string;
  model: string;
  durationMs: number;
}

export interface ListResult<T> {
  items: T[];
  nextCursor?: string;
}
