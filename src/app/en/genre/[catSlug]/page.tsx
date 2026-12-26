import { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { ChevronLeft, ChevronRight, Clock, Compass } from 'lucide-react';
import { queryEdgeSearchAsync } from '@/lib/r2Store';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import {
  EN_CATEGORY_HUBS,
  formatEnglishReadableDuration,
  getEnCategoryByAnySlug,
  getEnglishSeriesPresentation,
} from '@/lib/enEditorial';

export const dynamic = 'force-dynamic';

interface EnGenrePageProps {
  params: Promise<{ catSlug: string }>;
  searchParams: Promise<{ page?: string }>;
}

const PAGE_SIZE = 30;

export async function generateMetadata({ params, searchParams }: EnGenrePageProps): Promise<Metadata> {
  const { catSlug } = await params;
  const { page } = await searchParams;
  const catDef = getEnCategoryByAnySlug(catSlug);
  if (!catDef) {
    return { title: 'Genre Hub | Dao Dao Review', robots: { index: false, follow: true } };
  }

  const pageNum = Math.max(1, parseInt(page || '1', 10) || 1);
  const canonicalUrl =
    pageNum > 1
      ? `https://daodaoreview.com/en/genre/${catDef.enSlug}?page=${pageNum}`
      : `https://daodaoreview.com/en/genre/${catDef.enSlug}`;

  return {
    title: `${catDef.seoTitle.replace(' | Dao Dao Review', '')}${pageNum > 1 ? ` - Page ${pageNum}` : ''} | Dao Dao Review`,
    description: catDef.metaDescription,
    robots: pageNum > 1 ? { index: false, follow: true } : { index: true, follow: true },
    alternates: {
      canonical: canonicalUrl,
      ...(pageNum === 1
        ? {
            languages: {
              'en': `https://daodaoreview.com/en/genre/${catDef.enSlug}`,
              'vi-VN': `https://daodaoreview.com/the-loai/${catDef.viSlug}`,
              'x-default': `https://daodaoreview.com/the-loai/${catDef.viSlug}`,
            },
          }
        : {}),
    },
    openGraph: {
      title: catDef.seoTitle,
      description: catDef.metaDescription,
      url: canonicalUrl,
      siteName: 'Dao Dao Review',
      locale: 'en_US',
      type: 'website',
    },
  };
}

export default async function EnGenreHubPage({ params, searchParams }: EnGenrePageProps) {
  const { catSlug } = await params;
  const { page } = await searchParams;
  const catDef = getEnCategoryByAnySlug(catSlug);
  if (!catDef) notFound();

  if (catSlug !== catDef.enSlug) {
    permanentRedirect(`/en/genre/${catDef.enSlug}`);
  }

  const pageNum = Math.max(1, parseInt(page || '1', 10) || 1);
  const offset = (pageNum - 1) * PAGE_SIZE;
  const searchRes = await queryEdgeSearchAsync({ cat: catDef.viSlug, offset, limit: PAGE_SIZE });
  const totalPages = Math.max(1, Math.ceil(searchRes.total / PAGE_SIZE));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-xs sm:text-sm text-slate-400">
        <Link href="/en" className="hover:text-white transition">English Home</Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-cyan-400 font-semibold">{catDef.label}</span>
      </nav>

      {/* Genre Intro */}
      <header className="rounded-3xl border border-cyan-500/30 bg-gradient-to-br from-[#100626] to-[#070210] p-6 sm:p-8 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
          <Compass className="w-4 h-4" />
          <span>Genre Editorial Hub • {searchRes.total.toLocaleString('en-US')} Long-Form Titles</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white">{catDef.introHeading}</h1>
        <p className="text-xs sm:text-sm text-slate-300 max-w-3xl leading-relaxed">
          {catDef.introParagraph}
        </p>

        <div className="pt-2 flex flex-wrap gap-2">
          {EN_CATEGORY_HUBS.map((c) => (
            <Link
              key={c.enSlug}
              href={`/en/genre/${c.enSlug}`}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                c.enSlug === catDef.enSlug
                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                  : 'bg-purple-950/60 border-purple-700/40 text-slate-300 hover:text-cyan-300'
              }`}
            >
              {c.shortLabel}
            </Link>
          ))}
        </div>
      </header>

      {/* Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {searchRes.items.map((item: any) => {
          const pres = getEnglishSeriesPresentation(item);
          const thumb = getSafeThumbnail(item.thumbnail, item.id || item.title);
          const epCount = item.totalEpisodes || 1;
          const dur = formatEnglishReadableDuration(item.duration);

          return (
            <Link
              key={item.slug}
              href={`/en/watch/${item.slug}`}
              className="group rounded-2xl border border-purple-900/45 hover:border-cyan-400/55 bg-[#0b0517]/90 overflow-hidden flex flex-col transition"
            >
              <div className="aspect-video relative bg-slate-950 overflow-hidden">
                <img
                  src={thumb}
                  alt={pres.enTitle}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                />
                <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/80 text-[11px] font-semibold text-cyan-300">
                  <Clock className="w-3 h-3" />
                  {epCount > 1 ? `${epCount} Parts` : dur}
                </span>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <h2 className="text-sm font-bold text-white group-hover:text-cyan-300 transition line-clamp-2">
                    {pres.enTitle}
                  </h2>
                  <p className="mt-1 text-[11px] text-slate-400 line-clamp-1">
                    Original: {pres.viTitle}
                  </p>
                </div>
                <p className="mt-2 text-xs text-slate-300/85 line-clamp-2 leading-relaxed">
                  {pres.enSynopsis}
                </p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <nav aria-label="Genre Pagination" className="flex items-center justify-center gap-3 pt-4">
          {pageNum > 1 && (
            <Link
              href={pageNum === 2 ? `/en/genre/${catDef.enSlug}` : `/en/genre/${catDef.enSlug}?page=${pageNum - 1}`}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-purple-500/30 text-xs sm:text-sm font-semibold text-white transition"
            >
              <ChevronLeft className="w-4 h-4" /> Previous
            </Link>
          )}
          <span className="text-xs sm:text-sm text-slate-400">
            Page <strong className="text-white">{pageNum}</strong> of {totalPages}
          </span>
          {pageNum < totalPages && (
            <Link
              href={`/en/genre/${catDef.enSlug}?page=${pageNum + 1}`}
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
