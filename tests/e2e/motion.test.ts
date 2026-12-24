import type { Page } from 'playwright-core';
import { describe, it } from 'vitest';
import { withPage } from './setup';

const LIGHTS = '[data-map-light]';

/** Everything that may move but is not in its final state: still faded, shifted or not fully drawn. */
const unfinished = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-reveal], [data-rise], [data-map-route], [data-map-city], [data-map-dots]')]
      .filter((node) => {
        const { opacity, transform, visibility, strokeDashoffset } = getComputedStyle(node);
        return opacity !== '1' || transform !== 'none' || visibility !== 'visible' || parseFloat(strokeDashoffset) !== 0;
      })
      .map((node) => `${node.tagName} ${node.textContent?.trim().slice(0, 30)}`),
  );

/** Faded blocks that are at least partly in the window. */
const fadedInView = () =>
  [...document.querySelectorAll('[data-reveal]')]
    .filter((node) => {
      const { top, bottom } = node.getBoundingClientRect();
      return bottom > 0 && top < innerHeight && getComputedStyle(node).opacity !== '1';
    })
    .map((node) => node.textContent?.trim().slice(0, 30));

/** Scrolls to the end and back to the top the way a visitor does, so that every block has been in view. */
const readThrough = (page: Page) =>
  page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight / 2) {
      scrollTo({ top: y, behavior: 'instant' });
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
  });

/** How far each light has travelled. */
const travelled = (page: Page) =>
  page.locator(LIGHTS).evaluateAll((lights) => lights.map((light) => getComputedStyle(light).strokeDashoffset).join());

const moves = async (page: Page) => {
  const before = await travelled(page);
  await page.waitForTimeout(250);
  return before !== (await travelled(page));
};

const started = (page: Page) => page.locator(LIGHTS).first().waitFor({ state: 'attached' });

