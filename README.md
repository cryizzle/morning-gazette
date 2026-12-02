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

The demo is offline. The live EPUB goes to `editions/morning-gazette-YYYY-MM-DD.epub` using the
Amsterdam date.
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

### Publish to Calibre

On the Calibre host, set `GAZETTE_CALIBRE_LIBRARY` in `gazette.env` to the
actual library directory containing `metadata.db`. Install Calibre or set
`GAZETTE_CALIBREDB` to the absolute path to its CLI. Run
`npm start -- --publish` and add `--publish` to the scheduled command once
you have tested it on the host.

The publisher archives the dated EPUB first. It adds today's dated entry or
updates it on a same-day retry. After confirming the EPUB in Calibre, it
sends older managed Gazette entries to Calibre's trash when their archive
copies exist. Existing books without the `Morning Gazette Daily` tag are
outside this rotation. Keep the `editions/` directory on persistent storage.

## Artwork

- [Printer's ornament from Edward Hyde's *British Wonders* (1717)](https://commons.wikimedia.org/wiki/File:British_Wonders_-_Hyde_(1717)_-_printer%27s_ornament_1.png)
- [Divider from the 1856 edition of Mary Rowlandson's narrative](https://commons.wikimedia.org/wiki/File:Divider_ornament.png)
