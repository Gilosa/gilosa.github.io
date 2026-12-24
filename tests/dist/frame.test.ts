import { readdirSync, readFileSync } from 'node:fs';
import { parse, type HTMLElement } from 'node-html-parser';
import { describe, expect, it } from 'vitest';
import { photos } from '../../src/data/photos';
import { BOOKING_URL, company, FREIGHT_EMAIL, FREIGHT_PHONE, RANCH_URL, tel } from '../../src/data/site';
import { getDict, otherLang, PATHS, type Lang } from '../../src/i18n';

const DIST = new URL('../../dist/', import.meta.url);
const SECTIONS = ['transportas', 'paslaugos', 'padangos', 'kontaktai'];

const languages: Lang[] = ['lt', 'en'];
const pages = languages.flatMap((lang) => (['home', 'privacy'] as const).map((page) => ({ lang, page })));

const load = (path: string) => parse(readFileSync(new URL(`.${path}index.html`, DIST), 'utf8'));
const clean = (text: string) => text.replace(/\s+/g, ' ').trim();
const freight = (lang: Lang) => `mailto:${FREIGHT_EMAIL}?subject=${encodeURIComponent(getDict(lang).transport.subject)}`;
const text = (element: HTMLElement | null) => clean(element?.text ?? '');

function one(root: HTMLElement, selector: string): HTMLElement {
  const found = root.querySelectorAll(selector);
  expect(found, selector).toHaveLength(1);
  return found[0]!;
}

