import type { Page } from 'playwright-core';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { getDict } from '../../src/i18n';
import { withPage } from './setup';

const lt = getDict('lt');

const box = async (page: Page, selector: string) => {
  const found = await page.locator(selector).first().boundingBox();
  if (!found) throw new Error(`${selector} is not shown`);
  return { top: found.y, bottom: found.y + found.height };
};

/** Resolves once the page has stopped scrolling. */
const settled = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let last = scrollY;
        let still = 0;
        const check = () => {
          still = scrollY === last ? still + 1 : 0;
          last = scrollY;
          if (still > 10) resolve();
          else requestAnimationFrame(check);
        };
        check();
      }),
  );

describe.concurrent('frame', () => {
  it.each([true, false])('phone menu opens, closes with Escape and returns focus (JavaScript: %s)', async (js) => {
    await withPage({ width: 390, js }, async (page) => {
      const button = page.locator('header button');
      const link = page.locator('header nav a').first();
      expect(await link.isVisible()).toBe(false);
      expect(await button.innerText()).toBe(lt.nav.menu);

      await button.click();
      await link.waitFor({ state: 'visible' });
      expect(await button.innerText()).toBe(lt.nav.close);

      await page.keyboard.press('Tab');
      await page.keyboard.press('Escape');
      await link.waitFor({ state: 'hidden' });
      expect(await page.locator('header button:focus').count()).toBe(1);
    });
  });

  it.each(['/', '/en/'])('phone bar leaves the end of the footer on %s uncovered', async (path) => {
    await withPage({ width: 390, path, reducedMotion: true }, async (page) => {
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await settled(page);
      const footer = await box(page, 'body > footer');
      const bar = await box(page, '[data-mobile-bar]');
      expect(footer.bottom).toBeLessThanOrEqual(bar.top);
      expect(bar.bottom).toBeLessThanOrEqual(844);
    });
  });

  it.each(['/', '/en/'])('phone bar never covers what has keyboard focus on %s', async (path) => {
    await withPage({ width: 320, height: 640, path, reducedMotion: true }, async (page) => {
      const bar = await box(page, '[data-mobile-bar]');
      const covered: string[] = [];
      let stops = 0;
      for (;;) {
        await page.keyboard.press('Tab');
        await settled(page);
        const focus = await page.evaluate(() => {
          const element = document.activeElement!;
          if (element === document.body) return null;
          const { top, bottom } = element.getBoundingClientRect();
          return { name: element.textContent!.trim(), top, bottom, inBar: !!element.closest('[data-mobile-bar]') };
        });
        if (!focus || stops > 60) break;
        stops += 1;
        if (!focus.inBar && (focus.bottom > bar.top || focus.top < 0)) covered.push(focus.name);
      }
      expect(stops).toBeGreaterThan(10);
      expect(covered).toEqual([]);
    });
  });

  it.each([
    [320, '/'],
    [320, '/en/'],
    [360, '/'],
    [360, '/en/'],
  ])('both hero buttons clear the phone bar at %ix640 on %s', async (width, path) => {
    await withPage({ width, height: 640, path }, async (page) => {
      const second = await page.locator('[data-hero] .btn-face').nth(1).boundingBox();
      expect(second!.y + second!.height).toBeLessThan((await box(page, '[data-mobile-bar]')).top);
    });
  });

  it.each(['/', '/en/'].flatMap((path) => [320, 360, 390].map((width) => [path, width] as const)))(
    '%s at %ipx has room for text twice as large',
    async (path, width) => {
      await withPage({ width, path, reducedMotion: true }, async (page) => {
        await page.addStyleTag({ content: 'html { font-size: 200% }' });
        const faults = await page.evaluate(() => {
          const list: string[] = [];
          if (document.documentElement.scrollWidth > innerWidth) list.push(`page is ${document.documentElement.scrollWidth}px wide`);
          const bar = document.querySelector('[data-mobile-bar]')!;
          for (const holder of [document.querySelector('[data-header]')!, bar]) {
            const outer = holder.getBoundingClientRect();
            for (const part of holder.querySelectorAll('.btn-label, .btn-face, .toggle, .toggle svg')) {
              const { left, right, top, bottom, width } = part.getBoundingClientRect();
              if (!width) continue;
              if (left < outer.left || right > outer.right || top < outer.top || bottom > outer.bottom) list.push(part.className.toString() || part.tagName);
            }
          }
          const [call, book] = [...bar.querySelectorAll('.btn-face')].map((face) => face.getBoundingClientRect());
          if (call!.right > book!.left) list.push('phone bar buttons overlap');
          // The panels hide what sticks out of them.
          for (const node of document.querySelectorAll('main :is(h1, h2, h3, h4, p, a), footer :is(dt, dd, a, summary)')) {
            const { left, right, width } = node.getBoundingClientRect();
            if (width > 1 && !node.closest('[data-strip]') && (left < 0 || right > innerWidth)) list.push(`cut off: ${node.textContent!.trim().slice(0, 40)}`);
          }
          for (const label of bar.querySelectorAll('.btn-label')) {
            // A word must not break in two: each line starts where a word starts.
            const range = document.createRange();
            range.selectNodeContents(label);
            const lines = new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size;
            if (lines > label.textContent!.trim().split(/\s+/).length) list.push(`broken word: ${label.textContent}`);
          }
          return list;
        });
        expect(faults).toEqual([]);
      });
    },
  );

  it.each(['/', '/en/'].flatMap((path) => [320, 360, 375, 390].map((width) => [path, width] as const)))(
    'phone bar on %s at %ipx keeps each label on one line',
    async (path, width) => {
      await withPage({ width, path }, async (page) => {
        const heights = await page
          .locator('[data-mobile-bar] .btn-label')
          .evaluateAll((labels) => labels.map((label) => label.getBoundingClientRect().height));
        expect(Math.max(...heights)).toBeLessThan(25);
      });
    },
  );

  it.each(
    ['/', '/en/'].flatMap((path) =>
      [[320, 640], [390, 844], [768, 1024], [1024, 768], [1280, 720], [1366, 768], [1440, 900], [1920, 1080]].map(
        ([width, height]) => [path, width!, height!] as const,
      ),
    ),
  )('no city on the map shows behind the hero buttons on %s at %ix%i', async (path, width, height) => {
    await withPage({ width, height, path, reducedMotion: true }, async (page) => {
      await page.addStyleTag({ content: '[data-mobile-bar], [data-hero] .actions > * { visibility: hidden }' });
      const box = (await page.locator('[data-hero] .actions').boundingBox())!;
      const clip = { x: Math.max(0, box.x - 4), y: box.y - 4, width: box.width + 8, height: Math.min(box.height + 8, height - box.y + 4) };
      const pixels = async () => sharp(await page.screenshot({ clip })).removeAlpha().raw().toBuffer();
      const shown = await pixels();
      await page.addStyleTag({ content: '[data-map-city] { visibility: hidden }' });
      const without = await pixels();
      let most = 0;
      shown.forEach((value, i) => (most = Math.max(most, Math.abs(value - without[i]!))));
      expect(most).toBeLessThan(8);
    });
  });

  it('booking note is visible in the English hero but not in the phone bar', async () => {
    await withPage({ width: 390, path: '/en/' }, async (page) => {
      const width = async (selector: string) => (await page.locator(`${selector} .btn-note`).boundingBox())!.width;
      expect(await width('[data-hero]')).toBeGreaterThan(100);
      expect(await width('[data-mobile-bar]')).toBeLessThanOrEqual(1);
    });
  });

  it('menu button tells screen readers whether the menu is open', async () => {
    await withPage({ width: 390 }, async (page) => {
      const devtools = await page.context().newCDPSession(page);
      const expanded = async () => {
        const { result } = await devtools.send('Runtime.evaluate', { expression: "document.querySelector('header button')" });
        const { nodes } = await devtools.send('Accessibility.getPartialAXTree', {
          objectId: result.objectId!,
          fetchRelatives: false,
        });
        return nodes[0]?.properties?.find(({ name }) => name === 'expanded')?.value.value;
      };
      expect(await expanded()).toBe(false);
      await page.locator('header button').click();
      await expect.poll(expanded).toBe(true);
    });
  });

  it('scrolls smoothly only when motion is welcome', async () => {
    await Promise.all(
      [true, false].map((reducedMotion) =>
        withPage({ width: 1440, reducedMotion }, async (page) => {
          const behaviour = await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior);
          expect(behaviour).toBe(reducedMotion ? 'auto' : 'smooth');
        }),
      ),
    );
  });

  it.each(['/', '/en/'])('menu and tools have room at 1024px on %s', async (path) => {
    await withPage({ width: 1024, path }, async (page) => {
      const nav = (await page.locator('header nav').boundingBox())!;
      const tools = (await page.locator('header .tools').boundingBox())!;
      const logo = (await page.locator('header .logo').boundingBox())!;
      expect(tools.x - (nav.x + nav.width)).toBeGreaterThanOrEqual(20);
      expect(nav.x - (logo.x + logo.width)).toBeGreaterThanOrEqual(20);
    });
  });

  it.each([320, 360, 375, 390])('menu icon keeps its size at %ipx', async (width) => {
    await withPage({ width }, async (page) => {
      expect((await page.locator('header button svg').boundingBox())!.width).toBe(16);
      const button = (await page.locator('header button').boundingBox())!;
      expect(button.x + button.width).toBeLessThanOrEqual(width - 20);
    });
  });

  it('phone bar stays in view while scrolling and is gone from 768px', async () => {
    await Promise.all([
      withPage({ width: 390 }, async (page) => {
        expect((await box(page, '[data-mobile-bar]')).bottom).toBeLessThanOrEqual(844);
      }),
      withPage({ width: 768 }, async (page) => {
        expect(await page.locator('[data-mobile-bar]').isVisible()).toBe(false);
      }),
    ]);
  });

  it.each([390, 1440])('menu link at %ipx leaves the heading below the menu', async (width) => {
    await withPage({ width }, async (page) => {
      if (width < 768) await page.locator('header button').click();
      await page.locator('header nav a[href="#padangos"]').click();
      await page.waitForURL('**/#padangos');
      await settled(page);
      const header = await box(page, 'body > header');
      const heading = await box(page, '#padangos h2');
      expect(header.top).toBeGreaterThanOrEqual(0);
      expect(heading.top).toBeGreaterThanOrEqual(header.bottom);
      expect(heading.bottom).toBeLessThan(844);
      if (width < 768) expect(await page.locator('header nav a').first().isVisible()).toBe(false);
    });
  });

  it('menu floats on white after 80px of scrolling', async () => {
    await withPage({ width: 1440, reducedMotion: true }, async (page) => {
      const background = () => page.locator('body > header').evaluate((header) => getComputedStyle(header).backgroundColor);
      expect(await background()).toBe('rgba(0, 0, 0, 0)');
      await page.evaluate(() => scrollTo(0, 120));
      await expect.poll(background).toBe('rgb(255, 255, 255)');
      expect((await box(page, 'body > header')).top).toBeGreaterThan(0);
    });
  });

  it.each([390, 1440])('language link at %ipx keeps the section', async (width) => {
    await withPage({ width }, async (page) => {
      await page.evaluate(() => document.getElementById('transportas')!.scrollIntoView());
      await settled(page);
      await page.locator('header a[hreflang="en"]').click();
      await page.waitForURL('**/en/#transportas');
      await settled(page);
      const { top } = await box(page, '#transportas');
      expect(top).toBeGreaterThanOrEqual(0);
      expect(top).toBeLessThan(200);
    });
  });

  it('language link goes to the top of the other page from the hero and without JavaScript', async () => {
    await Promise.all(
      [true, false].map((js) =>
        withPage({ width: 1440, js }, async (page) => {
          await page.locator('header a[hreflang="en"]').click();
          await page.waitForURL('**/en/');
        }),
      ),
    );
  });

  it.each(
    [320, 1024].flatMap((width) =>
      ['/', '/en/', '/privatumas/', '/en/privacy/', '/404.html'].map((path) => [width, path] as const),
    ),
  )('nothing is wider than a %ipx window on %s', async (width, path) => {
    await withPage({ width, path }, async (page) => {
      const wide = await page.evaluate(() =>
        [...document.querySelectorAll('body *')]
          .filter((element) => !element.closest('[data-strip] *, [data-map] *')) // scrolls sideways or is cropped on purpose
          .filter((element) => {
            const { right, left, width } = element.getBoundingClientRect();
            return width > 1 && (right > innerWidth + 0.5 || left < -0.5);
          })
          .map((element) => `${element.tagName}.${element.className}`),
      );
      expect(wide).toEqual([]);
      const cut = await page.evaluate(() => {
        const heading = document.querySelector('h1')!;
        return heading.scrollWidth - heading.clientWidth;
      });
      expect(cut).toBeLessThanOrEqual(0);
    });
  });
});
