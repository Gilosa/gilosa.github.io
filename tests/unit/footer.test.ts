import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { parse } from 'node-html-parser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { photos, type Photo, type PhotoId } from '../../src/data/photos';
import { getDict } from '../../src/i18n';

/** The footer as it would be if only these photos were stock photos. */
async function footer(credited: PhotoId[]) {
  vi.resetModules();
  const changed = Object.entries(photos).map(([id, photo]) => [
    id,
    { ...photo, credit: credited.includes(id as PhotoId) ? photo.credit : undefined } satisfies Photo,
  ]);
  vi.doMock('../../src/data/photos', () => ({ photos: Object.fromEntries(changed) }));
  const { default: Footer } = await import('../../src/components/Footer.astro');
  const container = await AstroContainer.create();
  return parse(await container.renderToString(Footer, { props: { lang: 'lt' } }));
}

afterEach(() => vi.doUnmock('../../src/data/photos'));

describe('photo credits in the footer', () => {
  const { photoNote } = getDict('lt').footer;

  it("leaves out the company's own photos", async () => {
    const html = await footer(['road', 'tarp']);
    const items = html.querySelectorAll('[data-credits] li').map((item) => item.text);
    expect(items).toHaveLength(2);
    expect(items.join()).toContain(photos.road.alt.lt);
    expect(items.join()).toContain(photos.tarp.alt.lt);
    expect(html.text).toContain(photoNote);
  });

  it('has no credits and no note when every photo is their own', async () => {
    const html = await footer([]);
    expect(html.querySelector('[data-credits]')).toBeNull();
    expect(html.text).not.toContain(photoNote);
    expect(html.querySelector('[data-eu]')).not.toBeNull();
  });
});
