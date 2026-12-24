import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { photos } from '../../src/data/photos';

const IDS = ['tyres', 'repair', 'tarp', 'reloading', 'road', 'wheel'];

describe('photos', () => {
  it('has exactly the six subjects', () => {
    expect(Object.keys(photos).sort()).toEqual([...IDS].sort());
  });

  describe.each(Object.entries(photos))('%s', (id, photo) => {
    it('has alt text in both languages', () => {
      for (const alt of [photo.alt.lt, photo.alt.en]) {
        expect(alt.trim()).not.toBe('');
        if (photo.credit) expect(alt, 'a stock photo is not ours').not.toMatch(/vilktuk|mūsų|\bour\b/i);
      }
    });

    // The company's own photos have no credit.
    it.runIf(photo.credit)('is credited', () => {
      expect(photo.credit!.author.trim()).not.toBe('');
      expect(photo.credit!.source).toMatch(/^https:\/\//);
      expect(photo.credit!.licence.trim()).not.toBe('');
    });

    it.runIf(photo.credit)('links to its licence', () => {
      const { licence, licenceUrl } = photo.credit!;
      expect(licenceUrl).toMatch(/^https:\/\//);
      const [, kind, version] = /^CC( BY|0) (\d\.\d)$/.exec(licence) ?? [];
      const path = kind === '0' ? 'publicdomain/zero' : 'licenses/by';
      expect(licenceUrl).toBe(`https://creativecommons.org/${path}/${version}/`);
    });

    it('is large enough and light enough', async () => {
      const file = fileURLToPath(new URL(`../../src/assets/photos/${id}.jpg`, import.meta.url));
      const { width, height } = await sharp(file).metadata();
      expect(Math.max(width, height)).toBeGreaterThanOrEqual(1600);
      expect(statSync(file).size).toBeLessThan(600 * 1024);
      // The page renders the same file that was checked here.
      expect(photo.src).toMatchObject({ width, height });
    });
  });
});
