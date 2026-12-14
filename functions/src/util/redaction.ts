import { sha256 } from './hash';

export const redactMessageId = (id: string): string => `msg_${sha256(id).slice(0, 12)}`;
