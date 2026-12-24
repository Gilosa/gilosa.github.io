import type { Page } from 'playwright-core';
import sharp from 'sharp';

export interface Reading {
  text: string;
  ratio: number;
  needed: number;
}

const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

/**
 * The lowest contrast of each piece of text on photos, measured on the drawn page with the text hidden.
 * `white` swaps every photo for a plain white one, the hardest case for white text.
 */
export async function contrastOnPhotos(page: Page, white = false): Promise<Reading[]> {
  // Fixed bars would cover the text. The hero depends on the window height, which screenshots change.
  await page.addStyleTag({ content: 'header, [data-mobile-bar], [data-hero], [data-closing] { display: none !important }' });
  const texts = await page.evaluate(async (white) => {
    const images = [...document.querySelectorAll('main img')] as HTMLImageElement[];
    for (const image of images) {
      image.loading = 'eager';
      if (!white) continue;
      image.removeAttribute('srcset');
      const canvas = Object.assign(document.createElement('canvas'), { width: 40, height: 40 });
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#fff';
      context.fillRect(0, 0, 40, 40);
      image.src = canvas.toDataURL();
    }
    await Promise.all(images.map((image) => image.decode()));
    await document.fonts.ready;

    const list: { text: string; large: boolean; color: number[]; box: number[] }[] = [];
    for (const block of document.querySelectorAll('#transportas, [data-service], [data-strip] li:has(img)')) {
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const parent = node.parentElement!;
        if (!node.textContent?.trim() || parent.closest('.btn-accent, .sr')) continue;
        const style = getComputedStyle(parent);
        const size = parseFloat(style.fontSize);
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const { left, top, width, height } of range.getClientRects()) {
          if (width < 2) continue;
          list.push({
            text: node.textContent.trim().slice(0, 40),
            large: size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700),
            color: style.color.match(/[\d.]+/g)!.map(Number),
            // Without the empty strips above and below the letters.
            box: [left + scrollX, top + scrollY + height * 0.14, width, height * 0.74],
          });
        }
      }
    }
    return list;
  }, white);

  await page.addStyleTag({ content: '* { color: transparent !important; transition: none !important }' });
  const { data, info } = await sharp(await page.screenshot({ fullPage: true }))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  return texts.map(({ text, large, color, box }) => {
    const [left, top, width, height] = box.map(Math.round) as [number, number, number, number];
    const alpha = color[3] ?? 1;
    let ratio = Infinity;
    for (let y = top; y < Math.min(top + height, info.height); y++) {
      for (let x = Math.max(left, 0); x < Math.min(left + width, info.width); x++) {
        const at = (y * info.width + x) * 3;
        const back = [data[at]!, data[at + 1]!, data[at + 2]!];
        const front = back.map((value, i) => value * (1 - alpha) + color[i]! * alpha);
        const [a, b] = [luminance(front), luminance(back)];
        ratio = Math.min(ratio, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
      }
    }
    // Nothing measured: the text lies outside the picture. That must not pass.
    return { text, ratio: ratio === Infinity ? 0 : ratio, needed: large ? 3 : 4.5 };
  });
}
