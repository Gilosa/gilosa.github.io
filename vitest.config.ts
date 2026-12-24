/// <reference types="vitest/config" />
import { getViteConfig } from 'astro/config';

// Astro's own Vite setup, so tests import images the way pages do.
export default getViteConfig({
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
