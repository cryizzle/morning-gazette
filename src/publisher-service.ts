import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdtemp, mkdir, rename, rm, rmdir, stat } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DateTime } from 'luxon';
import { generateEpub } from '@voidberg/quarto';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { escapeMarkup, localTime } from './util.ts';

export type Element = {
  content: string;
  type: 'title' | 'headline' | 'text' | 'note' | 'editor';
};

export type PublisherFlags = { demo?: boolean; publish?: boolean };
type PublisherOptions = PublisherFlags & {
  timeZone: string;
  weatherLocation: string;
};

const title = 'The Morning Gazette';
const calibreTag = 'Morning Gazette Daily';
const calibreTitlePrefix = title + ' - ';

type CalibreBook = { id: number; title: string; tags: string[]; formats: string[] };
type CalibreEdition = CalibreBook & { date: string };

export class PublisherService {
  readonly isDemo: boolean;
  readonly editionTimestamp: number;
  private readonly shouldPublish: boolean;
  readonly editionDate: string;
  private readonly editionDateLabel: string;
  private readonly elements: Element[] = [];

  constructor(options: PublisherOptions, now = new Date()) {
    this.isDemo = options.demo === true;
    this.shouldPublish = options.publish === true;
    if (this.isDemo && this.shouldPublish) {
      throw new Error('Publishing requires a live issue. Omit --demo.');
    }

    const editionTime = localTime(now, options.timeZone);
    const date = editionTime.toISODate();
    if (!date) throw new Error('Invalid edition date or timezone.');
    this.editionTimestamp = now.getTime();
    this.editionDate = date;
    this.editionDateLabel = editionTime.toLocaleString(DateTime.DATE_HUGE);
    if (this.isDemo) {
      this.addElements(
        { type: 'title', content: 'Today’s Engagements' },
        { type: 'headline', content: 'Visit to the Bookseller' },
        { type: 'text', content: '10:00 – 10:30' },
        { type: 'editor', content: 'Bring your list, lest the shelves make one for you.' },
        { type: 'title', content: 'The Weather at ' + options.weatherLocation },
        { type: 'headline', content: 'The Thermometer and Rain' },
        {
          type: 'text',
          content:
            'The thermometer is expected to range from 3 to 8 °C. The highest hourly chance of precipitation is 40%.',
        },
        { type: 'note', content: 'A specimen forecast.' },
        { type: 'title', content: 'The Morning Post' },
        { type: 'headline', content: 'A Dinner Invitation' },
        {
          type: 'text',
          content: 'Miss Ellis invites the reader to dinner and begs a reply by noon.',
        },
        { type: 'title', content: 'From Our Correspondents' },
        { type: 'headline', content: 'Intelligence from the Town' },
        {
          type: 'text',
          content: 'Our correspondent reports that the walking party sets out at nine.',
        },
        { type: 'title', content: 'Recipe of the Day' },
        { type: 'headline', content: 'Spaghetti with Garlic and Oil' },
        {
          type: 'text',
          content:
            'For two. Two handfuls of spaghetti, three cloves of garlic, a few spoonfuls of olive oil, a pinch of chilli flakes and salt.',
        },
        {
          type: 'text',
          content:
            'Boil the spaghetti in salted water till just tender, reserving a little of the water. In a pan, warm the sliced garlic and chilli gently in the oil until the garlic is pale gold. Toss the spaghetti in the pan with a splash of its water and serve at once.',
        },
        { type: 'editor', content: 'The garlic will announce supper before you do.' },
        { type: 'note', content: 'A specimen issue. These notices are fictitious.' },
      );
    }
  }

  addElements(...elements: Element[]): void {
    this.elements.push(...elements);
  }

  async publish(): Promise<void> {
    const output = this.isDemo
      ? 'editions/demo.epub'
      : `editions/morning-gazette-${this.editionDate}.epub`;
    try {
      await this.writeEpub(output);
      console.log(`Wrote ${output}`);
      if (this.shouldPublish) await this.publishCalibre(output);
    } finally {
      if (!this.isDemo) this.elements.length = 0;
    }
  }

