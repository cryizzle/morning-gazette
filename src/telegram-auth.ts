import { mkdir, open } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { stdin, stdout } from 'node:process';
import { defaultTelegramSessionPath } from './util.ts';

async function main() {
  const apiId = Number(process.env.GAZETTE_TELEGRAM_API_ID);
  const apiHash = process.env.GAZETTE_TELEGRAM_API_HASH;
  if (!Number.isSafeInteger(apiId) || apiId < 1 || !apiHash || !/^[a-f0-9]{32}$/i.test(apiHash)) {
    throw new Error('Set GAZETTE_TELEGRAM_API_ID and GAZETTE_TELEGRAM_API_HASH in gazette.env.');
  }
  if (!stdin.isTTY) throw new Error('Run this command in an interactive terminal.');

  const { TelegramClient } = await import('teleproto');
  const { StringSession } = await import('teleproto/sessions');
  const path = process.env.GAZETTE_TELEGRAM_SESSION_FILE || defaultTelegramSessionPath;
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const file = await open(path, 'wx', 0o600);
  let hideInput = false;
  const output = new Writable({
    write(chunk, _encoding, callback) {
      if (!hideInput) stdout.write(chunk);
      callback();
    },
  });
  const terminal = createInterface({ input: stdin, output, terminal: true });
  async function secret(prompt: string) {
    stdout.write(prompt);
    hideInput = true;
    try {
      return (await terminal.question('')).trim();
    } finally {
      hideInput = false;
      stdout.write('\n');
    }
  }
  const session = new StringSession('');
  const client = new TelegramClient(session, apiId, apiHash, { connectionRetries: 3 });

  try {
    await client.start({
      phoneNumber: () => terminal.question('Telegram phone number, including country code: '),
      phoneCode: () => secret('Telegram login code: '),
      password: () => secret('Telegram two-step verification password: '),
      onError: (error: Error) => {
        throw error;
      },
    });
    await file.writeFile(session.save() + '\n');
    console.log(`Saved the Telegram session to ${path}`);
  } catch (error) {
    await file.close();
    const { unlink } = await import('node:fs/promises');
    await unlink(path);
    throw error;
  } finally {
    terminal.close();
    await file.close();
    await client.disconnect();
  }
}

main().catch((error) => {
  console.error(
    `Telegram authorization failed: ${
      error.code === 'EEXIST'
        ? 'A session file already exists. Set GAZETTE_TELEGRAM_SESSION_FILE to a new path to authorize again.'
        : error.errorMessage || error.code || error.message
    }`,
  );
  process.exitCode = 1;
});
