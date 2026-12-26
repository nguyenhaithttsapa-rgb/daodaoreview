import { Metadata } from 'next';
import Link from 'next/link';
import { BookOpen, ChevronLeft, ChevronRight, Clock, Layers, Sparkles } from 'lucide-react';
import { getCatalogDirectoryPageAsync } from '@/lib/r2Store';
import {
  CURATED_EN_SERIES,
  EN_CATEGORY_HUBS,
  formatEnglishReadableDuration,
  getEnglishSeriesPresentation,
} from '@/lib/enEditorial';

export const dynamic = 'force-dynamic';

interface EnSeriesDirectoryProps {
  searchParams: Promise<{ page?: string }>;
}

export async function generateMetadata({ searchParams }: EnSeriesDirectoryProps): Promise<Metadata> {
  const { page } = await searchParams;
  const pageNum = Math.max(1, parseInt(page || '1', 10) || 1);
  const canonicalUrl =
    pageNum > 1
      ? `https://daodaoreview.com/en/series?page=${pageNum}`
      : 'https://daodaoreview.com/en/series';

  return {
    title: `Full 3D Donghua & Short-Drama Series Directory${pageNum > 1 ? ` (Page ${pageNum})` : ''} | Dao Dao Review`,
    description:
      'Complete bilingual directory of long-form 3D Chinese cultivation Donghua, Xianxia sagas, apocalypse survival, and rebirth drama compilations with English plot guides.',
    robots: pageNum > 1 ? { index: false, follow: true } : { index: true, follow: true },
    alternates: {
      canonical: canonicalUrl,
      ...(pageNum === 1
        ? {
            languages: {
              'en': 'https://daodaoreview.com/en/series',
              'vi-VN': 'https://daodaoreview.com/bo-phim',
              'x-default': 'https://daodaoreview.com/bo-phim',
            },
          }
        : {}),
    },
  };
}

export default async function EnSeriesDirectoryPage({ searchParams }: EnSeriesDirectoryProps) {
  const { page } = await searchParams;
  const requestedPage = Math.max(1, parseInt(page || '1', 10) || 1);
  const catalogPage = await getCatalogDirectoryPageAsync(requestedPage);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8">
      {/* Header */}
      <div className="rounded-3xl border border-purple-800/45 bg-gradient-to-r from-[#110726] to-[#080312] p-6 sm:p-8 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-400">
          <BookOpen className="w-4 h-4" />
          <span>English Master Catalog • Page {catalogPage.pageNum} of {catalogPage.totalPages}</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
          Complete 3D Donghua, Xianxia &amp; Short-Drama Series Directory
        </h1>
        <p className="text-xs sm:text-sm text-slate-300 max-w-3xl leading-relaxed">
          Browse {catalogPage.totalItems.toLocaleString('en-US')} verified long-form compilations ({catalogPage.totalWithArticle.toLocaleString('en-US')}+ titles enriched with in-depth editorial analysis). Filter by genre hub below or jump directly to our curated English spotlight guides.
        </p>

        <div className="pt-2 flex flex-wrap gap-2">
          {EN_CATEGORY_HUBS.map((cat) => (
            <Link
              key={cat.enSlug}
              href={`/en/genre/${cat.enSlug}`}
              className="px-3 py-1.5 rounded-xl bg-purple-950/70 hover:bg-cyan-500/20 border border-purple-500/30 hover:border-cyan-400/50 text-xs font-semibold text-slate-200 hover:text-cyan-300 transition"
            >
              {cat.shortLabel}
            </Link>
          ))}
        </div>
      </div>

      {/* Curated Spotlights on Page 1 */}
      {catalogPage.pageNum === 1 && (
        <section className="space-y-3">
          <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <span>Curated English Editorial Guides</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {Object.entries(CURATED_EN_SERIES).map(([slug, meta]) => (
              <Link
                key={slug}
                href={`/en/watch/${slug}`}
                className="rounded-2xl border border-cyan-500/30 hover:border-cyan-400/60 bg-[#0d0720]/90 p-4 transition block"
              >
                <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                  {meta.enTagline}
                </span>
                <h3 className="mt-1 text-sm sm:text-base font-bold text-white hover:text-cyan-300">
                  {meta.enTitle}
                </h3>
                <p className="mt-1.5 text-xs text-slate-300 line-clamp-2 leading-relaxed">
                  {meta.enSynopsis}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Directory List */}
      <section className="space-y-3">
        <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
          <Layers className="w-5 h-5 text-fuchsia-400" />
          <span>Catalog Entries ({catalogPage.startIdx + 1}–{catalogPage.startIdx + catalogPage.items.length})</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {catalogPage.items.map((item) => {
            const pres = getEnglishSeriesPresentation({
              slug: item.slug,
              title: item.title,
              categories: item.category ? [item.category] : [],
              totalEpisodes: item.totalEpisodes,
            });
            return (
              <Link
                key={item.slug}
                href={`/en/watch/${item.slug}`}
                className="rounded-xl border border-purple-900/45 hover:border-cyan-500/45 bg-[#0b0516]/90 p-3.5 transition flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-cyan-300 font-semibold">
                    <span>{pres.enCategory.shortLabel}</span>
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <Clock className="w-3 h-3" />
                      {item.totalEpisodes > 1
                        ? `${item.totalEpisodes} Parts`
                        : formatEnglishReadableDuration(item.duration)}
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-bold text-white line-clamp-2">
                    {pres.enTitle}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-400 line-clamp-1">
                    Original: {pres.viTitle}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Pagination */}
      {catalogPage.totalPages > 1 && (
        <nav aria-label="Catalog Pagination" className="flex items-center justify-center gap-3 pt-4">
          {catalogPage.pageNum > 1 && (
            <Link
              href={catalogPage.pageNum === 2 ? '/en/series' : `/en/series?page=${catalogPage.pageNum - 1}`}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-purple-500/30 text-xs sm:text-sm font-semibold text-white transition"
            >
              <ChevronLeft className="w-4 h-4" /> Previous
            </Link>
          )}
          <span className="text-xs sm:text-sm text-slate-400">
            Page <strong className="text-white">{catalogPage.pageNum}</strong> of {catalogPage.totalPages}
          </span>
          {catalogPage.pageNum < catalogPage.totalPages && (
            <Link
              href={`/en/series?page=${catalogPage.pageNum + 1}`}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs sm:text-sm font-semibold text-cyan-200 transition"
            >
              Next <ChevronRight className="w-4 h-4" />
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
