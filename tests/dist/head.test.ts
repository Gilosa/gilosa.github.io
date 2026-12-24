import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { getDict, PATHS, type Lang } from '../../src/i18n';

const ORIGIN = 'https://vilktukas.lt';

function load(lang: Lang) {
  const file = new URL(`../../dist${PATHS.home[lang]}index.html`, import.meta.url);
  return parse(readFileSync(file, 'utf8'));
}

describe.each(['lt', 'en'] as const)('%s home page', (lang) => {
  const dict = getDict(lang);
  const page = () => load(lang);

  it('declares its language', () => {
    expect(page().querySelector('html')?.getAttribute('lang')).toBe(lang);
  });

  it('has one h1 with the hero title', () => {
    const headings = page().querySelectorAll('h1');
    expect(headings).toHaveLength(1);
    expect(headings[0]?.text.replace(/\s+/g, ' ').trim()).toBe(`${dict.hero.title} ${dict.hero.accent}`);
  });

  it('has its own title and description', () => {
    const html = page();
    expect(html.querySelector('title')?.text).toBe(dict.meta.title);
    expect(html.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(dict.meta.description);
  });

  it('has a canonical and alternate links', () => {
    const html = page();
    const alternate = (code: string) =>
      html.querySelector(`link[rel="alternate"][hreflang="${code}"]`)?.getAttribute('href');
    expect(html.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(ORIGIN + PATHS.home[lang]);
    expect(alternate('lt')).toBe(ORIGIN + PATHS.home.lt);
    expect(alternate('en')).toBe(ORIGIN + PATHS.home.en);
    expect(alternate('x-default')).toBe(ORIGIN + PATHS.home.lt);
  });

  it('has an icon that exists', () => {
    const icon = page().querySelector('link[rel="icon"]');
    expect(icon?.getAttribute('href')).toBe('/favicon.svg');
    expect(icon?.getAttribute('type')).toBe('image/svg+xml');
    expect(existsSync(new URL('../../dist/favicon.svg', import.meta.url))).toBe(true);
  });

  it('has Open Graph tags', async () => {
    const html = page();
    const og = (name: string) => html.querySelector(`meta[property="og:${name}"]`)?.getAttribute('content');
    expect(og('title')).toBe(dict.meta.title);
    expect(og('description')).toBe(dict.meta.description);
    expect(og('type')).toBe('website');
    expect(og('locale')).toBe({ lt: 'lt_LT', en: 'en_GB' }[lang]);
    expect(og('url')).toBe(ORIGIN + PATHS.home[lang]);
    expect(og('image')).toBe(`${ORIGIN}/og.jpg`);

    const { width, height } = await sharp(fileURLToPath(new URL('../../dist/og.jpg', import.meta.url))).metadata();
    expect([width, height]).toEqual([1200, 630]);
    expect([og('image:width'), og('image:height')]).toEqual(['1200', '630']);
  });
});
