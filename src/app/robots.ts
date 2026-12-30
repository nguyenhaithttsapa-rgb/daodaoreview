import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: ['Mediapartners-Google', 'AdsBot-Google', 'Google-Display-Ads-Bot'],
        allow: '/',
        disallow: ['/admin'],
      },
      {
        userAgent: '*',
        allow: ['/', '/api/thumbnail/', '/llms.txt'],
        disallow: [
          '/admin',
          '/api/bot-control',
          '/api/batch-import',
          '/api/cleaner-bot',
          '/api/delete-series',
          '/api/delete-episode',
          '/api/approve-reels',
          '/api/reel-crawler',
          '/api/auto-search-crawl',
        ],
      },
      {
        userAgent: [
          'OAI-SearchBot',
          'ChatGPT-User',
          'GPTBot',
          'PerplexityBot',
          'ClaudeBot',
          'Google-Extended',
        ],
        allow: [
          '/',
          '/bang-xep-hang',
          '/watch/',
          '/bo-phim/',
          '/muc-luc',
          '/the-loai/',
          '/en',
          '/llms.txt',
          '/sitemap.xml',
          '/priority-sitemap.xml',
          '/sitemap-editorial.xml',
          '/video-sitemap.xml',
          '/feed.xml',
        ],
        disallow: ['/admin'],
      },
    ],
    sitemap: [
      'https://daodaoreview.com/sitemap.xml',
      'https://daodaoreview.com/priority-sitemap.xml',
      'https://daodaoreview.com/sitemap-editorial.xml',
      'https://daodaoreview.com/video-sitemap.xml',
      'https://daodaoreview.com/feed.xml',
    ],
  };
}
