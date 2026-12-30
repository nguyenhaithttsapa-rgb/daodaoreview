import HomePageClient from './HomePageClient';
import Link from 'next/link';
import { getHomeDataAsync } from '@/lib/r2Store';
import { CATEGORY_HUBS } from '@/lib/hubConfig';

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
        description:
          'Chuyên trang review, tóm tắt cốt truyện và phân tích chuyên sâu hoạt hình 3D tu tiên, huyền huyễn, anime và phim ngắn đặc sắc.',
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
  let totalCatalogCount = 0;
  let initialShortEpisodes: any[] = [];
  let featuredHubs: any[] = [];

  try {
    const homeData = await getHomeDataAsync();
    initialSeries = homeData.initialSeries || [];
    seoLinks = homeData.seoLinks || [];
    totalCatalogCount = homeData.totalCatalogCount || initialSeries.length;
    initialShortEpisodes = homeData.initialShortEpisodes || [];
    featuredHubs = homeData.featuredHubs || [];
  } catch (err) {
    console.error('Failed to read db:', err);
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homeJsonLd) }}
      />
      <h1 className="sr-only">
        Đao Đao Review Anime 3D - Tóm Tắt &amp; Phân Tích Hoạt Hình Tiên Hiệp Trung Quốc
      </h1>
      <HomePageClient
        initialSeries={initialSeries}
        totalCatalogCount={totalCatalogCount}
        initialShortEpisodes={initialShortEpisodes}
        featuredHubs={featuredHubs}
      />
      <nav aria-label="Danh mục chuyên mục và phim mới cập nhật" className="sr-only">
        <ul>
          <li>
            <Link href="/bang-xep-hang">Bảng Xếp Hạng Phim Hoạt Hình 3D &amp; Phim AI Hot Nhất 2026</Link>
          </li>
          <li>
            <Link href="/bo-phim">Tổng Hợp Hệ Liệt Phim Dài Kỳ Trọn Bộ</Link>
          </li>
          <li>
            <Link href="/muc-luc">Mục Lục Toàn Bộ Kho Phim &amp; Bài Phân Tích Chuyên Sâu</Link>
          </li>
          {CATEGORY_HUBS.map((cat) => (
            <li key={cat.slug}>
              <Link href={`/the-loai/${cat.slug}`}>{cat.seoTitle}</Link>
            </li>
          ))}
          {featuredHubs.map((hub: any) => (
            <li key={hub.hubSlug}>
              <Link href={`/bo-phim/${hub.hubSlug}`}>Trọn Bộ {hub.title}</Link>
            </li>
          ))}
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