  private async writeEpub(output: string) {
    const assets = ['printers-ornament.png', 'divider.png'];
    const [ornament, divider] = await Promise.all(
      assets.map(async (name) => {
        const image = await readFile(new URL('assets/' + name, import.meta.url));
        return 'data:image/png;base64,' + image.toString('base64');
      }),
    );
    const masthead = `<header class="masthead"><img class="ornament" src="${ornament}" alt=""/><h1>${title}</h1><p class="edition">${this.editionDateLabel}</p></header>`;
    const colophon = `<div class="colophon"><img src="${divider}" alt=""/></div>`;
    const sections: string[][] = [];
    for (const element of this.elements) {
      const content = escapeMarkup(element.content);
      if (element.type === 'title') {
        sections.push([`<h2>${content}</h2>`]);
        continue;
      }

      const section = sections.at(-1);
      if (!section) throw new Error('The first edition element must be a title.');
      if (element.type === 'headline') section.push(`<h3>${content}</h3>`);
      else if (element.type === 'text') section.push(`<p class="text">${content}</p>`);
      else if (element.content) section.push(`<p class="${element.type}"><em>${content}</em></p>`);
    }
    const body = sections.map((section) => `<section>${section.join('')}</section>`).join('');
    const epub = await generateEpub({
      title,
      id: randomUUID(),
      date: new Date(this.editionTimestamp).toISOString(),
      includeToc: false,
      fetch: (input) => {
        if (input === ornament || input === divider) return fetch(input);
        throw new Error('Unexpected artwork URL.');
      },
      chapters: [{ title, insertTitle: false, html: masthead + body + colophon }],
      ...(!this.isDemo && {
        description:
          'Forecasts, when available, use Open-Meteo data (https://open-meteo.com/) under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).',
      }),
      css: `
        body { font-family: Georgia, "Times New Roman", serif; margin: 5%; line-height: 1.48; }
        .masthead { text-align: center; border: 0.24em double; padding: 0.42em 0.5em 0; }
        .ornament { display: block; width: 7em; max-width: 45%; height: auto; margin: 0.1em auto 0.45em; }
        .colophon { text-align: center; margin: 1.5em 0; }
        .colophon img { width: 12em; max-width: 65%; height: auto; }
        .masthead h1 { font-size: 2.15em; font-weight: bold; line-height: 0.99; margin: 0.19em 0 0.33em; }
        .edition { border-top: 0.08em solid; margin: 0; padding: 0.52em 0; font-size: 0.76em;
          font-weight: bold; text-transform: uppercase; letter-spacing: 0.12em; }
        section { margin: 1.45em 0; }
        h2 { font-size: 0.95em; text-align: center; text-transform: uppercase; letter-spacing: 0.11em;
          border-top: 0.24em double; border-bottom: 0.08em solid; padding: 0.45em 0.15em; margin: 0 0 0.88em;
          page-break-after: avoid; break-after: avoid; }
        h3 { font-size: 1.18em; line-height: 1.2; margin: 0 0 0.2em; page-break-after: avoid; break-after: avoid; }
        p + h3 { border-top: 0.06em solid; padding-top: 0.68em; margin-top: 0.68em; }
        p.text { margin: 0; orphans: 2; widows: 2; }
        p.editor { text-align: right; margin: 0.3em 0 0; }
        p.note { margin: 0.8em 0 0; }
      `,
    });
    const directory = dirname(resolve(output));
    await mkdir(directory, { recursive: true });
    const scratch = await mkdtemp(join(directory, '.gazette-'));
    try {
      const draft = join(scratch, 'issue.epub');
      await writeFile(draft, nameGazetteTitlePage(epub));
      await rename(draft, resolve(output));
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  }

  private async publishCalibre(output: string): Promise<void> {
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
    const gazettes = (): CalibreEdition[] => {
      const books: CalibreBook[] = JSON.parse(
        db(
          'list',
          '--for-machine',
          '--fields',
          'title,tags,formats',
          '--search',
          `tags:"=${calibreTag}"`,
        ),
      );
      return books.flatMap((book) => {
        const match = /^The Morning Gazette - (\d{4}-\d{2}-\d{2})$/.exec(book.title);
        return match && book.tags.includes(calibreTag) && Number.isSafeInteger(book.id)
          ? [{ ...book, date: match[1] }]
          : [];
      });
    };
    const hasEpub = (book: CalibreBook) =>
      book.formats.some((format) => /(?:^|\.)epub$/i.test(format));

    await mkdir(lock);
    try {
      const existing = gazettes().filter((book) => book.date === this.editionDate);
      if (existing.length > 1)
        throw new Error('Multiple managed Calibre entries already exist for today.');
      if (existing.length) {
        db('add_format', String(existing[0].id), resolve(output));
      } else {
        db(
          'add',
          '--title',
          calibreTitlePrefix + this.editionDate,
          '--authors',
          title,
          '--tags',
          calibreTag,
          resolve(output),
        );
      }
      const refreshed = gazettes();
      if (
        refreshed.filter((book) => book.date === this.editionDate && hasEpub(book)).length !== 1
      ) {
        throw new Error('Could not confirm today’s EPUB in Calibre. Earlier issues were kept.');
      }
      for (const book of refreshed.filter((book) => book.date < this.editionDate)) {
        const path = join(archive, `morning-gazette-${book.date}.epub`);
        const archived = await stat(path).catch((error) => {
          if (error.code !== 'ENOENT') throw error;
        });
        if (archived?.isFile() && archived.size > 0) db('remove', String(book.id));
        else console.warn(`Kept Calibre issue ${book.date}: its archive copy is missing.`);
      }
      console.log(`Published ${calibreTitlePrefix}${this.editionDate} to Calibre`);
    } finally {
      await rmdir(lock);
    }
  }
}

function nameGazetteTitlePage(epub: Uint8Array): Uint8Array {
  // Kepubify recognizes a first filename containing "title" and skips its blank title page.
  const chapter = 'text/chapter-1.xhtml';
  const titlePage = 'text/gazette-title.xhtml';
  const files = unzipSync(epub);
  files['EPUB/' + titlePage] = files['EPUB/' + chapter];
  delete files['EPUB/' + chapter];
  for (const path of ['EPUB/content.opf', 'EPUB/nav.xhtml']) {
    files[path] = strToU8(strFromU8(files[path]).replaceAll(chapter, titlePage));
  }
  const { mimetype, ...contents } = files;
  return zipSync({ mimetype: [mimetype, { level: 0 }], ...contents });
}
