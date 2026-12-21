import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: ['Mediapartners-Google', 'AdsBot-Google', 'Google-Display-Ads-Bot'],
        allow: '/',
        disallow: ['/admin/'],
      },
      {
        userAgent: '*',
        allow: ['/', '/api/series', '/api/search', '/api/thumbnail/', '/llms.txt'],
        disallow: ['/admin/'],
      },
      {
        userAgent: ['OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'PerplexityBot', 'Google-Extended'],
        allow: ['/', '/watch/', '/bo-phim/', '/muc-luc', '/the-loai/', '/llms.txt', '/sitemap.xml', '/priority-sitemap.xml', '/video-sitemap.xml', '/feed.xml'],
        disallow: ['/admin/'],
      },
    ],
    sitemap: [
      'https://daodaoreview.com/priority-sitemap.xml',
      'https://daodaoreview.com/sitemap.xml',
      'https://daodaoreview.com/video-sitemap.xml',
      'https://daodaoreview.com/feed.xml',
    ],
  };
}