describe.each(pages)('$lang $page page', ({ lang, page }) => {
  const dict = getDict(lang);
  const html = load(PATHS[page][lang]);
  const header = one(html, 'body > header');
  const footer = one(html, 'body > footer');

  it('has a menu with the four sections, the freight email and the other language', () => {
    const start = page === 'home' ? '' : PATHS.home[lang];
    const { services, tyres, transport, contacts } = dict.nav;
    const links = header.querySelectorAll('nav a');
    expect(links.map((link) => link.getAttribute('href'))).toEqual(SECTIONS.map((id) => `${start}#${id}`));
    expect(links.map(text)).toEqual([transport, services, tyres, contacts]);
    expect(text(one(header, `a[href="${freight(lang)}"]`))).toBe(dict.nav.ask);

    const other = otherLang(lang);
    const language = one(header, 'a[hreflang]');
    expect(language.getAttribute('href')).toBe(PATHS[page][other]);
    expect(language.getAttribute('hreflang')).toBe(other);
    expect(language.getAttribute('lang')).toBe(other);
  });

  it('says on every booking link that the page opens elsewhere', () => {
    const links = html.querySelectorAll(`a[href="${BOOKING_URL}"]`);
    expect(links.length).toBeGreaterThanOrEqual(page === 'home' ? 2 : 1);
    for (const link of links) {
      expect(text(link)).toContain(dict.bookingNote);
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener');
    }
  });

  it('has a phone bar to call about freight and book tyres', () => {
    const bar = one(html, '[data-mobile-bar]');
    expect(text(one(bar, `a[href="${BOOKING_URL}"]`))).toContain(dict.nav.tyresCta);
    expect(text(one(bar, `a[href="${tel(FREIGHT_PHONE)}"]`))).toBe(dict.nav.call);
  });

  it('lists the company details, the ranch and the privacy page in the footer', () => {
    for (const value of Object.values(company)) expect(text(footer)).toContain(value);
    expect(text(one(footer, `a[href="${RANCH_URL}"]`))).toBe(dict.footer.ranch);
    expect(text(one(footer, `a[href="${PATHS.privacy[lang]}"]`))).toBe(dict.footer.privacy);
  });

  it('has the official EU notices behind a click and their logos in view', () => {
    const section = one(footer, 'details[data-eu]');
    const official = lang === 'lt' ? section : one(section, '[lang="lt"]');
    for (const { title, body } of getDict('lt').eu.notices) {
      for (const words of [title, ...body]) expect(text(official)).toContain(clean(words));
    }
    for (const { title, body } of dict.eu.notices) {
      for (const words of [title, ...body]) expect(text(section)).toContain(clean(words));
    }
    for (const tag of dict.eu.hashtags) expect(text(section)).toContain(tag);

    const logos = footer.querySelectorAll('img[data-eu-logo]');
    expect(logos).toHaveLength(3);
    for (const logo of logos) {
      expect(logo.closest('details')).toBeNull();
      expect(logo.getAttribute('alt')).toBeTruthy();
    }
  });

  it('credits every stock photo', () => {
    if (!Object.values(photos).some(({ credit }) => credit)) return expect(footer.querySelector('[data-credits]')).toBeNull();
    const items = one(footer, '[data-credits]').querySelectorAll('li');
    const credits = Object.values(photos).flatMap(({ alt, credit }) => (credit ? [{ alt, ...credit }] : []));
    expect(items).toHaveLength(credits.length);
    credits.forEach(({ author, source, licence, licenceUrl, alt }, index) => {
      const item = items[index]!;
      expect(text(item)).toContain(clean(alt[lang]));
      expect(item.querySelectorAll('a').map((link) => [text(link), link.getAttribute('href')])).toEqual([
        [author, source],
        [licence, licenceUrl],
      ]);
    });
    expect(text(footer)).toContain(dict.footer.photoNote);
  });

  it('loads scripts, styles, fonts and images from this site only', () => {
    const urls = html
      .querySelectorAll('script[src], img, source, link[rel="stylesheet"], link[rel="icon"], link[rel*="preload"]')
      .flatMap((element) => [
        element.getAttribute('src'),
        element.getAttribute('href'),
        ...(element.getAttribute('srcset') ?? '').split(',').map((part) => part.trim().split(' ')[0]),
      ])
      .filter((url) => !!url);
    const css = readdirSync(DIST, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.css'))
      .map((file) => readFileSync(new URL(file, DIST), 'utf8'))
      .concat(html.querySelectorAll('style').map((style) => style.text));
    const inCss = css.flatMap((code) =>
      [...code.matchAll(/url\(\s*["']?([^"')]+)|@import\s+["']([^"']+)/g)].map((match) => match[1] ?? match[2]!),
    );
    expect(urls.length).toBeGreaterThan(0);
    expect(inCss.length).toBeGreaterThan(0);
    expect([...urls, ...inCss].filter((url) => /^(https?:)?\/\//.test(url!))).toEqual([]);
  });
});

describe.each(languages)('%s home page frame', (lang) => {
  const dict = getDict(lang);
  const html = load(PATHS.home[lang]);
  const main = one(html, 'main#main');

  it('offers the freight email first and tyre booking second in the hero', () => {
    const hero = one(main, '[data-hero]');
    expect(text(hero)).toContain(dict.hero.lead);
    const [ask, book, ...rest] = hero.querySelectorAll('a');
    expect(ask?.getAttribute('href')).toBe(freight(lang));
    expect(text(ask!)).toBe(dict.transport.ask);
    expect(book?.getAttribute('href')).toBe(BOOKING_URL);
    expect(text(book!)).toContain(dict.hero.book);
    expect(rest).toEqual([]);
    expect(one(hero, '[data-map] > [aria-hidden="true"]').querySelectorAll('[data-map-city]')).toHaveLength(10);
  });

  it('has the four sections with their headings', () => {
    const { transport, services, fitting, team } = dict;
    const sections = main.querySelectorAll('section[id]');
    expect(sections.map((section) => section.id)).toEqual(SECTIONS);
    expect(sections.map((section) => text(section.querySelector('h2')))).toEqual(
      [transport, services, fitting, team].map(({ title }) => title),
    );
  });
});

describe.each(languages)('%s privacy page', (lang) => {
  const { privacy } = getDict(lang);
  const main = one(load(PATHS.privacy[lang]), 'main#main');

  it('has its heading and every paragraph', () => {
    expect(text(one(main, 'h1'))).toBe(privacy.title);
    for (const paragraph of privacy.paragraphs) expect(text(main)).toContain(clean(paragraph));
  });
});
