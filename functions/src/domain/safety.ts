import type { GeminiDecision, Profile } from '../types';

const RESTRICTED_PATTERNS = [
  /password/i,
  /bank account/i,
  /wire transfer/i,
  /credit card/i,
  /refund/i,
  /medical/i,
  /immigration/i,
  /security code/i,
];

const URL_PATTERN = /https?:\/\//i;

export const applyDecisionSafety = (
  decision: GeminiDecision,
  profile: Profile,
  minConfidence: number,
  incomingText = '',
): { accepted: boolean; reason: string } => {
  if (decision.confidence < minConfidence) {
    return { accepted: false, reason: 'low-confidence' };
  }

  if (decision.action !== 'IGNORE' && (!decision.reply || decision.reply.length < 20)) {
    return { accepted: false, reason: 'reply-missing-or-short' };
  }

  const reply = decision.reply ?? '';
  const normalizedIncoming = incomingText.toLowerCase();

  if (
    [reply, incomingText].some((text) => RESTRICTED_PATTERNS.some((pattern) => pattern.test(text)))
  ) {
    return { accepted: false, reason: 'restricted-topic' };
  }

  if (decision.reply && URL_PATTERN.test(reply)) {
    return { accepted: false, reason: 'url-not-allowed' };
  }

  if (decision.action === 'ANSWER') {
    if (
      profile.restrictedTopics.some((topic) => normalizedIncoming.includes(topic.toLowerCase()))
    ) {
      return { accepted: false, reason: 'restricted-topic' };
    }
    const normalizedTopics = [...profile.allowedTopics, ...profile.safeAutoSendTopics]
      .map((topic) => topic.trim().toLowerCase())
      .filter(Boolean);
    if (normalizedTopics.length === 0) {
      return { accepted: false, reason: 'no-safe-topics-configured' };
    }
    if (!normalizedTopics.some((topic) => incomingText.toLowerCase().includes(topic))) {
      return { accepted: false, reason: 'topic-not-approved' };
    }
  }

  return { accepted: true, reason: 'safe' };
};
