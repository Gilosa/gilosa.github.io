import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'node-html-parser';
import { describe, expect, it } from 'vitest';
import { getDict } from '../../src/i18n';

const DIST = new URL('../../dist/', import.meta.url);
const read = (file: string) => readFileSync(new URL(file, DIST), 'utf8');

describe('page for wrong addresses', () => {
  const html = () => parse(read('404.html'));

  it('speaks Lithuanian first, then English, and leads to both home pages', () => {
    const [lt, en] = [getDict('lt').notFound, getDict('en').notFound];
    expect(html().querySelector('html')!.getAttribute('lang')).toBe('lt');
    expect(html().querySelector('h1')!.text).toBe(lt.title);
    const words = html().querySelector('main')!.text;
    expect(words.indexOf(lt.text)).toBeGreaterThan(-1);
    expect(words.indexOf(en.text)).toBeGreaterThan(words.indexOf(lt.text));
    expect(html().querySelector('main [lang="en"]')!.text).toContain(en.title);
    const links = html().querySelectorAll('main a').map((link) => link.getAttribute('href'));
    expect(links).toEqual(expect.arrayContaining(['/', '/en/']));
  });

  it('stays out of search engines', () => {
    expect(html().querySelector('meta[name="robots"]')!.getAttribute('content')).toBe('noindex');
    expect(html().querySelectorAll('link[rel="canonical"], link[hreflang], meta[property="og:url"]')).toEqual([]);
    const sitemaps = readdirSync(DIST).filter((file) => /^sitemap.*\.xml$/.test(file));
    expect(sitemaps.length).toBeGreaterThan(1);
    expect(sitemaps.map(read).join()).not.toContain('404');
  });
});

it('lets search engines read the site and names the sitemap', () => {
  expect(read('robots.txt')).toBe('User-agent: *\nAllow: /\n\nSitemap: https://vilktukas.lt/sitemap-index.xml\n');
  expect(read('sitemap-index.xml')).toContain('<sitemapindex');
});

it.each(['index.html', 'en/index.html', 'privatumas/index.html', 'en/privacy/index.html'])('%s may be indexed', (file) => {
  expect(parse(read(file)).querySelector('meta[name="robots"]')).toBeNull();
});
