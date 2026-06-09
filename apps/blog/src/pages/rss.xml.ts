import rss from '@astrojs/rss'
import { getCollection } from 'astro:content'
import type { APIContext } from 'astro'

export async function GET(context: APIContext) {
  if (!context.site) throw new Error('astro.config.mjs must set `site`')
  const posts = await getCollection('posts', ({ data }) => !data.draft)
  return rss({
    title: 'WriteBuddy Blog — IELTS Writing Tips',
    description: 'Hướng dẫn IELTS Writing cho người Việt',
    site: context.site,
    items: posts
      .sort((a, b) => b.data.publishedAt.valueOf() - a.data.publishedAt.valueOf())
      .map(post => ({
        title: post.data.title,
        pubDate: post.data.publishedAt,
        description: post.data.description,
        link: `/${post.id}/`,
      })),
    customData: `
  <language>vi</language>
  <copyright>© ${new Date().getFullYear()} WriteBuddy</copyright>
  <ttl>60</ttl>
  <image>
    <url>https://blog.writebuddy.io.vn/favicon.svg</url>
    <title>WriteBuddy Blog</title>
    <link>https://blog.writebuddy.io.vn</link>
  </image>
`,
  })
}
