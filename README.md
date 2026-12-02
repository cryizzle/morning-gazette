# The Morning Gazette

A private Regency-style morning newspaper for Kobo. Each issue includes today's
Google Calendar, important unread Gmail, a Utrecht forecast, and dispatches
from unread Telegram conversations. The Gazette sends selected Gmail previews
and Telegram text to its configured model. Calendar and weather are formatted
directly.

## Local setup

Requires Node.js 24+ and the `zip` command.

```sh
npm ci
npm run demo
```

The offline demo uses fictional content and writes `editions/demo.epub`.
For a live edition, copy `gazette.env.example` to `gazette.env` and configure
the following sources.

### Google Calendar and Gmail

For one account, create a Desktop OAuth client in [Google Auth Platform Personal mode](https://console.cloud.google.com/auth/overview/personal).
Enable the Gmail and Google Calendar APIs. Authorize the client once through
Google's Desktop OAuth flow with offline access and these scopes:

- `https://www.googleapis.com/auth/gmail.readonly`
- `https://www.googleapis.com/auth/calendar.events.readonly`

Save the authorized-user token JSON with `client_id`, `client_secret`, and
`refresh_token` at `.local/gazette-google-token.json` or set
`GAZETTE_GOOGLE_TOKEN` to its path. Keep the Desktop client JSON in `.local/`.
Personal mode is limited to the account that created the client and is exempt
from the seven-day Testing token expiration. The calendar defaults to primary.
Gmail includes messages marked both Important and Unread in the last 24 hours.
[Google's Personal mode guide](https://support.google.com/cloud/answer/15544987?hl=en#personal-mode)

### Inference

Live runs require an OpenAI-compatible chat completions URL and model.
The current deployment uses the Gemini Developer API:

```sh
export GAZETTE_CHAT_URL='https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
export GAZETTE_MODEL='gemini-3.1-flash-lite'
export GAZETTE_API_KEY='your-gemini-api-key'
```

Use a [Gemini API key](https://aistudio.google.com/apikey), which can belong to
the same Cloud project as the OAuth client. The Gazette skips inference for
empty text sources. If inference fails, the previous edition stays available.

### Telegram

Create an app at [Telegram API development tools](https://my.telegram.org/apps),
set its API ID and hash in `gazette.env`, and run `npm run telegram:auth`.
The session defaults to `.local/gazette-telegram.session`.

Live Telegram includes unmuted private chats, groups, and channels. The Gazette
reads up to five unread text items per conversation and twenty total without
marking them read. Optionally set `GAZETTE_TELEGRAM_CHANNELS` to a comma-separated
list of handles, exact names, or IDs to narrow the selection. To use Telegram
Desktop exports instead, run:

```sh
npm start -- --telegram result.json --channel 'Local News'
```

### Generate an edition

```sh
npm start
```

The live EPUB goes to `editions/morning-gazette-YYYY-MM-DD.epub`, using the
Amsterdam date. The Utrecht forecast comes from Open-Meteo and needs no API key.
Keep `gazette.env`, `.local/`, and `editions/` private. Git ignores them.

## Home server and Calibre

The current deployment runs directly on the Calibre host at
`~/apps/morning-gazette`. The user crontab runs at 06:30 in the server's
`Europe/Amsterdam` timezone:

```cron
30 6 * * * /home/crystal/apps/morning-gazette/.local/run-daily >> /home/crystal/apps/morning-gazette/.local/gazette.log 2>&1
```

The host-local launcher uses `flock`, app-local Node and zip, and the Calibre CLI
in the existing Calibre-Web container. Its launcher, credentials, and logs
live in `.local/`.

For a fresh deployment, set `GAZETTE_CALIBRE_LIBRARY` to the library directory
containing `metadata.db`. Put `calibredb` on PATH or set `GAZETTE_CALIBREDB`
to its absolute path or a wrapper that can access the library. Run
`npm start -- --publish` to build and publish in one step.

The publisher archives the dated EPUB first. It adds today's entry or updates
it on a same-day retry. After confirming the EPUB in Calibre, it moves older
entries tagged `Morning Gazette Daily` to Calibre's trash when their archive
copies exist. Keep `editions/` on persistent storage.

## Development checks

```sh
npm run check
npm run demo
```

`npm run check` runs ESLint and checks Prettier formatting. Use
`npm run format` to apply formatting.

## Artwork

- [Printer's ornament from Edward Hyde's _British Wonders_ (1717)](<https://commons.wikimedia.org/wiki/File:British_Wonders_-_Hyde_(1717)_-_printer%27s_ornament_1.png>)
- [Divider from the 1856 edition of Mary Rowlandson's narrative](https://commons.wikimedia.org/wiki/File:Divider_ornament.png)
