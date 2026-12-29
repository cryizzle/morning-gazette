import { Macro } from '@macro-inc/sdk';
import type { DateTime } from 'luxon';
import {
  formatMailPreview,
  mailPreviewLimit,
  type GazetteEventsClient,
} from './gazette-events-client.ts';

export class MacroClient implements GazetteEventsClient {
  private readonly client: Macro;
  private readonly account: string;
  private readonly mailLabelIds: string[];
  private readonly calendarId?: string;

  constructor(key: string, account: string, mailLabelIds: string[], calendarId?: string) {
    this.client = new Macro({ auth: { type: 'user', apiKey: key } });
    this.account = account.toLowerCase();
    this.calendarId = calendarId;
    this.mailLabelIds = mailLabelIds;
  }

  async getEvents(start: DateTime, end: DateTime) {
    const calendars = await this.client.calendar.calendars();
    const matches = [];
    for (const calendar of calendars) {
      if ((await calendar.emailAddress()).toLowerCase() !== this.account) continue;
      if (this.calendarId ? calendar.id === this.calendarId : await calendar.isPrimary()) {
        matches.push(calendar);
      }
    }
    if (matches.length !== 1 || (await matches[0].syncError())) {
      throw new Error('The configured Macro calendar is missing, ambiguous, or unable to sync.');
    }

    const events = [];
    for await (const { event, occurrence } of this.client.calendar.occurrences({
      start: start.toUTC().toISO()!,
      end: end.toUTC().toISO()!,
      startDate: start.toISODate()!,
      endDate: end.toISODate()!,
    })) {
      if (occurrence.isCancelled || (await event.calendar())?.id !== matches[0].id) continue;
      const attendees: { isSelf: boolean; email: string; responseStatus: string }[] =
        await event.attendees();
      if (
        attendees.some(
          (person) =>
            person.isSelf &&
            person.email.toLowerCase() === this.account &&
            person.responseStatus === 'declined',
        )
      )
        continue;
      const { time } = occurrence;
      events.push({
        summary: await event.title(),
        start: time.kind === 'timed' ? time.startsAt : undefined,
        end: time.kind === 'timed' ? time.endsAt : undefined,
        sortTime: time.kind === 'timed' ? Date.parse(time.startsAt) : start.toMillis(),
      });
    }
    return events.sort((left, right) => left.sortTime - right.sortTime);
  }

  async getMail(since: number) {
    const links = await this.client.email.links();
    let mailboxFound = false;
    for (const link of links) {
      if ((await link.emailAddress()).toLowerCase() === this.account && (await link.hasMailbox())) {
        mailboxFound = true;
        break;
      }
    }
    if (!mailboxFound) throw new Error('The configured Macro mailbox is unavailable.');

    const mail = [];
    for await (const item of this.client.workspace.list({
      includeTypes: ['email'],
      inbox: this.account,
      emailView: 'all',
      sortBy: 'recently_updated',
    })) {
      if (Date.parse(item.updatedAt) < since) break;
      if (item.type !== 'email' || item.isDraft) continue;
      const messages = await item.entity.messages({
        since: new Date(since).toISOString(),
        limit: 100,
      });
      for (const message of messages) {
        const timestamp = Date.parse((await message.sentAt()) ?? '');
        if (!(timestamp >= since)) continue;
        const messageLabels: { provider_id: string }[] = await message.labels();
        const labels = new Set(messageLabels.map((label) => label.provider_id));
        if (!this.mailLabelIds.every((label) => labels.has(label))) continue;
        const [from, subject, body] = await Promise.all([
          message.from(),
          message.subject(),
          message.body(),
        ]);
        mail.push({
          timestamp,
          preview: formatMailPreview(
            from?.name || from?.email || undefined,
            subject || undefined,
            body,
          ),
        });
      }
    }
    return mail
      .sort((left, right) => right.timestamp - left.timestamp)
      .slice(0, mailPreviewLimit)
      .map(({ preview }) => preview);
  }
}
