// These packages' documentation, arranged by Kanon from a passing run:
//   KANON_PAGES=1 bun run vitest run --config tests/vitest.config.mts
//   bunx vitepress build
import { defineConfig } from 'vitepress';
import { kanon } from '@kanon/vitepress';

export default defineConfig(
  await kanon({
    title: 'Kanon for TypeScript',
    description: "Documentation that can't drift from the code, for TypeScript projects.",
    base: '/kanon-ts/',
    cleanUrls: true,
    sitemap: { hostname: 'https://mde-pach.github.io/kanon-ts/' },
    lastUpdated: false,
    themeConfig: {
      socialLinks: [{ icon: 'github', link: 'https://github.com/mde-pach/kanon-ts' }],
      footer: { message: 'Built by Kanon from a passing run.' },
    },
  }),
);
