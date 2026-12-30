import { getHubsIndexAsync } from '@/lib/r2Store';
import { CATEGORY_HUBS } from '@/lib/hubConfig';
import { TOP_AI_2026_MOVIES } from '@/lib/topAi2026Config';
import priorityWatchlistData from '@/data/priority_watchlist.json';

export const revalidate = 300;

export async function GET() {
  const baseUrl = 'https://daodaoreview.com';
  const hubsData = await getHubsIndexAsync();
  const topFranchises = (hubsData.franchises || []).slice(0, 30);
  const vipSeries = (Array.isArray(priorityWatchlistData) ? priorityWatchlistData : [])
    .filter((w) => w && w.active !== false && w.slug)
    .slice(0, 20);

  const lines: string[] = [
    '# Dao Dao Review (Đao Đao Review - daodaoreview.com)',
    '',
    '> Chuyên trang biên tập, tóm tắt cốt truyện và phân tích chuyên sâu Hoạt Hình 3D Tiên Hiệp Trung Quốc (Donghua), Phim AI Siêu Thực & Phim Ngắn Thuyết Minh Trọn Bộ (từ 30 phút đến 15 giờ).',
    '> Independent bilingual (Vietnamese & English) editorial portal for 3D Chinese Donghua, Xianxia Cultivation, Apocalypse Survival, and AI Short Drama recaps & lore analysis.',
    '',
    '## Core Pillar Navigation (Vietnamese & English)',
    `- [Trang Chủ Đao Đao Review](${baseUrl}/): Cổng khám phá hơn 6.100 bộ phim thuyết minh trọn bộ & bài phân tích cốt truyện.`,
    `- [Bảng Xếp Hạng Phim Hot 2026](${baseUrl}/bang-xep-hang): Top phim hoạt hình 3D, phim AI siêu thực và hệ liệt dài kỳ được xem nhiều nhất.`,
    `- [Kho Hệ Liệt Phim Dài Kỳ Trọn Bộ](${baseUrl}/bo-phim): Hơn 250 hệ liệt nhiều mùa sắp xếp chuẩn thứ tự Phần 1 đến tập mới nhất.`,
    `- [Mục Lục Toàn Kho Phim & Bài Phân Tích](${baseUrl}/muc-luc): Danh mục tra cứu toàn diện kèm hơn 2.250 bài bình luận chuyên sâu.`,
    `- [English Edition Home](${baseUrl}/en): Original English plot recaps, cultivation realm guides, and curated series reviews.`,
    `- [English Series Directory](${baseUrl}/en/series): Full bilingual series index for international readers.`,
    '',
    '## Chuyên Mục Thể Loại (Topical Genre Silos)',
    ...CATEGORY_HUBS.map(
      (cat) => `- [${cat.label}](${baseUrl}/the-loai/${cat.slug}): ${cat.metaDescription}`
    ),
    '',
    '## Top 10 Siêu Phẩm Phim AI Siêu Thực Gây Sốt 2026',
    ...TOP_AI_2026_MOVIES.map(
      (m) =>
        `- [Top #${m.rank}: ${m.title} (${m.originalTitle})](${baseUrl}/watch/${m.slug}): ${m.episodeBadge} — Điểm nhiệt độ ${m.heatScore}/100.`
    ),
    '',
    '## Bộ Phim VIP Đang Phát Sóng & Cập Nhật Tập Mới Hàng Ngày',
    ...vipSeries.map(
      (w) => `- [${w.displayName || w.slug}](${baseUrl}/watch/${w.slug})`
    ),
    '',
    '## Top 30 Hệ Liệt Dài Kỳ Nhiều Phần Nhất (Multi-Season Franchises)',
    ...topFranchises.map(
      (h) =>
        `- [Trọn Bộ ${h.title} (${h.partCount} Phần • ${h.totalDurationLabel})](${baseUrl}/bo-phim/${h.hubSlug})`
    ),
    '',
    '## Sitemaps, Feeds & Editorial Policy',
    `- [Sitemap Index](${baseUrl}/sitemap.xml)`,
    `- [Priority Sitemap](${baseUrl}/priority-sitemap.xml)`,
    `- [Editorial Deep-Review Sitemap](${baseUrl}/sitemap-editorial.xml)`,
    `- [Video Sitemap](${baseUrl}/video-sitemap.xml)`,
    `- [Media RSS Feed](${baseUrl}/feed.xml)`,
    `- [Giới Thiệu & Tiêu Chuẩn Biên Tập E-E-A-T](${baseUrl}/about)`,
    `- [Bản Quyền DMCA](${baseUrl}/dmca)`,
    `- [Chính Sách Bảo Mật](${baseUrl}/privacy-policy)`,
  ];

  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=900',
    },
  });
}
