import HomePageClient from './HomePageClient';
import Link from 'next/link';
import { getHomeDataAsync } from '@/lib/r2Store';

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
    const homeData = await getHomeDataAsync();
    initialSeries = homeData.initialSeries || [];
    seoLinks = homeData.seoLinks || [];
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
