import { parseAddressList } from '../util/mail';
import type { GmailMessageLite, Profile } from '../types';

export interface ResolvedProfile {
  profile: Profile;
  matchedAlias: string;
}

export const resolveProfile = (
  message: GmailMessageLite,
  profiles: Profile[],
): { ok: true; value: ResolvedProfile } | { ok: false; reason: string } => {
  const trustedDelivery = parseAddressList(message.headers['delivered-to']);
  if (trustedDelivery.length === 0) {
    return { ok: false, reason: 'trusted-delivery-metadata-missing' };
  }
  const delivered = [
    ...trustedDelivery,
    ...parseAddressList(message.headers.to),
    ...parseAddressList(message.headers.cc),
  ];

  const matches = profiles
    .filter((profile) => profile.enabled)
    .flatMap((profile) => {
      const aliases = [
        ...profile.aliases.map((x) => x.toLowerCase()),
        ...(profile.recipientAliases ?? []).map((x) => x.toLowerCase()),
        profile.ownerAddress.toLowerCase(),
      ];
      const alias = aliases.find((candidate) => delivered.includes(candidate));
      return alias ? [{ profile, alias }] : [];
    });

  if (matches.length === 0) {
    return { ok: false, reason: 'profile-not-found' };
  }
  if (matches.length > 1) {
    return { ok: false, reason: 'profile-ambiguous' };
  }
  return { ok: true, value: { profile: matches[0].profile, matchedAlias: matches[0].alias } };
};
