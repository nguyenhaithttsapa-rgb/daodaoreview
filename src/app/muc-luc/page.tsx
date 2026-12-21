import { Metadata } from 'next';
import Link from 'next/link';
import { BookOpen, ChevronRight, Clock, FileText, Layers, Sparkles } from 'lucide-react';
import { getEdgeSearchIndexAsync, getSeoArticlesIndexMapAsync } from '@/lib/r2Store';
import { CATEGORY_HUBS } from '@/lib/hubConfig';

export const dynamic = 'force-dynamic';

interface CatalogDirectoryProps {
  searchParams: Promise<{ page?: string }>;
}

const ITEMS_PER_PAGE = 200;

export async function generateMetadata({ searchParams }: CatalogDirectoryProps): Promise<Metadata> {
  const { page } = await searchParams;
  const pageNum = Math.max(1, parseInt(page || '1', 10) || 1);
  const pageSuffix = pageNum > 1 ? ` - Trang ${pageNum}` : '';
  const canonicalUrl =
    pageNum > 1
      ? `https://daodaoreview.com/muc-luc?page=${pageNum}`
      : 'https://daodaoreview.com/muc-luc';

  return {
    title: `Mục Lục Toàn Bộ Kho Phim & Bài Phân Tích Chuyên Sâu${pageSuffix} | Đao Đao Review`,
    description: `Mục lục tra cứu nhanh toàn bộ hơn 5.200 bộ phim hoạt hình 3D tu tiên, phim AI thuyết minh trọn bộ và các bài phân tích cốt truyện chuyên sâu${pageSuffix}.`,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: `Mục Lục Toàn Bộ Kho Phim & Bài Phân Tích${pageSuffix} | Đao Đao Review`,
      description:
        'Tra cứu trực tiếp toàn bộ kho phim dài thuyết minh và bài phân tích chuyên sâu theo từng trang mục lục.',
      url: canonicalUrl,
      siteName: 'Dao Dao Review',
      locale: 'vi_VN',
      type: 'website',
    },
  };
}

