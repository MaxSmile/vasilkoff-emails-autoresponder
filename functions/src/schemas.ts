import { z } from 'zod';

export const globalSettingsSchema = z.object({
  enabled: z.boolean().default(false),
  autoSend: z.boolean().default(false),
  replyDelayHours: z.number().int().min(0).max(168).default(24),
  maxEmailsPerRun: z.number().int().min(1).max(25).default(1),
  maxExecutionSeconds: z.number().int().min(30).max(480).default(90),
  maxRetries: z.number().int().min(0).max(10).default(3),
  maxAutoRepliesPerUnresolvedThread: z.number().int().min(0).max(3).default(1),
  minConfidence: z.number().min(0).max(1).default(0.95),
  maxThreadMessages: z.number().int().min(1).max(100).default(20),
  maxInputCharacters: z.number().int().min(2000).max(100000).default(40000),
  maxOutputTokens: z.number().int().min(64).max(4096).default(1200),
  maxDailyModelCalls: z.number().int().min(1).max(10000).default(96),
  dailySummary: z.boolean().default(false),
  availabilityMessage: z.string().max(800).default(''),
  activationAt: z.string().datetime().nullable().default(null)
});

export const profileSchema = z.object({
  id: z.string().trim().min(1).max(80),
  enabled: z.boolean().default(false),
  displayName: z.string().trim().min(1).max(120),
  ownerAddress: z.string().trim().email(),
  aliases: z.array(z.string().trim().email()).min(1),
  safeAutoSendTopics: z.array(z.string().trim().min(1).max(80)).default([]),
  fixedDeferReply: z.string().trim().min(1).max(3000).nullable().default(null),
  updatedAt: z.string().datetime()
});

export const knowledgeVersionSchema = z.object({
  profileId: z.string().trim().min(1).max(80),
  versionId: z.string().trim().min(1).max(120),
  markdown: z.string().min(1).max(120000),
  published: z.boolean(),
  createdAt: z.string().datetime(),
  publishedAt: z.string().datetime().nullable()
});

export const geminiDecisionSchema = z.object({
  action: z.enum(['ANSWER', 'DEFER', 'DRAFT', 'IGNORE']),
  confidence: z.number().min(0).max(1),
  reason: z.string().trim().min(1).max(240),
  reply: z.string().trim().min(1).max(5000).nullable(),
  requiresFollowup: z.boolean()
});

export const eventQuerySchema = z.object({
  limit: z.number().int().min(1).max(200).default(50),
  cursor: z.string().trim().min(1).nullable().default(null),
  status: z.string().trim().min(1).max(32).nullable().default(null),
  profileId: z.string().trim().min(1).max(80).nullable().default(null),
  fromIso: z.string().datetime().nullable().default(null),
  toIso: z.string().datetime().nullable().default(null)
});

export const followupResolveSchema = z.object({
  followupId: z.string().trim().min(1),
  resolution: z.enum(['resolved', 'dismissed']),
  note: z.string().trim().min(1).max(1000)
});

export const updateSettingsSchema = globalSettingsSchema.partial().refine((value) => Object.keys(value).length > 0, {
  message: 'at-least-one-field-required'
});
