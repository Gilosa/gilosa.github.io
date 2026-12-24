// Lighthouse on a simulated phone, for the built site in dist/. Run `npm run build` first, and close heavy programs:
// a busy computer lowers the performance score. Each page is measured three times and the median counts.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import lighthouse from 'lighthouse';
import { chromium } from 'playwright-core';

const PAGES = ['/', '/en/'];
const RUNS = 3;
const LEAST = { performance: 90, accessibility: 95 };

const DIST = new URL('../dist/', import.meta.url);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
};

// Text goes out compressed, as web hosts send it.
const server = createServer(async ({ url }, response) => {
  const { pathname } = new URL(url, 'http://localhost');
  const file = fileURLToPath(new URL(`.${pathname}${pathname.endsWith('/') ? 'index.html' : ''}`, DIST));
  const type = TYPES[extname(file)] ?? 'application/octet-stream';
  try {
    const body = await readFile(file);
    const text = /text|xml/.test(type);
    response.writeHead(200, { 'content-type': type, ...(text && { 'content-encoding': 'gzip' }) }).end(text ? gzipSync(body) : body);
  } catch {
    response.writeHead(404).end();
  }
});
const listen = (it) => new Promise((resolve) => it.listen(0, '127.0.0.1', () => resolve(it.address().port)));
const origin = `http://127.0.0.1:${await listen(server)}`;

// A free port for Chrome.
const probe = createServer();
const port = await listen(probe);
await new Promise((resolve) => probe.close(resolve));

const median = (numbers) => numbers.toSorted((a, b) => a - b)[Math.floor(numbers.length / 2)];
const browser = await chromium.launch({ channel: 'chrome', args: [`--remote-debugging-port=${port}`] });
let failed = false;
try {
  for (const page of PAGES) {
    const runs = [];
    for (let run = 1; run <= RUNS; run++) {
      const { lhr } = await lighthouse(origin + page, { port, logLevel: 'error' });
      if (lhr.runtimeError) throw new Error(lhr.runtimeError.message);
      const scores = Object.fromEntries(Object.values(lhr.categories).map(({ id, score }) => [id, Math.round(score * 100)]));
      const times = ['first-contentful-paint', 'largest-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift', 'speed-index'];
      console.log(page, `run ${run}`, JSON.stringify(scores), times.map((id) => `${id} ${lhr.audits[id].displayValue}`).join(', '));
      if (run === RUNS) {
        const lost = Object.values(lhr.audits).filter(({ score, scoreDisplayMode }) => score !== null && score < 0.9 && scoreDisplayMode !== 'informative');
        console.log(`${page} could be better: ${lost.map(({ id }) => id).join(', ') || 'nothing'}`);
      }
      runs.push(scores);
    }
    for (const [category, least] of Object.entries(LEAST)) {
      const score = median(runs.map((scores) => scores[category]));
      const ok = score >= least;
      failed ||= !ok;
      console.log(`${page} median ${category}: ${score} (at least ${least}) ${ok ? 'ok' : 'TOO LOW'}`);
    }
  }
} finally {
  await browser.close();
  server.close();
}
process.exitCode = failed ? 1 : 0;
