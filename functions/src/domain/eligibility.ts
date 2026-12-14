import { parseAddressList } from '../util/mail';
import type { GmailMessageLite, GlobalSettings, Profile } from '../types';

const NO_REPLY_PATTERN = /(^|\b)(no-?reply|mailer-daemon)@/i;
const AUTO_HEADER_KEYS = [
  'auto-submitted',
  'list-id',
  'precedence',
  'x-autoreply',
  'x-auto-response-suppress',
];
const BOUNCE_HEADERS = ['return-path', 'content-type'];

export interface EligibilityContext {
  settings: GlobalSettings;
  profile: Profile;
  ownerAddresses: string[];
  latestInbound: GmailMessageLite;
  latestInboundAtMs: number;
  nowMs: number;
  threadAutoReplies: number;
}

export const evaluateEligibility = (
  context: EligibilityContext,
): { eligible: boolean; reason: string } => {
  const message = context.latestInbound;

  if (!context.settings.enabled) {
    return { eligible: false, reason: 'settings-disabled' };
  }

  if (
    message.labelIds.some((label) =>
      ['SPAM', 'TRASH', 'CATEGORY_PROMOTIONS', 'CATEGORY_SOCIAL', 'CATEGORY_UPDATES'].includes(
        label,
      ),
    )
  ) {
    return { eligible: false, reason: 'unsafe-label' };
  }

  if (context.settings.activationAt) {
    const activationMs = Date.parse(context.settings.activationAt);
    if (context.latestInboundAtMs < activationMs) {
      return { eligible: false, reason: 'before-activation' };
    }
  } else {
    return { eligible: false, reason: 'activation-not-set' };
  }

  const from = (message.headers.from ?? '').toLowerCase();
  if (
    context.ownerAddresses.some(
      (address) => from.includes(`<${address.toLowerCase()}>`) || from === address.toLowerCase(),
    )
  ) {
    return { eligible: false, reason: 'own-message' };
  }
  if (NO_REPLY_PATTERN.test(from)) {
    return { eligible: false, reason: 'no-reply-sender' };
  }

  if (AUTO_HEADER_KEYS.some((key) => message.headers[key])) {
    return { eligible: false, reason: 'automated-message' };
  }

  const returnPath = (message.headers[BOUNCE_HEADERS[0]] ?? '').toLowerCase();
  const contentType = (message.headers[BOUNCE_HEADERS[1]] ?? '').toLowerCase();
  if (returnPath.includes('<>') || contentType.includes('delivery-status')) {
    return { eligible: false, reason: 'bounce-detected' };
  }

  const toAddresses = [
    ...parseAddressList(message.headers.to),
    ...parseAddressList(message.headers.cc),
  ];
  const ownerSet = new Set(context.ownerAddresses.map((x) => x.toLowerCase()));
  if (toAddresses.every((addr) => !ownerSet.has(addr))) {
    return { eligible: false, reason: 'owner-not-addressed' };
  }

  const replyDelayMs = context.settings.replyDelayHours * 60 * 60 * 1000;
  if (context.nowMs - context.latestInboundAtMs < replyDelayMs) {
    return { eligible: false, reason: 'reply-delay-not-reached' };
  }

  if (context.threadAutoReplies >= context.settings.maxAutoRepliesPerUnresolvedThread) {
    return { eligible: false, reason: 'thread-budget-exceeded' };
  }

  return { eligible: true, reason: 'eligible' };
};
