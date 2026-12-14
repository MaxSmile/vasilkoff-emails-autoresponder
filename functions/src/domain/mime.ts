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

export const buildRawReplyMime = (input: ReplyMimeInput): string => {
  const refs = input.references.slice(-8).join(' ');
  const message = [
    `From: ${input.from}`,
    `To: ${input.to}`,
    `Subject: Re: ${input.subject}`,
    `In-Reply-To: ${input.inReplyTo}`,
    `References: ${refs}`,
    'Auto-Submitted: auto-replied',
    `X-AI-Correlation-ID: ${input.correlationId}`,
    'Content-Type: text/plain; charset=UTF-8',
    '',
    input.bodyText.trim()
  ].join('\n');

  return Buffer.from(message)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
};
