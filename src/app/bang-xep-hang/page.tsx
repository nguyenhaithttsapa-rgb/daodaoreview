import { Metadata } from 'next';
import Link from 'next/link';
import {
  Award,
  BookOpen,
  ChevronRight,
  Clock,
  Flame,
  Layers,
  Play,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { getHomeDataAsync, getHubsIndexAsync } from '@/lib/r2Store';
import { CATEGORY_HUBS } from '@/lib/hubConfig';
import { TOP_AI_2026_MOVIES } from '@/lib/topAi2026Config';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import { formatCleanHeadline } from '@/lib/titleFormatter';
import priorityWatchlistData from '@/data/priority_watchlist.json';

export const revalidate = 180;

export const metadata: Metadata = {
  title: 'Bảng Xếp Hạng Phim Hoạt Hình 3D & Phim AI Hot 2026 | Đao Đao',
  description:
    'Bảng xếp hạng Top phim hoạt hình 3D Trung Quốc (Donghua), tiên hiệp tu tiên, phim ngắn AI siêu thực và hệ liệt dài kỳ trọn bộ được xem nhiều nhất năm 2026.',
  alternates: {
    canonical: 'https://daodaoreview.com/bang-xep-hang',
  },
  openGraph: {
    title: 'Bảng Xếp Hạng Phim Hoạt Hình 3D & Phim AI Hot Nhất 2026 | Đao Đao Review',
    description:
      'Tổng hợp Top 10 siêu phẩm phim AI siêu thực, 20 bộ phim VIP đang phát sóng và 24 hệ liệt hoạt hình 3D tu tiên đồ sộ nhất.',
    url: 'https://daodaoreview.com/bang-xep-hang',
    siteName: 'Dao Dao Review',
    images: [{ url: 'https://daodaoreview.com/og-image.jpg', width: 1200, height: 630 }],
    locale: 'vi_VN',
    type: 'website',
  },
};

export default async function RankingPillarPage() {
  const [homeData, hubsData] = await Promise.all([getHomeDataAsync(), getHubsIndexAsync()]);
  const initialSeries = homeData.initialSeries || [];
  const seriesBySlug = new Map<string, any>();
  for (const s of initialSeries) {
    if (s?.slug) seriesBySlug.set(s.slug, s);
  }

  const vipSeries = (Array.isArray(priorityWatchlistData) ? priorityWatchlistData : [])
    .filter((w) => w && w.active !== false && w.slug)
    .slice(0, 20);

  const topFranchises = (hubsData.franchises || []).slice(0, 24);

  const schemaGraph = [
    {
      '@type': 'CollectionPage',
      name: 'Bảng Xếp Hạng Top Phim Hoạt Hình 3D, Tiên Hiệp & Phim AI Hot Nhất 2026',
      description:
        'Bảng xếp hạng cập nhật hàng ngày các bộ phim hoạt hình 3D tu tiên Trung Quốc, phim ngắn AI người thật và hệ liệt trọn bộ được khán giả yêu thích nhất.',
      url: 'https://daodaoreview.com/bang-xep-hang',
      inLanguage: 'vi-VN',
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: TOP_AI_2026_MOVIES.length + topFranchises.length,
        itemListElement: [
          ...TOP_AI_2026_MOVIES.map((m, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: `${m.title} (${m.originalTitle})`,
            url: `https://daodaoreview.com/watch/${m.slug}`,
          })),
          ...topFranchises.slice(0, 15).map((h, idx) => ({
            '@type': 'ListItem',
            position: TOP_AI_2026_MOVIES.length + idx + 1,
            name: `Trọn Bộ ${h.title} (${h.partCount} Phần)`,
            url: `https://daodaoreview.com/bo-phim/${h.hubSlug}`,
          })),
        ],
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: 'https://daodaoreview.com/' },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Bảng Xếp Hạng Phim Hot 2026',
          item: 'https://daodaoreview.com/bang-xep-hang',
        },
      ],
    },
    {
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: 'Bảng xếp hạng phim trên Đao Đao Review được cập nhật dựa trên tiêu chí nào?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Bảng xếp hạng tổng hợp từ điểm nhiệt độ tương tác thực tế của độc giả, thời lượng xem trọn bộ, số lượng phần/tập hoàn chỉnh và đánh giá biên tập về cốt truyện, nhịp phim và kỹ xảo hình ảnh.',
          },
        },
        {
          '@type': 'Question',
          name: 'Làm sao để xem trọn bộ từ Phần 1 của các hệ liệt hoạt hình 3D dài kỳ trong bảng xếp hạng?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Bạn chỉ cần bấm vào thẻ Hệ Liệt trong mục Top 24 Hệ Liệt Đồ Sộ Nhất bên dưới; hệ thống đã biên mục sẵn từ Phần 1 / Mùa 1 tới tập mới nhất kèm tổng thời lượng thuyết minh.',
          },
        },
      ],
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-9">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({ '@context': 'https://schema.org', '@graph': schemaGraph }),
        }}
      />

      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-xs sm:text-sm text-slate-400">
        <Link href="/" className="hover:text-white transition">
          Trang chủ
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-amber-300 font-bold">Bảng Xếp Hạng Phim Hot 2026</span>
      </nav>

      {/* Hero Header */}
      <section className="glass-panel border border-amber-500/35 rounded-3xl p-6 sm:p-8 shadow-[0_12px_40px_rgba(0,0,0,0.5)] space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-xs font-extrabold uppercase tracking-wider">
            <Trophy className="w-3.5 h-3.5" />
            <span>Bảng Xếp Hạng Biên Tập &amp; Nhiệt Độ Độc Giả 2026</span>
          </span>
          <span className="px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-xs font-bold">
            Cập nhật tự động hàng ngày
          </span>
        </div>

        <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
          Bảng Xếp Hạng Phim Hoạt Hình 3D, Tiên Hiệp &amp; Phim AI Hay Nhất 2026
        </h1>

        <p className="text-sm sm:text-base text-slate-300 max-w-4xl leading-relaxed">
          Tổng hợp những tác phẩm dẫn đầu xu hướng trên <strong className="text-white">Đao Đao Review</strong>: từ{' '}
          <strong className="text-amber-300">Top 10 siêu phẩm phim ngắn AI siêu thực</strong> đang gây sốt Douyin &amp; Bilibili, danh sách{' '}
          <strong className="text-cyan-300">20 bộ phim VIP cập nhật tập mới liên tục</strong>, đến{' '}
          <strong className="text-fuchsia-300">24 hệ liệt hoạt hình 3D tu tiên đồ sộ nhất</strong> có tổng thời lượng thuyết minh hàng chục giờ liền mạch.
        </p>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {CATEGORY_HUBS.map((cat) => (
            <Link
              key={cat.slug}
              href={`/the-loai/${cat.slug}`}
              className="px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-purple-900/40 border border-slate-800 hover:border-cyan-400/50 text-xs font-bold text-slate-200 hover:text-cyan-300 transition"
            >
              {cat.label}
            </Link>
          ))}
        </div>
      </section>

      {/* PHẦN 1: TOP 10 SIÊU PHẨM PHIM AI SIÊU THỰC 2026 */}
      <section className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-rose-600 flex items-center justify-center shadow">
              <Flame className="w-5 h-5 text-white fill-white" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                Top 10 Siêu Phẩm Phim AI Siêu Thực Gây Sốt 2026
              </h2>
              <p className="text-xs text-slate-400">
                Xếp hạng theo điểm nhiệt độ, độ cuốn kịch bản và chất lượng thuyết minh trọn bộ
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {TOP_AI_2026_MOVIES.map((item) => (
            <Link
              key={item.slug}
              href={`/watch/${item.slug}`}
              className="group rounded-2xl overflow-hidden bg-[#0c071a]/90 border border-purple-900/45 hover:border-amber-400/70 transition hover:-translate-y-1 flex flex-col justify-between shadow-lg"
            >
              <div>
                <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                  <img
                    src={getSafeThumbnail(item.thumbnail, item.slug)}
                    alt={item.title}
                    loading={item.rank <= 5 ? 'eager' : 'lazy'}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                  <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-xs font-black shadow">
                    #{item.rank}
                  </span>
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-black/80 text-[11px] font-bold text-amber-300 border border-amber-500/35">
                    🔥 {item.heatScore}đ
                  </span>
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-cyan-950/90 border border-cyan-500/40 text-[10px] font-bold text-cyan-200">
                    {item.episodeBadge}
                  </span>
                </div>
                <div className="p-3.5 space-y-1">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-fuchsia-300">
                    {item.tag}
                  </div>
                  <h3 className="text-sm font-extrabold text-white group-hover:text-amber-300 line-clamp-1 transition">
                    {item.title}
                  </h3>
                  <p className="text-xs text-slate-400 line-clamp-1">{item.originalTitle}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* PHẦN 2: TOP 24 HỆ LIỆT HOẠT HÌNH 3D & TIÊN HIỆP ĐỒ SỘ NHẤT */}
      {topFranchises.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center">
                <BookOpen className="w-5 h-5 text-cyan-400" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                  Top 24 Hệ Liệt Dài Kỳ Trọn Bộ Đồ Sộ Nhất
                </h2>
                <p className="text-xs text-slate-400">
                  Các bộ hoạt hình 3D tu tiên &amp; xuyên không nhiều mùa nhất đã được gom nhóm đúng thứ tự tập
                </p>
              </div>
            </div>
            <Link
              href="/bo-phim"
              className="text-xs sm:text-sm font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
            >
              <span>Xem toàn bộ 250+ hệ liệt</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {topFranchises.map((hub, idx) => (
              <Link
                key={hub.hubSlug}
                href={`/bo-phim/${hub.hubSlug}`}
                className="group rounded-2xl overflow-hidden bg-[#0c071a]/85 border border-cyan-500/25 hover:border-cyan-400 transition flex flex-col shadow-md hover:-translate-y-0.5"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                  <img
                    src={getSafeThumbnail(hub.thumbnail, hub.hubSlug)}
                    alt={`Trọn bộ ${hub.title}`}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/85 border border-cyan-400/50 text-xs font-black text-cyan-300">
                    TOP #{idx + 1}
                  </span>
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-gradient-to-r from-cyan-600 to-purple-600 text-[10px] font-bold text-white">
                    {hub.partCount} Phần
                  </span>
                  <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/85 text-[11px] font-mono font-bold text-amber-300 border border-amber-500/35 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-amber-400" />
                    {hub.totalDurationLabel}
                  </span>
                </div>
                <div className="p-3.5 flex-1 flex flex-col justify-between">
                  <h3 className="text-sm font-extrabold text-white group-hover:text-cyan-300 line-clamp-2 leading-snug">
                    Trọn Bộ {hub.title}
                  </h3>
                  <span className="text-xs text-slate-400 mt-1.5 inline-flex items-center gap-1">
                    <Play className="w-3 h-3 text-cyan-400 fill-cyan-400" />
                    <span>Mở mục lục từ Phần 1</span>
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* PHẦN 3: BẢNG ĐỀ CỬ PHIM VIP ĐANG SĂN TẬP MỚI HÀNG NGÀY */}
      {vipSeries.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-500/15 border border-purple-400/40 flex items-center justify-center">
              <Award className="w-5 h-5 text-fuchsia-400" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                Tâm Điểm Đang Phát Sóng &amp; Cập Nhật Tập Mới
              </h2>
              <p className="text-xs text-slate-400">
                Danh sách tác phẩm có tên chính thức được hệ thống ưu tiên kiểm tra tập mới hàng ngày
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {vipSeries.map((vip, idx) => {
              const matched = seriesBySlug.get(vip.slug);
              const title = vip.displayName || formatCleanHeadline(matched?.title || vip.slug);
              const epCount = matched?.totalEpisodes || vip.currentMaxEpisode || 1;
              return (
                <Link
                  key={vip.slug}
                  href={`/watch/${vip.slug}`}
                  className="group flex items-center gap-3.5 p-3.5 rounded-2xl glass-panel border border-purple-900/45 hover:border-cyan-400/60 transition"
                >
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-600/25 to-purple-600/25 border border-cyan-500/35 flex items-center justify-center text-sm font-black text-cyan-300 flex-shrink-0">
                    {idx + 1}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm sm:text-base font-bold text-white group-hover:text-cyan-300 truncate transition">
                      {title}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-2">
                      <span className="text-emerald-300 font-semibold">● Đang theo dõi tập mới</span>
                      <span>•</span>
                      <span>Hiện có {epCount} tập/phần</span>
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-cyan-400 flex-shrink-0" />
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Khối Liên kết Silo Chuyên Mục & Mục lục toàn kho */}
      <section className="glass-panel border border-cyan-500/25 rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-cyan-400" />
          <h2 className="text-lg sm:text-xl font-extrabold text-white">
            Khám Phá Theo Chuyên Mục Thể Loại &amp; Mục Lục Toàn Kho
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
          Bên cạnh bảng xếp hạng tiêu điểm, bạn có thể tra cứu trực tiếp toàn bộ hơn 6.100 tác phẩm kèm hơn 2.250 bài phân tích chuyên sâu theo từng chuyên mục thể loại dưới đây:
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {CATEGORY_HUBS.map((cat) => (
            <Link
              key={`bottom-cat-${cat.slug}`}
              href={`/the-loai/${cat.slug}`}
              className="p-3.5 rounded-2xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-cyan-400/50 transition space-y-1"
            >
              <div className="text-sm font-extrabold text-cyan-300 flex items-center justify-between">
                <span>{cat.label}</span>
                <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" />
              </div>
              <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                {cat.metaDescription}
              </p>
            </Link>
          ))}
          <Link
            href="/muc-luc"
            className="p-3.5 rounded-2xl bg-gradient-to-br from-cyan-950/70 to-purple-950/70 hover:from-cyan-900/70 hover:to-purple-900/70 border border-cyan-400/40 transition space-y-1"
          >
            <div className="text-sm font-extrabold text-white flex items-center justify-between">
              <span>Mục Lục Toàn Kho A–Z</span>
              <ChevronRight className="w-4 h-4 text-cyan-300" />
            </div>
            <p className="text-xs text-cyan-200/85 line-clamp-2 leading-relaxed">
              Tra cứu toàn bộ kho phim dài thuyết minh và bài phân tích cốt truyện theo trang.
            </p>
          </Link>
        </div>
      </section>
    </div>
  );
}