describe.concurrent('motion', () => {
  it.for(['/', '/en/'])('%s is complete at once with reduced motion', async (path, { expect }) => {
    await withPage({ width: 1440, path, reducedMotion: true }, async (page) => {
      expect(await page.locator('[data-reveal]').count()).toBeGreaterThan(10);
      expect(await page.locator('[data-rise]').count()).toBeGreaterThan(1);
      expect(await page.locator('[data-map-route]').count()).toBeGreaterThan(3);
      expect(await unfinished(page)).toEqual([]);
      await page.waitForTimeout(800);
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
      expect(await page.locator(LIGHTS).count()).toBe(0);
      const files = await page.evaluate(() => performance.getEntriesByType('resource').map(({ name }) => name));
      expect(files.filter((name) => name.includes('animate'))).toEqual([]);
    });
  });

  it.for(['/', '/en/'])('%s is complete without JavaScript', async (path, { expect }) => {
    await withPage({ width: 390, path, js: false }, async (page) => {
      expect(await page.evaluate(fadedInView)).toEqual([]);
      await expect.poll(() => unfinished(page), { timeout: 5000 }).toEqual([]);
    });
  });

  it('is complete when the animation file does not load', async ({ expect }) => {
    await withPage({ width: 1440 }, async (page) => {
      let blocked = 0;
      await page.route('**/animate*.js', (route) => {
        blocked++;
        return route.abort();
      });
      await page.reload();
      await expect.poll(() => blocked).toBeGreaterThan(0);
      await expect.poll(() => unfinished(page), { timeout: 5000 }).toEqual([]);
    });
  });

  it.for([390, 1440])('ends in the final state at %ipx after reading the page, without errors', async (width, { expect }) => {
    await withPage({ width }, async (page) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
      await page.reload();
      await started(page);
      // Blocks further down wait for their turn; nothing in view is hidden.
      expect(await page.locator('#kontaktai [data-reveal]').first().evaluate((node) => getComputedStyle(node).opacity)).toBe('0');
      expect(await page.evaluate(fadedInView)).toEqual([]);

      await readThrough(page);
      const reveals = async () => (await unfinished(page)).filter((name) => !name.startsWith('path'));
      await expect.poll(reveals, { timeout: 4000 }).toEqual([]);
      expect(errors).toEqual([]);
    });
  });

  it.for([390, 1440])('moves nothing else on the page during the entrance at %ipx', async (width, { expect }) => {
    await withPage({ width }, async (page) => {
      await started(page);
      const shift = await page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            let sum = 0;
            new PerformanceObserver((list) => {
              for (const entry of list.getEntries()) sum += (entry as PerformanceEntry & { value: number }).value;
            }).observe({ type: 'layout-shift', buffered: true });
            setTimeout(() => resolve(sum), 300);
          }),
      );
      // The web font replacing the system font gives about 0.005 on its own.
      expect(shift).toBeLessThan(0.02);
    });
  });

  it('rests while the hero is out of view or the tab is hidden', async ({ expect }) => {
    await withPage({ width: 1440 }, async (page) => {
      await started(page);
      await expect.poll(() => moves(page), { timeout: 5000 }).toBe(true);

      const hide = (hidden: boolean) =>
        page.evaluate((value) => {
          Object.defineProperty(document, 'hidden', { value, configurable: true });
          document.dispatchEvent(new Event('visibilitychange'));
        }, hidden);
      await hide(true);
      expect(await moves(page)).toBe(false);
      await hide(false);
      expect(await moves(page)).toBe(true);

      const jump = (top: number) => page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), top);
      await jump(2500);
      await page.waitForTimeout(100);
      expect(await moves(page)).toBe(false);
      await hide(true);
      await hide(false);
      expect(await moves(page)).toBe(false);
      await jump(0);
      await page.waitForTimeout(100);
      expect(await moves(page)).toBe(true);
    });
  });

  it('never lands on hidden content after a jump', async ({ expect }) => {
    await Promise.all([
      withPage({ width: 1440 }, async (page) => {
        await started(page);
        // Counted in the page, in the first frame after the jump: the time of a busy test machine does not matter.
        const hidden = await page.evaluate(
          () =>
            new Promise<number>((resolve) => {
              const nodes = [...document.querySelectorAll('#kontaktai [data-reveal], #padangos [data-reveal]')];
              const count = () => nodes.filter((node) => getComputedStyle(node).opacity !== '1').length;
              addEventListener('hashchange', () => requestAnimationFrame(() => resolve(count())));
              document.querySelector<HTMLElement>('header nav a[href="#kontaktai"]')!.click();
            }),
        );
        expect(hidden).toBe(0);
      }),
      withPage({ width: 1440, path: '/en/#kontaktai' }, async (page) => {
        await started(page);
        const hidden = await page
          .locator('#kontaktai [data-reveal]')
          .evaluateAll((nodes) => nodes.filter((node) => getComputedStyle(node).opacity !== '1').length);
        expect(hidden).toBe(0);
      }),
    ]);
  });

  it('city rings stay on the ends of their routes while they arrive and pulse', async ({ expect }) => {
    await withPage({ width: 768, height: 1024 }, async (page) => {
      // The clock of the page is ours: every step below is exact.
      await page.clock.install();
      await page.reload();
      await page.clock.pauseAt(Date.now() + 1000);

      /** How far each ring is from the end of its route, in pixels, and how large it is compared with the smallest. */
      const rings = () =>
        page.evaluate(() => {
          const svg = document.querySelector<SVGSVGElement>('[data-map-routes]')!;
          const routes = [...svg.querySelectorAll<SVGPathElement>('[data-map-route]')];
          return [...svg.querySelectorAll('[data-map-city]')].map((city, i) => {
            const end = routes[i]!.getPointAtLength(routes[i]!.getTotalLength()).matrixTransform(svg.getScreenCTM()!);
            const { x, y, width, height } = city.querySelector('circle')!.getBoundingClientRect();
            return { off: Math.hypot(x + width / 2 - end.x, y + height / 2 - end.y), width };
          });
        });
      const furthest = async () => Math.max(...(await rings()).map(({ off }) => off));

      // Past its end an animation is no longer listed by the page, so hold on to them.
      const entrance = await page.evaluateHandle(() => document.getAnimations());
      for (const time of [1600, 1900, 2200, 2700]) {
        await entrance.evaluate((animations, ms) => {
          for (const animation of animations) {
            animation.pause();
            animation.currentTime = ms;
          }
        }, time);
        expect(await furthest(), `arriving, ${time} ms`).toBeLessThan(1);
      }
      await entrance.evaluate((animations) => animations.forEach((animation) => animation.finish()));

      // The font, the import and the end of the entrance need real time; the page clock moves only here.
      await expect
        .poll(async () => {
          await page.clock.runFor(100);
          return page.locator(LIGHTS).count();
        })
        .toBeGreaterThan(3);
      const rest = (await rings()).map(({ width }) => width);
      const pulsed = new Set<number>();
      for (let time = 0; time < 26_000; time += 200) {
        await page.clock.runFor(200);
        const now = await rings();
        now.forEach(({ off, width }, i) => {
          expect(off, `route ${i}, ${time} ms`).toBeLessThan(1);
          if (width > rest[i]! * 1.2) pulsed.add(i);
        });
      }
      expect([...pulsed]).toEqual(expect.arrayContaining([2, 3, 8, 9])); // Berlin, Prague, Paris, Riga
    });
  });

  it.for(
    [
      [320, 568],
      [360, 640],
      [360, 800],
      [390, 664],
      [390, 844],
      [844, 390],
      [1366, 768],
      [1440, 900],
    ].flatMap(([width, height]) => ['/', '/en/'].map((path) => [width!, height!, path] as const)),
  )('at %ix%i %s three or more lights travel, clear of the text and without pops or long gaps', async ([width, height, path], { expect }) => {
    await withPage({ width, height, path }, async (page) => {
      await page.clock.install();
      await page.reload();
      await page.clock.pauseAt(Date.now() + 1000);
      await page.evaluate(() => document.getAnimations().forEach((animation) => animation.finish()));
      await expect
        .poll(async () => {
          await page.clock.runFor(100);
          return page.locator(LIGHTS).count();
        })
        .toBeGreaterThan(0);

      const frame = () =>
        page.evaluate(() => {
          const texts = [...document.querySelectorAll('[data-hero] .line, [data-hero] .lead, [data-hero] .actions a')];
          const boxes = texts.flatMap((text) => {
            const range = document.createRange();
            range.selectNodeContents(text);
            return [...range.getClientRects()];
          });
          const rings = [...document.querySelectorAll<SVGCircleElement>('[data-map-city] circle:first-child')];
          return [...document.querySelectorAll('[data-map-light]')].map((light) => {
            const path = light.querySelector('path')!;
            const { strokeDashoffset, opacity } = getComputedStyle(light);
            const along = -parseFloat(strokeDashoffset) / 100;
            const { x, y } = path.getPointAtLength(along * path.getTotalLength()).matrixTransform(path.getScreenCTM()!);
            const ring = rings.find((circle) =>
              path.getAttribute('d')!.endsWith(` ${circle.getAttribute('cx')} ${circle.getAttribute('cy')}`),
            )!;
            return {
              along,
              length: path.getTotalLength() * path.getScreenCTM()!.a,
              route: path.getAttribute('d'),
              opacity: x > 12 ? Number(opacity) : 0, // left of that the panel cuts it off
              // The box of a line is taller than its letters.
              onText: boxes.some(
                ({ left, right, top, bottom, height }) =>
                  x > left && x < right && y > top + height * 0.12 && y < bottom - height * 0.12,
              ),
              pulse: ring.getBoundingClientRect().width,
            };
          });
        });
      const rest = (await frame()).map(({ pulse }) => pulse);
      let last = await frame();
      const problems: string[] = [];
      // For each light: how bright it gets, how far it goes while it shows and for how long.
      const shown = last.map(() => ({ brightest: 0, distance: 0, time: 0 }));
      let dark = 0;
      let longestDark = 0;
      for (let time = 0; time < 26_000; time += 100) {
        await page.clock.runFor(100);
        const now = await frame();
        now.forEach(({ along, length, opacity, onText, pulse }, i) => {
          const before = last[i]!;
          const light = shown[i]!;
          light.brightest = Math.max(light.brightest, opacity);
          if (opacity > 0.3 && before.opacity > 0.3 && along > before.along) {
            light.distance += (along - before.along) * length;
            light.time += 100;
          }
          if (onText && opacity > 0.02) problems.push(`light ${i} shows on the text at ${time} ms`);
          if (Math.abs(opacity - before.opacity) > 0.45) problems.push(`light ${i} pops at ${time} ms`);
          if (Math.abs(along - before.along) > 0.1 && Math.min(opacity, before.opacity) > 0.02)
            problems.push(`light ${i} jumps at ${time} ms`);
          if (before.pulse <= rest[i]! * 1.02 && pulse > rest[i]! * 1.02 && along < 0.95)
            problems.push(`city of light ${i} pulses early at ${time} ms`);
        });
        dark = now.some(({ opacity }) => opacity > 0.3) ? 0 : dark + 100;
        longestDark = Math.max(longestDark, dark);
        last = now;
      }
      const clear = shown.filter(({ brightest, distance, time }) => brightest > 0.9 && distance > 25 && time > 600);
      expect(problems).toEqual([]);
      expect(clear.length).toBe(shown.length);
      expect(new Set(last.map(({ route }) => route)).size).toBe(shown.length);
      expect(shown.length).toBeGreaterThanOrEqual(3);
      expect(longestDark).toBeLessThanOrEqual(2000);
    });
  });

  it.for(['/', '/en/'])('%s lights keep clear of the headline when they are planned while it still rises', async (path, { expect }) => {
    await withPage({ width: 1024, height: 768, path }, async (page) => {
      await page.clock.install();
      // The headline waits at the start of its rise until the lights are planned.
      await page.addInitScript(() => {
        document.addEventListener('DOMContentLoaded', () => {
          const style = document.createElement('style');
          style.id = 'hold';
          style.textContent = '[data-hero] .line { animation-play-state: paused !important; animation-delay: 0s !important }';
          document.head.append(style);
        });
      });
      await page.reload();
      await page.clock.pauseAt(Date.now() + 1000);
      await expect
        .poll(async () => {
          await page.clock.runFor(100);
          return page.locator(LIGHTS).count();
        })
        .toBeGreaterThan(2);
      const line = page.locator('[data-hero] .line').first();
      expect(await line.evaluate((node) => getComputedStyle(node).transform)).not.toBe('none'); // still on its way
      await page.evaluate(() => {
        document.getElementById('hold')!.remove();
        document.getAnimations().forEach((animation) => animation.finish());
      });
      expect(await line.evaluate((node) => getComputedStyle(node).transform)).toBe('none');

      const nearest = () =>
        page.evaluate(() => {
          const boxes = [...document.querySelectorAll('[data-hero] .line')].flatMap((text) => {
            const range = document.createRange();
            range.selectNodeContents(text);
            return [...range.getClientRects()];
          });
          const gaps = [...document.querySelectorAll('[data-map-light]')].flatMap((light) => {
            const path = light.querySelector('path')!;
            const { strokeDashoffset, opacity } = getComputedStyle(light);
            if (Number(opacity) < 0.05) return []; // too faint to see
            const { x, y } = path
              .getPointAtLength((-parseFloat(strokeDashoffset) / 100) * path.getTotalLength())
              .matrixTransform(path.getScreenCTM()!);
            // The box of a line is taller than its letters.
            return boxes.map(({ left, right, top, bottom, height }) =>
              Math.hypot(Math.max(left - x, 0, x - right), Math.max(top + height * 0.12 - y, 0, y - bottom + height * 0.12)),
            );
          });
          return Math.min(...gaps); // Infinity while no light shows
        });
      let least = Infinity;
      for (let time = 0; time < 24_000; time += 50) {
        await page.clock.runFor(50);
        least = Math.min(least, await nearest());
      }
      expect(least).toBeLessThan(100); // lights were seen
      expect(least).toBeGreaterThanOrEqual(8.5); // 9, less rounding
    });
  });

  it.for(
    [1440, 390].flatMap((width) => ['#kontaktai', 'main > section:last-of-type'].map((target) => [width, target] as const)),
  )('at %ipx everything in view shows soon after a sudden scroll to %s', async ([width, target], { expect }) => {
    await withPage({ width }, async (page) => {
      await started(page);
      await page.locator(target).evaluate((node) => node.scrollIntoView({ behavior: 'instant' }));
      await page.waitForTimeout(1000);
      const faint = await page.evaluate(() =>
        [...document.querySelectorAll('[data-reveal]')]
          .filter((node) => {
            const { top, bottom } = node.getBoundingClientRect();
            return bottom > 0 && top < innerHeight * 0.9 && Number(getComputedStyle(node).opacity) < 0.9;
          })
          .map((node) => node.textContent?.trim().slice(0, 30)),
      );
      expect(faint).toEqual([]);
    });
  });

  it('a menu link still reaches its section when slow images finish on the way', async ({ expect }) => {
    await withPage({ width: 1440 }, async (page) => {
      let release = () => {};
      const slow = new Promise<void>((resolve) => (release = resolve));
      await page.route(/\.(webp|avif|png|jpg)$/, async (route) => {
        await slow;
        await route.continue();
      });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await started(page); // the lights do not wait for the images
      expect(await page.evaluate(() => document.readyState)).not.toBe('complete');
      await page.locator('header nav a[href="#kontaktai"]').click();
      await page.waitForTimeout(120);
      release();
      await page.waitForLoadState('load');
      await expect
        .poll(() => page.locator('#kontaktai').evaluate((node) => Math.abs(node.getBoundingClientRect().top)), { timeout: 4000 })
        .toBeLessThan(200);
    });
  });

  it('prints everything, also in the middle of a reveal', async ({ expect }) => {
    await withPage({ width: 1440 }, async (page) => {
      await started(page);
      const faded = () =>
        page.locator('[data-reveal]').evaluateAll((nodes) => nodes.filter((node) => getComputedStyle(node).opacity !== '1').length);
      await page.locator('#paslaugos').evaluate((node) => node.scrollIntoView({ behavior: 'instant' }));
      await page.waitForTimeout(150);
      expect(await faded()).toBeGreaterThan(0);
      await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
      expect(await faded()).toBe(0);

      await page.emulateMedia({ media: 'print' });
      expect(await page.locator('[data-header]').evaluate((node) => getComputedStyle(node).position)).not.toBe('fixed');
      expect(await page.locator('[data-map]').isVisible()).toBe(false);
      const { right, count } = await page.locator('[data-strip] li').evaluateAll((steps) => ({
        right: Math.max(...steps.map((step) => step.getBoundingClientRect().right)),
        count: steps.length,
      }));
      expect(count).toBeGreaterThan(2);
      expect(right).toBeLessThanOrEqual(1440);
    });
    await withPage({ width: 390 }, async (page) => {
      await page.emulateMedia({ media: 'print' });
      expect(await page.locator('[data-mobile-bar]').isVisible()).toBe(false);
    });
  });

  it.for(['/', '/en/'])('%s prints the service photos and leaves out photos behind words', async (path, { expect }) => {
    await withPage({ width: 1440, path }, async (page) => {
      await started(page);
      const paper = async () => (await page.pdf({ format: 'A4', printBackground: true })).toString('latin1');
      const pictures = (pdf: string) => (pdf.match(/\/Subtype\s*\/Image/g) ?? []).length;
      const all = pictures(await paper());
      await page.addStyleTag({ content: '[data-service] img { visibility: hidden }' });
      expect(all - pictures(await paper())).toBe(4);

      await page.emulateMedia({ media: 'print' });
      expect(await page.locator('#transportas img').isVisible()).toBe(false);
      expect(await page.locator('[data-strip] img').isVisible()).toBe(false);
    });
  });

  it('stops and shows everything when reduced motion is switched on', async ({ expect }) => {
    await withPage({ width: 1440 }, async (page) => {
      await started(page);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect.poll(() => page.locator(LIGHTS).count()).toBe(0);
      expect(await unfinished(page)).toEqual([]);
    });
  });
});
