// @ts-check
import { defineConfig } from 'astro/config'
import mdx from '@astrojs/mdx'
import sitemap from '@astrojs/sitemap'
import tailwindcss from '@tailwindcss/vite'

// https://astro.build/config
export default defineConfig({
  site: 'https://blog.writebuddy.io.vn',
  integrations: [mdx(), sitemap({ changefreq: 'weekly', priority: 0.7, lastmod: new Date() })],
  output: 'static',
  vite: {
    plugins: [tailwindcss()],
  },
})
