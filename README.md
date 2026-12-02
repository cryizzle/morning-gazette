# The Morning Gazette

A private Regency-style morning newspaper for Kobo. Each issue includes today's
Google Calendar, important unread Gmail, a Utrecht forecast, and unread
Telegram dispatches from unmuted conversations. Live editions use an
OpenAI-compatible endpoint for Gmail and Telegram text.

## Run locally

Requires Node.js 24+ and the `zip` command.

```sh
npm ci
npm run demo
cp gazette.env.example gazette.env
npm start
```

The demo is offline. The live EPUB goes to `editions/morning-gazette.epub`.
Set your inference endpoint, model, and API key in `gazette.env`.
Put the authorized Google OAuth token at `.local/gazette-google-token.json`,
or set `GAZETTE_GOOGLE_TOKEN` to an existing token. The Google token needs
`gmail.readonly` and `calendar.events.readonly` scopes. The calendar defaults
to primary. Keep `gazette.env`, `.local/`, and `editions/` private.

To connect Telegram, create API credentials at [Telegram API development
tools](https://my.telegram.org/apps), add them to `gazette.env`, and run
`npm run telegram:auth` in a terminal. The session defaults to
`.local/gazette-telegram.session`. To opt into a narrower set of conversations,
list their handles, exact titles, or IDs in `GAZETTE_TELEGRAM_CHANNELS`.
The Gazette includes up to five unread text items per conversation and twenty
total, without marking them read. To use Telegram Desktop exports instead,
run `npm start -- --telegram result.json --channel 'Local News'`.

## Schedule on the home server

After a manual run, add the following to the server account's crontab where
`CRON_TZ` is supported. Set the project and Node paths for that host.

```cron
CRON_TZ=Europe/Amsterdam
30 6 * * * cd /opt/morning-gazette && /usr/bin/node --env-file=gazette.env src/gazette.ts >> .local/gazette.log 2>&1
```

The output replaces the old EPUB after successful generation. Calibre import
is a separate step.

## Artwork

- [Printer's ornament from Edward Hyde's *British Wonders* (1717)](https://commons.wikimedia.org/wiki/File:British_Wonders_-_Hyde_(1717)_-_printer%27s_ornament_1.png)
- [Divider from the 1856 edition of Mary Rowlandson's narrative](https://commons.wikimedia.org/wiki/File:Divider_ornament.png)
