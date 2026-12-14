import { Buffer } from 'node:buffer';

export interface ReplyMimeInput {
  to: string;
  from: string;
  subject: string;
  inReplyTo: string;
  references: string[];
  bodyText: string;
  correlationId: string;
}

const EMAIL_PATTERN = /^[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+$/;
const rejectHeaderInjection = (value: string, name: string): void => {
  if (/[\r\n]/.test(value)) {
    throw new Error(`unsafe-${name}-header`);
  }
};

const encodeHeader = (value: string): string =>
  /^[\x20-\x7e]*$/.test(value)
    ? value
    : `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;

export const buildRawReplyMime = (input: ReplyMimeInput): string => {
  rejectHeaderInjection(input.to, 'to');
  rejectHeaderInjection(input.from, 'from');
  rejectHeaderInjection(input.subject, 'subject');
  rejectHeaderInjection(input.inReplyTo, 'in-reply-to');
  input.references.forEach((reference) => rejectHeaderInjection(reference, 'references'));
  if (!EMAIL_PATTERN.test(input.to)) {
    throw new Error('unsafe-recipient-address');
  }
  if (!EMAIL_PATTERN.test(input.from)) {
    throw new Error('unauthorized-sender-address');
  }
  if (!input.correlationId.match(/^[A-Za-z0-9_.-]+$/)) {
    throw new Error('unsafe-correlation-id');
  }
  const subject = encodeHeader(
    input.subject.startsWith('Re:') ? input.subject : `Re: ${input.subject}`,
  );
  const refs = input.references.slice(-8).join(' ');
  const message = [
    `From: ${input.from}`,
    `To: ${input.to}`,
    `Subject: ${subject}`,
    `In-Reply-To: ${input.inReplyTo}`,
    `References: ${refs}`,
    `Message-ID: <${input.correlationId}@ai.local>`,
    'Auto-Submitted: auto-replied',
    `X-AI-Correlation-ID: ${input.correlationId}`,
    'Content-Type: text/plain; charset=UTF-8',
    '',
    input.bodyText.trim(),
  ].join('\n');

  return Buffer.from(message)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
};
