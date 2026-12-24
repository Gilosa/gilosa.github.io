import type { Page } from 'playwright-core';
import { expect, it } from 'vitest';
import { getDict, PATHS, type Lang } from '../../src/i18n';
import { contrastOnPhotos } from './contrast';
import { withPage } from './setup';

const LANGS: Lang[] = ['lt', 'en'];
const strip = (page: Page) => page.locator('#padangos [data-strip]');
const position = (page: Page) => strip(page).evaluate((node) => Math.round(node.scrollLeft));

/** Waits until the strip has stopped moving, then returns where it is. */
async function settled(page: Page): Promise<number> {
  let last = NaN;
  for (;;) {
    const now = await position(page);
    if (now === last) return now;
    last = now;
    await page.waitForTimeout(150);
  }
}

it('never scrolls sideways or cuts anything off', async () => {
  const problems: string[] = [];
  await Promise.all(
    LANGS.flatMap((lang) =>
      [320, 390, 768, 1440].map((width) =>
        withPage({ width, path: PATHS.home[lang] }, async (page) => {
          const found = await page.evaluate(() => {
            const list: string[] = [];
            const view = document.documentElement.clientWidth;
            if (document.documentElement.scrollWidth > view) {
              list.push(`page is ${document.documentElement.scrollWidth}px wide`);
            }
            // Panels hide their overflow, so text can be cut off without the page getting wider.
            for (const node of document.querySelectorAll('main section :is(h2, h3, h4, p, a, address, dt, dd)')) {
              if (node.closest('[data-strip]')) continue;
              const { left, right } = node.getBoundingClientRect();
              if (left < 0 || right > view) list.push(`${node.tagName}: ${node.textContent?.trim().slice(0, 40)}`);
            }
            for (const card of document.querySelectorAll('[data-strip] li, [data-service], [data-person]')) {
              if (card.scrollWidth > card.clientWidth + 1) list.push(`card: ${card.textContent?.trim().slice(0, 40)}`);
            }
            return list;
          });
          problems.push(...found.map((problem) => `${lang} ${width}: ${problem}`));
        }),
      ),
    ),
  );
  expect(problems).toEqual([]);
});

it.each([390, 1440])('moves the strip one card at a time with its buttons at %ipx', async (width) => {
  await withPage({ width, reducedMotion: true }, async (page) => {
    const { prev, next } = getDict('lt').fitting;
    const back = page.getByRole('button', { name: prev });
    const forward = page.getByRole('button', { name: next });
    const step = await strip(page)
      .locator('li')
      .evaluateAll(([a, b]) => Math.round(b!.getBoundingClientRect().left - a!.getBoundingClientRect().left));

    await forward.scrollIntoViewIfNeeded();
    expect(await back.isDisabled()).toBe(true);
    await forward.click();
    expect(Math.abs((await settled(page)) - step)).toBeLessThanOrEqual(2);
    expect(await back.isDisabled()).toBe(false);

    for (let i = 0; i < 3 && (await forward.isEnabled()); i++) {
      await forward.click();
      await settled(page);
    }
    expect(await forward.isDisabled()).toBe(true);
    const end = await strip(page).evaluate((node) => node.scrollWidth - node.clientWidth);
    expect(Math.abs((await position(page)) - end)).toBeLessThanOrEqual(2);

    await back.click();
    expect(await settled(page)).toBeLessThan(end);
  });
});

it.each([1440, 390].flatMap((width) => [0, 100, 200].map((pause) => [width, pause] as const)))(
  'counts both of two quick clicks at %ipx, %i ms apart',
  async (width, pause) => {
    await withPage({ width }, async (page) => {
      const { prev, next } = getDict('lt').fitting;
      const back = page.getByRole('button', { name: prev });
      const forward = page.getByRole('button', { name: next });
      await forward.scrollIntoViewIfNeeded();
      const { step, end } = await strip(page).evaluate((node) => {
        const [a, b] = [...node.querySelectorAll('li')];
        return { step: b!.offsetLeft - a!.offsetLeft, end: node.scrollWidth - node.clientWidth };
      });
      const twice = (button: typeof back) =>
        button.evaluate(async (node, ms) => {
          (node as HTMLElement).click();
          if (ms) await new Promise((resolve) => setTimeout(resolve, ms));
          (node as HTMLElement).click();
        }, pause);
      const near = (left: number) => expect.poll(async () => Math.abs((await position(page)) - left), { timeout: 5000 }).toBeLessThanOrEqual(2);

      await twice(forward);
      const second = Math.min(2 * step, end);
      await near(second);
      expect(await settled(page)).toBeGreaterThanOrEqual(second - 2);
      expect(await back.isDisabled()).toBe(false);
      expect(await forward.isDisabled()).toBe(second === end);

      await twice(back);
      await near(0);
      expect(await settled(page)).toBeLessThanOrEqual(2);
      expect(await back.isDisabled()).toBe(true);
      expect(await forward.isDisabled()).toBe(false);

      // After a visitor's own scroll the buttons go on from there.
      await strip(page).evaluate((node, left) => node.scrollTo({ left, behavior: 'instant' }), step);
      await near(step);
      await page.waitForTimeout(300);
      await back.click();
      await near(0);
    });
  },
);

