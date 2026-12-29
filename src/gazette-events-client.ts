import type { DateTime } from 'luxon';
import { compactText } from './util.ts';

export const mailPreviewLimit = 12;

export type MailPreview = {
  sender: string;
  subject: string;
  text: string;
};

export type CalendarEngagement = {
  summary?: string | null;
  start?: string | null;
  end?: string | null;
};

export interface GazetteEventsClient {
  getEvents(start: DateTime, end: DateTime): Promise<CalendarEngagement[]>;
  getMail(since: number): Promise<MailPreview[]>;
}

export function formatMailPreview(
  sender?: string | null,
  subject?: string | null,
  text?: string | null,
): MailPreview {
  return {
    sender: compactText(sender ?? 'Unknown sender', 160),
    subject: compactText(subject ?? '(No subject)', 160),
    text: compactText(text ?? '', 1200),
  };
}
