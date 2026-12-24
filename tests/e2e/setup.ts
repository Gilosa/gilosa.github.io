import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from 'playwright-core';
import { afterAll } from 'vitest';

const DIST = new URL('../../dist/', import.meta.url);

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
};

interface Options {
  width: number;
  /** 844 below 768px, otherwise 900. */
  height?: number;
  path?: string;
  js?: boolean;
  reducedMotion?: boolean;
}

async function start() {
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    const file = fileURLToPath(new URL(`.${pathname}${pathname.endsWith('/') ? 'index.html' : ''}`, DIST));
    try {
      const body = await readFile(file);
      response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  // Port 0: the system picks a free one, so test files can run side by side.
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  return { server, browser, origin: `http://127.0.0.1:${port}` };
}

// One server and one browser per test file, started on first use.
let running: ReturnType<typeof start> | undefined;

afterAll(async () => {
  if (!running) return;
  const { server, browser } = await running;
  await browser.close();
  server.close();
}, 30_000); // closing Chrome can be slow on a busy machine

/** Opens a page of the built site in its own browser context. Requests to other hosts are blocked. */
export async function withPage(options: Options, fn: (page: Page) => Promise<void>): Promise<void> {
  const { width, height = width < 768 ? 844 : 900, path = '/', js = true, reducedMotion = false } = options;
  const { browser, origin } = await (running ??= start());
  const context = await browser.newContext({
    baseURL: origin,
    viewport: { width, height },
    javaScriptEnabled: js,
    reducedMotion: reducedMotion ? 'reduce' : 'no-preference',
  });
  try {
    await context.route((url) => url.origin !== origin, (route) => route.abort());
    const page = await context.newPage();
    await page.goto(path);
    await fn(page);
  } finally {
    await context.close();
  }
}