it('scrolls the strip with the arrow keys', async () => {
  await withPage({ width: 1440, path: '/en/' }, async (page) => {
    await strip(page).focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => document.querySelector('[data-strip]')!.scrollLeft > 0);
    const there = await settled(page);
    await page.keyboard.press('ArrowLeft');
    await page.waitForFunction((from) => document.querySelector('[data-strip]')!.scrollLeft < from, there);
  });
});

it('gives phone and email links in the team a 44px target', async () => {
  await withPage({ width: 390 }, async (page) => {
    const heights = await page
      .locator('[data-person] a')
      .evaluateAll((links) => links.map((link) => link.getBoundingClientRect().height));
    expect(heights).toHaveLength(20);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
  });
});

it('keeps text readable on any photo, even a white one', async () => {
  const problems: string[] = [];
  await Promise.all(
    LANGS.flatMap((lang) =>
      [320, 390, 768, 1100, 1440, 1920].map((width) =>
        withPage({ width, path: PATHS.home[lang], reducedMotion: true }, async (page) => {
          const readings = await contrastOnPhotos(page, true);
          expect(readings.length).toBeGreaterThan(20);
          for (const { text, ratio, needed } of readings) {
            if (ratio < needed) problems.push(`${lang} ${width}: ${ratio.toFixed(2)} of ${needed}, ${text}`);
          }
        }),
      ),
    ),
  );
  expect(problems).toEqual([]);
}, 30_000);

it('counts text that cannot be measured as unreadable', async () => {
  await withPage({ width: 1440, reducedMotion: true }, async (page) => {
    await page.addStyleTag({ content: '#transportas h2 { position: absolute; left: -5000px }' });
    const readings = await contrastOnPhotos(page);
    const title = getDict('lt').transport.title.slice(0, 40);
    expect(readings.find(({ text }) => text === title)!.ratio).toBe(0);
  });
});

it.each([1440, 1920, 2560, 3440])('shows the whole truck at %ipx', async (width) => {
  await withPage({ width, reducedMotion: true }, async (page) => {
    const roof = await page.locator('#transportas .photo').evaluate((node) => {
      const image = node as HTMLImageElement;
      const { width, height } = image.getBoundingClientRect();
      const drawn = Math.max(height, (width * Number(image.getAttribute('height'))) / Number(image.getAttribute('width')));
      const down = parseFloat(getComputedStyle(image).objectPosition.split(' ')[1]!) / 100;
      return drawn * 0.19 - (drawn - height) * down; // the roof is 19% down the photo
    });
    expect(roof).toBeGreaterThan(10);
  });
});

it('lines up the titles of cards in a row', async () => {
  const uneven: string[] = [];
  await Promise.all(
    LANGS.flatMap((lang) =>
      [1100, 1280, 1440, 1920].map((width) =>
        withPage({ width, path: PATHS.home[lang], reducedMotion: true }, async (page) => {
          for (const cards of ['[data-service] h3', '[data-strip] h3']) {
            const tops = await page
              .locator(cards)
              .evaluateAll((titles) => titles.map((title) => Math.round(title.getBoundingClientRect().top)));
            if (new Set(tops).size !== 1) uneven.push(`${lang} ${width} ${cards}: ${tops.join(', ')}`);
          }
        }),
      ),
    ),
  );
  expect(uneven).toEqual([]);
});

it('shows the strip buttons only when the script runs', async () => {
  const visible = (js: boolean) =>
    new Promise<boolean[]>((resolve, reject) => {
      withPage({ width: 1440, js }, async (page) => {
        const buttons = page.locator('#padangos button');
        expect(await buttons.count()).toBe(2);
        resolve(await Promise.all([buttons.nth(0).isVisible(), buttons.nth(1).isVisible()]));
      }).catch(reject);
    });
  expect(await Promise.all([visible(false), visible(true)])).toEqual([
    [false, false],
    [true, true],
  ]);
  // Blocked or broken script: scripting is on, but strip.ts never runs.
  await withPage({ width: 1440 }, async (page) => {
    await page.route('**/*.js', (route) => route.abort());
    const html = (await (await page.request.get('/')).text()).replace(/<script[\s\S]*?<\/script>/g, '');
    await page.setContent(html);
    expect(await page.locator('#padangos button').evaluateAll((all) => all.map((one) => one.checkVisibility({ visibilityProperty: true })))).toEqual([
      false,
      false,
    ]);
  });
});

it('gives every link outside the team a 44px target too, even inside a sentence', async () => {
  await withPage({ width: 390 }, async (page) => {
    const small = await page
      .locator('main section:not(#kontaktai) a')
      .evaluateAll((links) =>
        links
          .map((link) => [link.textContent?.trim(), link.getBoundingClientRect().height] as const)
          .filter(([, height]) => height < 44),
      );
    expect(small).toEqual([]);
  });
});
