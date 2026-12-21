import { Metadata } from 'next';
import Link from 'next/link';
import { BookOpen, ChevronRight, Clock, Film, Layers, Play, Sparkles } from 'lucide-react';
import { getHubsIndexAsync } from '@/lib/r2Store';
import { CATEGORY_HUBS } from '@/lib/hubConfig';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';

export const revalidate = 120;

export const metadata: Metadata = {
  title: 'Tổng Hợp Hệ Liệt Phim Dài Kỳ & Hoạt Hình 3D Trọn Bộ Các Mùa | Đao Đao Review',
  description:
    'Danh mục hơn 200 bộ phim hệ liệt dài kỳ, hoạt hình 3D tu tiên Trung Quốc được sắp xếp đầy đủ từ Phần 1, Mùa 1 đến tập mới nhất thuyết minh trọn bộ không quảng cáo.',
  alternates: {
    canonical: 'https://daodaoreview.com/bo-phim',
  },
};

export default async function FranchiseDirectoryPage() {
  const hubsData = await getHubsIndexAsync();
  const franchises = hubsData.franchises || [];

  const directoryJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'Kho Hệ Liệt Phim Dài Kỳ & Hoạt Hình 3D Trọn Bộ',
    url: 'https://daodaoreview.com/bo-phim',
    description:
      'Mục lục tổng hợp các bộ phim hoạt hình 3D tu tiên và phim ngắn nhiều phần sắp xếp theo đúng thứ tự mùa.',
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: franchises.length,
      itemListElement: franchises.slice(0, 50).map((hub, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: `Trọn Bộ ${hub.title} (${hub.partCount} Phần)`,
        url: `https://daodaoreview.com/bo-phim/${hub.hubSlug}`,
      })),
    },
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(directoryJsonLd) }}
      />

      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-sm text-slate-400">
        <Link href="/" className="hover:text-white transition">
          Trang chủ
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-cyan-400 font-semibold">Hệ Liệt Phim Dài Kỳ ({franchises.length} bộ)</span>
      </nav>

      {/* Hero Header */}
      <section className="bg-gradient-to-br from-[#0e0720]/95 via-[#0a0514]/95 to-slate-950 border border-cyan-500/30 rounded-3xl p-6 sm:p-8 shadow-[0_0_35px_rgba(6,182,212,0.12)] space-y-4">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 text-xs font-bold uppercase tracking-wider">
          <BookOpen className="w-3.5 h-3.5" />
          <span>Mục Lục Tổng Hợp Chuẩn Thứ Tự Tập</span>
        </div>
        <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
          Kho Hệ Liệt Hoạt Hình 3D &amp; Phim Dài Kỳ Trọn Bộ
        </h1>
        <p className="text-sm sm:text-base text-slate-300/90 max-w-4xl leading-relaxed">
          Tổng hợp <strong className="text-cyan-300">{franchises.length} bộ phim nhiều phần/mùa</strong> đã được hệ thống tự động gom nhóm và sắp xếp tuần tự từ Phần 1 / Mùa 1 tới phần mới nhất, giúp bạn theo dõi liền mạch hàng chục giờ thuyết minh không lo nhảy tập hay lạc mất phần tiếp theo.
        </p>

        {/* Thanh chuyển nhanh sang Mục Lục Toàn Kho & các Trang Thể Loại */}
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <Link
            href="/muc-luc"
            className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600/25 to-purple-600/25 hover:from-cyan-600/40 hover:to-purple-600/40 border border-cyan-400/50 text-xs font-extrabold text-cyan-200 transition"
          >
            📖 Mục Lục Toàn Bộ 5.200+ Phim &amp; Bài Phân Tích
          </Link>
          <span className="text-xs font-semibold text-slate-400 mx-1">Thể loại:</span>
          {CATEGORY_HUBS.map((cat) => (
            <Link
              key={cat.slug}
              href={`/the-loai/${cat.slug}`}
              className="px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-purple-900/40 border border-slate-800 hover:border-cyan-500/40 text-xs font-semibold text-slate-300 hover:text-cyan-300 transition"
            >
              {cat.shortLabel}
            </Link>
          ))}
        </div>
      </section>

      {/* Danh sách toàn bộ Hệ Liệt */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-fuchsia-400" />
            <span>Tất Cả Hệ Liệt Nhiều Phần ({franchises.length})</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
          {franchises.map((hub) => (
            <Link
              key={hub.hubSlug}
              href={`/bo-phim/${hub.hubSlug}`}
              className="group flex flex-col justify-between bg-slate-900/70 rounded-2xl border border-purple-900/40 hover:border-cyan-500/60 overflow-hidden shadow-lg transition duration-300 hover:-translate-y-1 hover:shadow-[0_0_25px_rgba(6,182,212,0.2)]"
            >
              <div>
                <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                  <img
                    src={getSafeThumbnail(hub.thumbnail, hub.hubSlug)}
                    alt={`Trọn bộ ${hub.title}`}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                  <div className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-md bg-gradient-to-r from-cyan-600/95 to-purple-600/95 text-[11px] font-bold text-white shadow-md flex items-center gap-1">
                    <Layers className="w-3 h-3" />
                    <span>{hub.partCount} Phần / Mùa</span>
                  </div>
                  <div className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/85 text-[11px] font-mono font-bold text-amber-300 border border-amber-500/40 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-amber-400" />
                    <span>{hub.totalDurationLabel}</span>
                  </div>
                </div>

                <div className="p-4 pb-2 space-y-1.5">
                  <h3 className="font-bold text-base text-white group-hover:text-cyan-300 line-clamp-2 leading-snug transition">
                    Trọn Bộ {hub.title}
                  </h3>
                  <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    Mục lục đầy đủ {hub.partCount} phần ({hub.totalEpisodes} tập video dài) sắp xếp chuẩn thứ tự xem từ đầu đến mới nhất.
                  </p>
                </div>
              </div>

              <div className="px-4 pb-3.5 pt-2 flex items-center justify-between text-xs text-cyan-300 border-t border-slate-800/60 mt-1 font-semibold">
                <span className="flex items-center gap-1">
                  <Film className="w-3.5 h-3.5 text-fuchsia-400" />
                  <span>{hub.totalEpisodes} tập nguồn</span>
                </span>
                <span className="inline-flex items-center gap-1 group-hover:translate-x-0.5 transition">
                  <Play className="w-3 h-3 fill-current" />
                  <span>Mở mục lục</span>
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
