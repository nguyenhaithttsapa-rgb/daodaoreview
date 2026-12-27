import { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Layers,
  Sparkles,
} from 'lucide-react';
import { CATEGORY_HUBS, getCategoryHubBySlug } from '@/lib/hubConfig';
import { getHubsIndexAsync, queryEdgeSearchAsync } from '@/lib/r2Store';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import { extractPartInfo, formatCleanHeadline } from '@/lib/titleFormatter';

export const dynamic = 'force-dynamic';

interface CategoryPageProps {
  params: Promise<{ catSlug: string }>;
  searchParams: Promise<{ page?: string }>;
}

const PAGE_SIZE = 36;

export async function generateMetadata({ params, searchParams }: CategoryPageProps): Promise<Metadata> {
  const { catSlug } = await params;
  const { page } = await searchParams;
  const catDef = getCategoryHubBySlug(catSlug);
  if (!catDef) {
    return {
      title: 'Thể Loại Phim | Đao Đao Review',
      robots: { index: false, follow: true },
    };
  }

  const pageNum = Math.max(1, parseInt(page || '1', 10) || 1);
  const pageSuffix = pageNum > 1 ? ` - Trang ${pageNum}` : '';
  const metaDesc =
    pageNum > 1
      ? `Trang ${pageNum} danh sách ${catDef.label}: ${catDef.metaDescription}`.slice(0, 158)
      : catDef.metaDescription;
  const canonicalUrl =
    pageNum > 1
      ? `https://daodaoreview.com/the-loai/${catDef.slug}?page=${pageNum}`
      : `https://daodaoreview.com/the-loai/${catDef.slug}`;

  return {
    title: `${catDef.seoTitle.replace(/\s*\|\s*Đao Đao(?:\s+Review)?$/i, '')}${pageSuffix} | Đao Đao`,
    description: metaDesc,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title: `${catDef.seoTitle}${pageSuffix}`,
      description: metaDesc,
      url: canonicalUrl,
      siteName: 'Dao Dao Review',
      locale: 'vi_VN',
      type: 'website',
    },
  };
}

