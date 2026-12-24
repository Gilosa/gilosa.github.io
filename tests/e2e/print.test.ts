import { expect, it } from 'vitest';
import { withPage } from './setup';

interface Heading {
  title: string;
  page: string;
  /** Points from the foot of the page. */
  y: number;
  parent?: string;
  /** Object number of the first heading below this one. */
  first?: string;
}

/** The headings on paper, from the outline Chrome writes into the PDF. */
function headings(pdf: string) {
  const found = new Map<string, Heading>();
  for (const [, id, body] of pdf.matchAll(/(?:^|\n)(\d+) 0 obj\s*<<([\s\S]*?)>>\s*endobj/g)) {
    const dest = /\/Dest \[(\d+) 0 R \/XYZ [\d.-]+ ([\d.-]+)/.exec(body!);
    const title = /\/Title (?:<FEFF([0-9A-F]+)>|\(([^)]*)\))/.exec(body!);
    if (!dest || !title) continue;
    found.set(id!, {
      title: title[2] ?? title[1]!.replace(/.{4}/g, (code) => String.fromCharCode(parseInt(code, 16))),
      page: dest[1]!,
      y: Number(dest[2]),
      parent: /\/Parent (\d+)/.exec(body!)?.[1],
      first: /\/First (\d+)/.exec(body!)?.[1],
    });
  }
  return found;
}

it.each(['A4', 'Letter'].flatMap((format) => ['/', '/en/'].map((path) => [path, format] as const)))(
  '%s on %s paper keeps headings with what they head, and people in one piece',
  async (path, format) => {
    await withPage({ width: 1440, path, reducedMotion: true }, async (page) => {
      const pdf = await page.pdf({ format, printBackground: true, outline: true, tagged: true });
      const found = headings(pdf.toString('latin1'));
      expect(found.size).toBeGreaterThan(20);

      const alone = [...found.values()].filter(({ page: own, parent, first, y }) => {
        // The headline has its own words and buttons below it, not another heading.
        const below = found.has(parent!) && first && found.get(first);
        return (below && below.page !== own) || y < 60;
      });
      expect(alone.map(({ title }) => title).join(" | ")).toBe("");

      await page.emulateMedia({ media: 'print' });
      const whole = await page
        .locator('[data-person]')
        .evaluateAll((cards) => cards.every((card) => getComputedStyle(card).breakInside === 'avoid'));
      expect(whole).toBe(true);
    });
  },
);