export default async function FullCatalogDirectoryPage({ searchParams }: CatalogDirectoryProps) {
  const { page } = await searchParams;
  const [searchIndex, articlesMap] = await Promise.all([
    getEdgeSearchIndexAsync(),
    getSeoArticlesIndexMapAsync(),
  ]);

  const allRecords = Array.isArray(searchIndex.records) ? searchIndex.records : [];

  // Ưu tiên đưa toàn bộ các bộ phim đã có Bài Phân Tích Chuyên Sâu 550-750+ từ lên các trang đầu tiên,
  // giúp Googlebot thu thập lại ngay nhóm trang chất lượng cao nhất ở độ sâu chỉ 2 click!
  const withArticle: typeof allRecords = [];
  const withoutArticle: typeof allRecords = [];
  for (const rec of allRecords) {
    if (!rec?.slug) continue;
    if (articlesMap.has(rec.slug)) {
      withArticle.push(rec);
    } else {
      withoutArticle.push(rec);
    }
  }

  withArticle.sort((a, b) => {
    const aDate = articlesMap.get(a.slug)?.updatedAt || a.updatedAt || '';
    const bDate = articlesMap.get(b.slug)?.updatedAt || b.updatedAt || '';
    return bDate.localeCompare(aDate);
  });

  const orderedRecords = [...withArticle, ...withoutArticle];
  const totalItems = orderedRecords.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));
  const pageNum = Math.min(totalPages, Math.max(1, parseInt(page || '1', 10) || 1));
  const startIdx = (pageNum - 1) * ITEMS_PER_PAGE;
  const pageItems = orderedRecords.slice(startIdx, startIdx + ITEMS_PER_PAGE);
  const allPageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);

  const buildPageHref = (p: number) => (p <= 1 ? '/muc-luc' : `/muc-luc?page=${p}`);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: `Mục Lục Kho Phim & Bài Phân Tích - Trang ${pageNum}/${totalPages}`,
    url:
      pageNum > 1
        ? `https://daodaoreview.com/muc-luc?page=${pageNum}`
        : 'https://daodaoreview.com/muc-luc',
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: pageItems.length,
      itemListElement: pageItems.slice(0, 50).map((item, idx) => ({
        '@type': 'ListItem',
        position: startIdx + idx + 1,
        name: item.title,
        url: `https://daodaoreview.com/watch/${item.slug}`,
      })),
    },
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-xs sm:text-sm text-slate-400">
        <Link href="/" className="hover:text-white transition">
          Trang chủ
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <Link href="/bo-phim" className="hover:text-cyan-300 transition">
          Hệ Liệt Trọn Bộ
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-cyan-400 font-semibold">
          Mục Lục Toàn Kho (Trang {pageNum}/{totalPages})
        </span>
      </nav>

      {/* Header */}
      <section className="bg-gradient-to-br from-[#0e0720]/95 via-[#0a0514]/95 to-slate-950 border border-cyan-500/30 rounded-3xl p-5 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 text-xs font-bold">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Mục Lục Tra Cứu Nhanh Toàn Kho ({totalItems.toLocaleString()} Tác Phẩm)</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-bold">
            <FileText className="w-3.5 h-3.5" />
            <span>{withArticle.length.toLocaleString()} Bài Phân Tích Chuyên Sâu Độc Bản</span>
          </span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          Mục Lục Toàn Bộ Phim &amp; Bài Phân Tích Chuyên Sâu (Trang {pageNum}/{totalPages})
        </h1>

        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-4xl">
          Danh mục tra cứu trực tiếp toàn bộ kho phim hoạt hình 3D tiên hiệp, phim AI người thật và tuyển tập review thuyết minh trọn bộ trên Đao Đao Review. Các tác phẩm đã có bài bình luận &amp; phân tích chuyên sâu được ưu tiên xếp ở các trang đầu.
        </p>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Link
            href="/bo-phim"
            className="px-3 py-1.5 rounded-xl bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/40 text-xs font-bold text-cyan-200 transition"
          >
            📚 Xem Theo Hệ Liệt Nhiều Phần
          </Link>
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

      {/* Thanh nhảy trực tiếp tới TẤT CẢ 27 trang (Giúp mọi bộ phim chỉ cách Trang chủ đúng 2-3 click!) */}
      <nav
        aria-label="Chọn trang mục lục toàn bộ kho phim"
        className="bg-[#0a0514]/80 border border-purple-900/40 rounded-2xl p-3.5 space-y-2"
      >
        <div className="text-xs font-bold text-slate-400 flex items-center justify-between">
          <span>Chọn nhanh trang mục lục ({ITEMS_PER_PAGE} phim / trang):</span>
          <span className="text-cyan-300">
            Mục #{startIdx + 1} – #{Math.min(totalItems, startIdx + pageItems.length)}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {allPageNumbers.map((p) => {
            const isActive = p === pageNum;
            return (
              <Link
                key={`top-p-${p}`}
                href={buildPageHref(p)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[34px] min-w-[36px] px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center justify-center border transition ${
                  isActive
                    ? 'bg-gradient-to-r from-cyan-600 to-purple-600 border-cyan-300 text-white shadow'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-800 hover:border-cyan-500/40 text-slate-300 hover:text-cyan-300'
                }`}
              >
                {p}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Danh sách 200 bộ phim trên trang hiện tại */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {pageItems.map((item, idx) => {
          const artMeta = articlesMap.get(item.slug);
          const rankNum = startIdx + idx + 1;
          return (
            <Link
              key={item.id || item.slug}
              href={`/watch/${item.slug}`}
              className={`group p-3.5 rounded-2xl border transition flex items-start gap-3 ${
                artMeta
                  ? 'bg-[#0e0720]/85 border-cyan-500/30 hover:border-cyan-400'
                  : 'bg-slate-900/60 border-slate-800/90 hover:border-purple-500/50'
              }`}
            >
              <span className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono font-bold text-slate-400 flex-shrink-0 mt-0.5">
                #{rankNum}
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="text-sm font-bold text-slate-100 group-hover:text-cyan-300 leading-snug line-clamp-2 transition">
                  {item.title}
                </h2>
                {artMeta?.headline && artMeta.headline !== item.title && (
                  <p className="text-xs text-cyan-300/85 line-clamp-1">
                    ✍️ {artMeta.headline}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 pt-0.5">
                  {artMeta && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 font-bold text-[10px]">
                      Bài Phân Tích Chuyên Sâu
                    </span>
                  )}
                  {item.categories?.[0] && (
                    <span className="px-1.5 py-0.5 rounded bg-purple-950/70 border border-purple-500/25 text-fuchsia-300 text-[10px] font-semibold">
                      {item.categories[0]}
                    </span>
                  )}
                  {item.duration && (
                    <span className="inline-flex items-center gap-1 text-amber-300/90 font-mono">
                      <Clock className="w-3 h-3" />
                      {item.duration}
                    </span>
                  )}
                  {item.totalEpisodes > 1 && (
                    <span className="inline-flex items-center gap-1 text-cyan-300 font-semibold">
                      <Layers className="w-3 h-3" />
                      {item.totalEpisodes} tập
                    </span>
                  )}
                  <span className="truncate">{item.channelName}</span>
                </div>
              </div>
            </Link>
          );
        })}
      </section>

      {/* Thanh phân trang cuối trang */}
      <nav
        aria-label="Phân trang cuối mục lục"
        className="bg-[#0a0514]/80 border border-purple-900/40 rounded-2xl p-3.5 flex flex-wrap items-center justify-center gap-1.5"
      >
        {allPageNumbers.map((p) => {
          const isActive = p === pageNum;
          return (
            <Link
              key={`bot-p-${p}`}
              href={buildPageHref(p)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[34px] min-w-[36px] px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center justify-center border transition ${
                isActive
                  ? 'bg-gradient-to-r from-cyan-600 to-purple-600 border-cyan-300 text-white shadow'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-800 hover:border-cyan-500/40 text-slate-300 hover:text-cyan-300'
              }`}
            >
              {p}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