export default async function CategoryHubPage({ params, searchParams }: CategoryPageProps) {
  const { catSlug } = await params;
  const { page } = await searchParams;
  const catDef = getCategoryHubBySlug(catSlug);
  if (!catDef) {
    notFound();
  }

  const pageNum = Math.max(1, parseInt(page || '1', 10) || 1);
  const offset = (pageNum - 1) * PAGE_SIZE;

  const [searchRes, hubsIndex] = await Promise.all([
    queryEdgeSearchAsync({ cat: catDef.slug, offset, limit: PAGE_SIZE }),
    getHubsIndexAsync(),
  ]);

  const totalPages = Math.max(1, Math.ceil(searchRes.total / PAGE_SIZE));
  const categoryFranchises = (hubsIndex.franchises || [])
    .filter((f) => f.primaryCategorySlug === catDef.slug)
    .slice(0, 8);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: catDef.introHeading,
        description: catDef.metaDescription,
        url: `https://daodaoreview.com/the-loai/${catDef.slug}`,
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: searchRes.items.length,
          itemListElement: searchRes.items.slice(0, 24).map((item, idx) => ({
            '@type': 'ListItem',
            position: offset + idx + 1,
            name: formatCleanHeadline(item.title),
            url: `https://daodaoreview.com/watch/${item.slug}`,
          })),
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: 'https://daodaoreview.com/' },
          {
            '@type': 'ListItem',
            position: 2,
            name: catDef.label,
            item: `https://daodaoreview.com/the-loai/${catDef.slug}`,
          },
        ],
      },
    ],
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-sm text-slate-400">
        <Link href="/" className="hover:text-white transition">
          Trang chủ
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-cyan-400 font-semibold">{catDef.label}</span>
      </nav>

      {/* Category Pillar Intro */}
      <section className="bg-gradient-to-br from-[#0e0720]/95 via-[#0a0514]/95 to-slate-950 border border-cyan-500/30 rounded-3xl p-6 sm:p-8 shadow-[0_0_35px_rgba(6,182,212,0.12)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="px-3.5 py-1 rounded-full bg-fuchsia-500/15 border border-fuchsia-500/40 text-fuchsia-300 text-xs font-bold uppercase tracking-wider">
            Chuyên Mục Thể Loại • {searchRes.total} Tác Phẩm
          </span>
          <Link
            href="/bo-phim"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-300 hover:text-cyan-200 transition"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Mục lục toàn bộ hệ liệt dài kỳ &rarr;</span>
          </Link>
        </div>

        <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
          {catDef.introHeading}
        </h1>
        <p className="text-sm sm:text-base text-slate-300/90 max-w-4xl leading-relaxed">
          {catDef.introParagraph}
        </p>

        {/* Chuyển nhanh giữa 7 Chuyên Mục Thể Loại */}
        <div className="flex flex-wrap items-center gap-2 pt-2">
          {CATEGORY_HUBS.map((c) => {
            const active = c.slug === catDef.slug;
            return (
              <Link
                key={c.slug}
                href={`/the-loai/${c.slug}`}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                  active
                    ? 'bg-gradient-to-r from-cyan-600 to-purple-600 text-white shadow-[0_0_15px_rgba(168,85,247,0.45)]'
                    : 'bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {c.label}
              </Link>
            );
          })}
        </div>
      </section>

      {/* Hệ liệt dài kỳ tiêu biểu thuộc thể loại này */}
      {pageNum === 1 && categoryFranchises.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-cyan-400" />
              <span>Hệ Liệt Nhiều Phần Tiêu Biểu ({catDef.shortLabel})</span>
            </h2>
            <Link href="/bo-phim" className="text-xs font-semibold text-cyan-400 hover:underline">
              Xem tất cả &rarr;
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {categoryFranchises.map((hub) => (
              <Link
                key={hub.hubSlug}
                href={`/bo-phim/${hub.hubSlug}`}
                className="group rounded-2xl overflow-hidden bg-slate-900/80 border border-cyan-500/30 hover:border-cyan-400 transition flex flex-col shadow-md"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                  <img
                    src={getSafeThumbnail(hub.thumbnail, hub.hubSlug)}
                    alt={hub.title}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-gradient-to-r from-cyan-600 to-purple-600 text-[10px] font-bold text-white">
                    Đủ {hub.partCount} Phần
                  </span>
                </div>
                <div className="p-3 flex-1 flex flex-col justify-between">
                  <h3 className="text-xs sm:text-sm font-bold text-white group-hover:text-cyan-300 line-clamp-2">
                    Trọn Bộ {hub.title}
                  </h3>
                  <span className="text-[11px] text-amber-300/90 mt-1 font-mono">
                    {hub.totalDurationLabel}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Danh sách phim thuộc thể loại */}
      <section className="space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-fuchsia-400" />
            <span>
              Danh Sách Phim {catDef.label} {pageNum > 1 ? `(Trang ${pageNum}/${totalPages})` : ''}
            </span>
          </h2>
          <span className="text-xs sm:text-sm text-slate-400">
            Hiển thị {searchRes.items.length} / {searchRes.total} bộ phim
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
          {searchRes.items.map((series, idx) => {
            const cleanTitle = formatCleanHeadline(series.title);
            const partMeta = extractPartInfo(series.title);
            const duration = series.episodes?.[0]?.duration;

            return (
              <Link
                key={series.id}
                href={`/watch/${series.slug}`}
                className="group flex flex-col justify-between bg-slate-900/65 rounded-2xl border border-purple-900/35 hover:border-cyan-500/50 overflow-hidden shadow-lg transition duration-300 hover:-translate-y-1 hover:shadow-[0_0_25px_rgba(6,182,212,0.2)]"
              >
                <div>
                  <div className="relative aspect-video w-full overflow-hidden bg-slate-800">
                    <img
                      src={getSafeThumbnail(series.thumbnail, series.id || series.title)}
                      alt={cleanTitle}
                      loading={idx < 6 ? 'eager' : 'lazy'}
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                    {partMeta.badge && (
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-fuchsia-600/90 text-[11px] font-bold text-white shadow-sm">
                        {partMeta.badge}
                      </span>
                    )}
                    {duration && (
                      <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/85 text-[11px] font-mono font-bold text-amber-300 border border-amber-500/40 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-amber-400" />
                        {duration}
                      </span>
                    )}
                  </div>

                  <div className="p-4 pb-2 space-y-1.5">
                    <h3 className="font-bold text-base text-white group-hover:text-cyan-300 line-clamp-2 min-h-[2.75rem] leading-snug transition">
                      {cleanTitle}
                    </h3>
                    <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                      {series.description}
                    </p>
                  </div>
                </div>

                <div className="px-4 pb-3.5 pt-2 flex items-center justify-between gap-2 text-xs text-slate-400 border-t border-slate-800/60 mt-1">
                  <span className="truncate font-medium text-slate-300">{series.channelName}</span>
                  <span className="flex items-center gap-1 flex-shrink-0">
                    <Eye className="w-3 h-3 text-cyan-400" />
                    {(series.totalViews || 15000).toLocaleString()}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Phân trang chuẩn SEO rút phẳng độ sâu Click (Click-Depth <= 2-3 cho Googlebot & Độc giả) */}
        {totalPages > 1 && (() => {
          const pageSet = new Set<number>();
          for (let p = 1; p <= Math.min(4, totalPages); p++) pageSet.add(p);
          for (let p = Math.max(1, pageNum - 3); p <= Math.min(totalPages, pageNum + 3); p++) {
            pageSet.add(p);
          }
          for (let p = 10; p < totalPages; p += 5) pageSet.add(p);
          pageSet.add(totalPages);
          const sortedPages = Array.from(pageSet).sort((a, b) => a - b);
          const buildHref = (p: number) =>
            p <= 1 ? `/the-loai/${catDef.slug}` : `/the-loai/${catDef.slug}?page=${p}`;

          return (
            <nav
              aria-label={`Phân trang thể loại ${catDef.label}`}
              className="flex flex-wrap items-center justify-center gap-2 pt-4"
            >
              {pageNum > 1 && (
                <Link
                  href={buildHref(pageNum - 1)}
                  className="min-h-[38px] inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs sm:text-sm font-semibold text-slate-200 transition"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Trước</span>
                </Link>
              )}

              {sortedPages.map((p, idx) => {
                const prevP = idx > 0 ? sortedPages[idx - 1] : 0;
                const showGap = prevP > 0 && p - prevP > 1;
                const isActive = p === pageNum;
                return (
                  <span key={p} className="inline-flex items-center gap-2">
                    {showGap && (
                      <span className="text-slate-500 text-xs select-none px-0.5">…</span>
                    )}
                    <Link
                      href={buildHref(p)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`min-h-[38px] min-w-[38px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center border transition ${
                        isActive
                          ? 'bg-gradient-to-r from-cyan-600 to-purple-600 border-cyan-400 text-white shadow-[0_0_12px_rgba(6,182,212,0.4)]'
                          : 'bg-slate-900/90 hover:bg-slate-800 border-slate-800 hover:border-cyan-500/40 text-slate-300 hover:text-cyan-300'
                      }`}
                    >
                      {p}
                    </Link>
                  </span>
                );
              })}

              {pageNum < totalPages && (
                <Link
                  href={buildHref(pageNum + 1)}
                  className="min-h-[38px] inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 text-xs sm:text-sm font-bold text-white shadow-md transition"
                >
                  <span>Tiếp</span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              )}
            </nav>
          );
        })()}
      </section>
    </div>
  );
}
