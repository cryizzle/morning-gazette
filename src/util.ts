import { readFile } from 'node:fs/promises';
import escapeHtml from 'escape-html';
import { DateTime } from 'luxon';
import lodash from 'lodash';

export const defaultTelegramSessionPath = '.local/gazette-telegram.session';

export function escapeMarkup(text: string): string {
  return escapeHtml(text.replace(/\p{Cc}/gu, ' '));
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function compactText(text: string, maxLength: number): string {
  return text.replace(/\s+/gu, ' ').trim().slice(0, maxLength);
}

export function localTime(date: Date, timeZone: string) {
  return DateTime.fromJSDate(date, { zone: timeZone }).setLocale('en-GB');
}

export async function readOptionalTextFile(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

export function commaSeparated(value: string): string[] {
  return lodash(value).split(',').map(lodash.unary(lodash.trim)).compact().uniq().value();
}
