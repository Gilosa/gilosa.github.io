// Draws public/og.jpg, the picture shown when someone shares a link to the site.
// Run `npm run og` after changing meta.title in src/i18n/lt.ts. Needs Google Chrome.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import lt from '../src/i18n/lt.ts';

const root = new URL('../', import.meta.url);
const data = async (path, type) => `data:${type};base64,${(await readFile(new URL(path, root))).toString('base64')}`;
const font = (subset) =>
  data(`node_modules/@fontsource-variable/red-hat-display/files/red-hat-display-${subset}-wght-normal.woff2`, 'font/woff2');

const html = `<!doctype html><html lang="lt"><meta charset="utf-8"><style>
  @font-face { font-family: Display; font-weight: 300 900; src: url(${await font('latin')}); }
  @font-face { font-family: Display; font-weight: 300 900; src: url(${await font('latin-ext')}); unicode-range: U+0100-02FF; }
  body { display: flex; flex-direction: column; justify-content: space-between; box-sizing: border-box; width: 1200px;
    height: 630px; margin: 0; padding: 64px 72px 56px; background: #141815; }
  img { align-self: start; width: 488px; height: 251px; border-radius: 28px; object-fit: cover; object-position: top; background: #fff; }
  p { max-width: 980px; margin: 0; color: #fff; font: 700 64px/1.12 Display; letter-spacing: -0.03em; text-wrap: balance; }
</style><img src="${await data('src/assets/logo.png', 'image/png')}"><p></p></html>`;

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.locator('p').evaluate((node, title) => (node.textContent = title), lt.meta.title);
await page.evaluate(() => Promise.all([document.fonts.ready, document.images[0].decode()]));
await page.screenshot({ path: fileURLToPath(new URL('public/og.jpg', root)), type: 'jpeg', quality: 88 });
await browser.close();
