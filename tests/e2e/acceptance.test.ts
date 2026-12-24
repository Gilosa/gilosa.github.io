import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Page } from 'playwright-core';
import { describe, it } from 'vitest';
import { PATHS } from '../../src/i18n';
import { withPage } from './setup';

const NOT_FOUND = '/404.html';
const pages = [PATHS.home.lt, PATHS.home.en, PATHS.privacy.lt, PATHS.privacy.en, NOT_FOUND];
const widths = [390, 768, 1440];
const everywhere = pages.flatMap((path) => widths.map((width) => [path, width] as const));

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

/** Collects everything that goes wrong while a page loads and is scrolled through. */
function troubles(page: Page): string[] {
  const list: string[] = [];
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) list.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => list.push(`error: ${error.message}`));
  page.on('requestfailed', (request) => list.push(`failed: ${request.url()}`));
  page.on('response', (response) => {
    if (response.status() >= 400) list.push(`${response.status()}: ${response.url()}`);
  });
  return list;
}

/** Scrolls through the page, so that lazy images load and reveals run, and waits for every image. */
async function readThrough(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight / 2) {
      scrollTo({ top: y, behavior: 'instant' });
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    // On a busy machine a lazy image can miss its moment above.
    for (const image of document.images) {
      image.scrollIntoView({ behavior: 'instant', block: 'center' });
      for (let i = 0; i < 100 && !image.complete; i++) await new Promise((resolve) => setTimeout(resolve, 30));
    }
    scrollTo({ top: 0, behavior: 'instant' });
    await document.fonts.ready;
  });
  await page.waitForLoadState('networkidle');
}

describe.concurrent('acceptance', () => {
  it.for(everywhere)('%s at %ipx loads cleanly, with every image', async ([path, width], { expect }) => {
    await withPage({ width, path }, async (page) => {
      await page.waitForLoadState('networkidle'); // a reload would cut off what is still loading
      const list = troubles(page);
      await page.reload();
      if (await page.locator('[data-hero]').count()) await page.locator('[data-map-light]').first().waitFor({ state: 'attached' });
      await readThrough(page);
      expect(list).toEqual([]);
      const images = await page
        .locator('img')
        .evaluateAll((all) => (all as HTMLImageElement[]).map(({ complete, naturalWidth, currentSrc }) => ({ ok: complete && naturalWidth > 0, currentSrc })));
      expect(images.length).toBeGreaterThan(0);
      expect(images.filter(({ ok }) => !ok)).toEqual([]);
    });
  });

  it.for(pages)('every internal link and anchor on %s leads somewhere', async (path, { expect }) => {
    await withPage({ width: 1440, path }, async (page) => {
      const links = await page
        .locator('a[href]')
        .evaluateAll((all) => [...new Set((all as HTMLAnchorElement[]).filter((a) => a.origin === location.origin).map((a) => a.href))]);
      expect(links.length).toBeGreaterThan(path === NOT_FOUND ? 1 : 4);
      const broken: string[] = [];
      for (const link of links) {
        const { hash } = new URL(link);
        const response = await page.request.get(link.replace(/#.*/, ''));
        const found =
          response.ok() &&
          (!hash ||
            (await page.evaluate(
              ([html, id]) => !!new DOMParser().parseFromString(html!, 'text/html').getElementById(id!),
              [await response.text(), decodeURIComponent(hash.slice(1))],
            )));
        if (!found) broken.push(link);
      }
      expect(broken).toEqual([]);
    });
  });

  it.for(pages.flatMap((path) => [390, 1440].map((width) => [path, width] as const)))(
    'Tab on %s at %ipx reaches the skip link first and always shows a focus ring',
    async ([path, width], { expect }) => {
      await withPage({ width, path, reducedMotion: true }, async (page) => {
        const visited: string[] = [];
        const without: string[] = [];
        for (;;) {
          await page.keyboard.press('Tab');
          const stop = await page.evaluate(() => {
            const element = document.activeElement!;
            if (element === document.body || (element as HTMLElement).dataset.seen) return null;
            (element as HTMLElement).dataset.seen = 'yes';
            // Buttons draw the ring on their face, service cards on the whole card.
            const drawn = [getComputedStyle(element), getComputedStyle(element, '::after')];
            const face = element.querySelector('.btn-face');
            if (face) drawn.push(getComputedStyle(face));
            const ring = drawn.some(
              ({ outlineStyle, outlineWidth, outlineColor }) =>
                outlineStyle !== 'none' && parseFloat(outlineWidth) >= 2 && !/, 0\)$|transparent/.test(outlineColor),
            );
            return { name: `${element.className} ${element.textContent!.trim().slice(0, 40)}`, ring, link: element.matches('a') };
          });
          if (!stop) break;
          visited.push(stop.name);
          if (!stop.ring) without.push(stop.name);
          if (visited.length > 100) throw new Error('Tab never leaves the page');
        }
        expect(visited[0]).toMatch(/^skip /);
        expect(without).toEqual([]);
        // Every link that can be seen has had its turn.
        const missed = await page
          .locator('a[href]')
          .evaluateAll((all) =>
            (all as HTMLElement[]).filter((a) => a.checkVisibility() && !a.dataset.seen).map((a) => a.textContent!.trim()),
          );
        expect(missed).toEqual([]);
      });
    },
  );

  it.for(everywhere)('%s at %ipx has no serious accessibility faults', async ([path, width], { expect }) => {
    await withPage({ width, path, reducedMotion: true }, async (page) => {
      await page.locator('details').evaluateAll((all) => all.forEach((one) => ((one as HTMLDetailsElement).open = true)));
      await readThrough(page);
      await page.evaluate(axe);
      const found = await page.evaluate(async () => {
        // @ts-expect-error axe comes from the script above
        const { violations } = await axe.run();
        return (violations as { id: string; impact: string; nodes: { target: string[] }[] }[]).map(
          ({ id, impact, nodes }) => `${impact} ${id}: ${nodes.map(({ target }) => target.join(' ')).join(', ')}`,
        );
      });
      expect(found.filter((fault) => /^(serious|critical)/.test(fault))).toEqual([]);
    });
  });
});
