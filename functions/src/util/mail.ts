const splitAddresses = (value: string): string[] => {
  return value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => /<([^>]+)>/.exec(part)?.[1] ?? part)
    .map((part) => part.trim().toLowerCase());
};

export const parseAddressList = (raw: string | undefined): string[] => splitAddresses(raw ?? '');

export const extractDomain = (email: string): string => email.split('@')[1]?.toLowerCase() ?? '';

export const normalizeSubject = (subject: string): string => subject.trim();
