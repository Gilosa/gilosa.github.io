import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

export default defineConfig({
  // The prototype is built with SITE_URL set, see .github/workflows/deploy.yml.
  site: process.env.SITE_URL ?? 'https://vilktukas.lt',
  trailingSlash: 'always',
  integrations: [
    sitemap({ i18n: { defaultLocale: 'lt', locales: { lt: 'lt', en: 'en' } } }),
  ],
});
