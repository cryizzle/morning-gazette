import { calendar, type calendar_v3 } from '@googleapis/calendar';
import { gmail } from '@googleapis/gmail';
import { OAuth2Client } from 'google-auth-library';
import type { DateTime } from 'luxon';
import {
  formatMailPreview,
  mailPreviewLimit,
  type GazetteEventsClient,
} from './gazette-events-client.ts';
import { readOptionalTextFile } from './util.ts';

type GoogleToken = { client_id: string; client_secret: string; refresh_token: string };

export class GoogleClient implements GazetteEventsClient {
  private readonly gmail;
  private readonly calendar;
  private readonly mailLabelIds: string[];
  private readonly calendarId: string;

  private constructor(auth: OAuth2Client, calendarId: string, mailLabelIds: string[]) {
    this.gmail = gmail({ version: 'v1', auth });
    this.calendar = calendar({ version: 'v3', auth });
    this.calendarId = calendarId;
    this.mailLabelIds = mailLabelIds;
  }

  static async connect(tokenPath: string, calendarId: string, mailLabelIds: string[]) {
    const tokenText = await readOptionalTextFile(tokenPath);
    if (!tokenText?.trim()) return;
    const token: GoogleToken = JSON.parse(tokenText);
    const auth = new OAuth2Client({ clientId: token.client_id, clientSecret: token.client_secret });
    auth.setCredentials({ refresh_token: token.refresh_token });
    await auth.getAccessToken();
    return new GoogleClient(auth, calendarId, mailLabelIds);
  }

  async getMail(since: number) {
    const { data: listing } = await this.gmail.users.messages.list({
      userId: 'me',
      labelIds: this.mailLabelIds,
      q: `after:${Math.floor(since / 1000)}`,
      maxResults: mailPreviewLimit,
    });
    const previews = [];
    for (const { id } of listing.messages ?? []) {
      if (!id) continue;
      const preview = this.gmail.users.messages
        .get({ userId: 'me', id, format: 'full', fields: 'snippet,payload(headers)' })
        .then(({ data: item }) => {
          const headers = new Map(
            (item.payload?.headers ?? []).flatMap(({ name, value }) =>
              name && value != null ? [[name.toLowerCase(), value] as const] : [],
            ),
          );
          return formatMailPreview(headers.get('from'), headers.get('subject'), item.snippet);
        });
      previews.push(preview);
    }
    const results = await Promise.allSettled(previews);
    if (results.length && results.every(({ status }) => status === 'rejected')) {
      throw new Error('No Gmail previews could be fetched.');
    }
    const mail = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
    if (mail.length < results.length) console.warn('Some Gmail previews could not be fetched.');
    return mail;
  }

  async getEvents(start: DateTime, end: DateTime) {
    const params: calendar_v3.Params$Resource$Events$List = {
      calendarId: this.calendarId,
      timeMin: start.toUTC().toISO()!,
      timeMax: end.toUTC().toISO()!,
      singleEvents: true,
      orderBy: 'startTime',
      fields: 'nextPageToken,items(summary,start,end,attendees(self,responseStatus))',
    };
    const events = [];
    while (true) {
      const { data: page } = await this.calendar.events.list(params);
      for (const event of page.items ?? []) {
        if (
          event.attendees?.some(
            (attendee) => attendee.self && attendee.responseStatus === 'declined',
          )
        )
          continue;
        events.push({
          summary: event.summary,
          start: event.start?.dateTime,
          end: event.end?.dateTime,
        });
      }
      if (!page.nextPageToken) return events;
      params.pageToken = page.nextPageToken;
    }
  }
}
