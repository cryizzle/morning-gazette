import { execFileSync } from 'node:child_process';
import { mkdir, rmdir, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

const tag = 'Morning Gazette Daily';
const titlePrefix = 'The Morning Gazette - ';

type Book = { id: number; title: string; tags: string[]; formats: string[] };
type Edition = Book & { date: string };

export async function publishCalibre(output: string, date: string) {
  const library = process.env.GAZETTE_CALIBRE_LIBRARY;
  if (!library)
    throw new Error('Set GAZETTE_CALIBRE_LIBRARY to the library directory on the Calibre host.');
  const libraryPath = resolve(library);
  if (!(await stat(join(libraryPath, 'metadata.db'))).isFile()) {
    throw new Error('The configured Calibre library does not contain metadata.db.');
  }
  const archive = dirname(resolve(output));
  const lock = join(archive, '.calibre-publish-lock');
  const db = (command: string, ...args: string[]) =>
    execFileSync(
      process.env.GAZETTE_CALIBREDB || 'calibredb',
      [command, '--with-library', libraryPath, ...args],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 },
    );
  const gazettes = (): Edition[] => {
    const books: Book[] = JSON.parse(
      db('list', '--for-machine', '--fields', 'title,tags,formats', '--search', `tags:"=${tag}"`),
    );
    return books.flatMap((book) => {
      const match = /^The Morning Gazette - (\d{4}-\d{2}-\d{2})$/.exec(book.title);
      return match && book.tags.includes(tag) && Number.isSafeInteger(book.id)
        ? [{ ...book, date: match[1] }]
        : [];
    });
  };
  const hasEpub = (book: Book) => book.formats.some((format) => /(?:^|\.)epub$/i.test(format));

  await mkdir(lock);
  try {
    const existing = gazettes().filter((book) => book.date === date);
    if (existing.length > 1)
      throw new Error('Multiple managed Calibre entries already exist for today.');
    if (existing.length) {
      db('add_format', String(existing[0].id), resolve(output));
    } else {
      db(
        'add',
        '--title',
        titlePrefix + date,
        '--authors',
        'The Morning Gazette',
        '--tags',
        tag,
        resolve(output),
      );
    }
    const refreshed = gazettes();
    if (refreshed.filter((book) => book.date === date && hasEpub(book)).length !== 1) {
      throw new Error('Could not confirm today’s EPUB in Calibre. Earlier issues were kept.');
    }
    for (const book of refreshed.filter((book) => book.date < date)) {
      const path = join(archive, `morning-gazette-${book.date}.epub`);
      const archived = await stat(path).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
      });
      if (archived?.isFile() && archived.size > 0) db('remove', String(book.id));
      else console.warn(`Kept Calibre issue ${book.date}: its archive copy is missing.`);
    }
    console.log(`Published ${titlePrefix}${date} to Calibre`);
  } finally {
    await rmdir(lock);
  }
}
