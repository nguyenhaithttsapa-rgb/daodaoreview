import HomePageClient from './HomePageClient';
import Link from 'next/link';
import { getAllSeries } from '@/lib/store';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';

// Bật bộ nhớ đệm 60 giây để máy chủ phản hồi trong chớp mắt
export const revalidate = 60;

export default async function Home() {
  const homeJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': 'https://daodaoreview.com/#website',
        url: 'https://daodaoreview.com/',
        name: 'Dao Dao Review',
        alternateName: 'Đao Đao Review Anime 3D',
        description: 'Trang tổng hợp video review, tóm tắt hoạt hình 3D tu tiên, huyền huyễn, anime và phim ngắn trọn bộ chất lượng cao không quảng cáo.',
        inLanguage: 'vi-VN',
        potentialAction: {
          '@type': 'SearchAction',
          target: 'https://daodaoreview.com/?q={search_term_string}',
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'Organization',
        '@id': 'https://daodaoreview.com/#organization',
        name: 'Dao Dao Review',
        url: 'https://daodaoreview.com/',
        logo: {
          '@type': 'ImageObject',
          url: 'https://daodaoreview.com/avatar.jpg',
        },
      },
    ],
  };

  let initialSeries: any[] = [];
  let seoLinks: { slug: string; title: string }[] = [];

  try {
    const all = getAllSeries();

    // Tối ưu kích thước HTML trang chủ (< 250KB thay vì 2.8MB) để vượt giới hạn 2MB của Bingbot & Googlebot:
    // SSR 48 bộ phim mới nhất cho lần tải đầu tiên, phần còn lại tự động nạp ngầm qua /api/series?compact=1
    initialSeries = all.slice(0, 48).map((s: any) => ({
      id: s.id,
      slug: s.slug,
      title: s.title,
      description: s.description ? s.description.slice(0, 120) : '',
      thumbnail: getSafeThumbnail(s.thumbnail || s.coverImage, s.id || s.title),
      channelName: s.channelName,
      categories: s.categories || [],
      genres: s.genres || [],
      totalEpisodes: s.totalEpisodes || s.episodes?.length || 1,
      totalViews: s.totalViews || 0,
      updatedAt: s.updatedAt,
      episodes: (s.episodes || []).slice(0, 1).map((ep: any) => ({
        id: ep.id,
        title: ep.title,
        partNumber: ep.partNumber,
        aspectRatio: ep.aspectRatio,
        duration: ep.duration,
        viewsCount: ep.viewsCount,
        platform: ep.platform,
        originalUrl: ep.originalUrl,
        embedUrl: ep.embedUrl,
        thumbnail: getSafeThumbnail(ep.thumbnail, ep.id || ep.title)
      }))
    }));

    // Danh sách liên kết nội bộ giúp Bingbot/Googlebot khám phá nhanh các trang /watch/[slug]
    seoLinks = all.slice(0, 300).map((s: any) => ({
      slug: s.slug,
      title: (s.title || '').slice(0, 90)
    }));
  } catch (err) {
    console.error('Failed to read db:', err);
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homeJsonLd) }}
      />
      <h1 className="sr-only">Đao Đao Review Anime 3D - Tóm Tắt & Phân Tích Hoạt Hình Tiên Hiệp Trung Quốc</h1>
      <HomePageClient initialSeries={initialSeries} />
      <nav aria-label="Danh mục phim mới cập nhật" className="sr-only">
        <ul>
          {seoLinks.map((item) => (
            <li key={item.slug}>
              <Link href={`/watch/${item.slug}`}>{item.title}</Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
