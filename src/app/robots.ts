import { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/api/series', '/api/thumbnail/', '/llms.txt'],
        disallow: ['/admin/'], // Chỉ chặn trang quản trị, mở /api/series & /api/thumbnail/ cho Googlebot & Bingbot render dữ liệu & ảnh bìa
      },
      {
        userAgent: ['OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'PerplexityBot', 'Google-Extended'],
        allow: ['/', '/watch/', '/llms.txt', '/sitemap.xml', '/video-sitemap.xml'],
        disallow: ['/admin/'],
      },
    ],
    sitemap: [
      'https://daodaoreview.com/sitemap.xml',
      'https://daodaoreview.com/video-sitemap.xml',
    ],
  }
}
