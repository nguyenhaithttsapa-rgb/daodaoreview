import { Metadata } from 'next';
import Link from 'next/link';
import { BookOpen, Clock, Compass, Globe, Layers, Play, ShieldCheck, Sparkles } from 'lucide-react';
import { getHomeDataAsync } from '@/lib/r2Store';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import {
  CURATED_EN_SERIES,
  EN_CATEGORY_HUBS,
  formatEnglishReadableDuration,
  getEnglishSeriesPresentation,
} from '@/lib/enEditorial';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Dao Dao Review (EN) — 3D Donghua, Xianxia & Asian Short Drama Recaps, Lore & Reviews',
  description:
    'English editorial portal for Chinese 3D cultivation Donghua, Xianxia fantasy, apocalypse survival, and modern rebirth short-drama compilations with full-arc plot guides.',
  alternates: {
    canonical: 'https://daodaoreview.com/en',
    languages: {
      'en': 'https://daodaoreview.com/en',
      'vi-VN': 'https://daodaoreview.com/',
      'x-default': 'https://daodaoreview.com/',
    },
  },
  openGraph: {
    title: 'Dao Dao Review (English Edition) — 3D Donghua & Xianxia Editorial Portal',
    description:
      'In-depth English plot recaps, cultivation lore guides, and marathon full-arc viewing for 3D Donghua and Asian short dramas.',
    url: 'https://daodaoreview.com/en',
    siteName: 'Dao Dao Review',
    locale: 'en_US',
    type: 'website',
    images: [{ url: 'https://daodaoreview.com/og-image.jpg', width: 1200, height: 630 }],
  },
};

export default async function EnglishHomePage() {
  let initialSeries: any[] = [];
  let totalCatalogCount = 5680;

  try {
    const homeData = await getHomeDataAsync();
    initialSeries = homeData.initialSeries || [];
    totalCatalogCount = homeData.totalCatalogCount || initialSeries.length || 5680;
  } catch {}

  const seriesBySlug = new Map<string, any>();
  for (const s of initialSeries) {
    if (s?.slug) seriesBySlug.set(s.slug, s);
  }

  const curatedSpotlights = Object.entries(CURATED_EN_SERIES).map(([slug, meta]) => {
    const found = seriesBySlug.get(slug);
    return {
      slug,
      enTitle: meta.enTitle,
      enTagline: meta.enTagline,
      enSynopsis: meta.enSynopsis,
      thumbnail: getSafeThumbnail(found?.thumbnail, found?.id || slug),
      totalEpisodes: found?.episodes?.length || found?.totalEpisodes || 1,
      duration: found?.episodes?.[0]?.duration,
    };
  });

  const curatedSet = new Set(Object.keys(CURATED_EN_SERIES));
  const latestFeed = initialSeries.filter((s) => s?.slug && !curatedSet.has(s.slug)).slice(0, 18);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': 'https://daodaoreview.com/en#website',
        url: 'https://daodaoreview.com/en',
        name: 'Dao Dao Review (English Edition)',
        inLanguage: 'en-US',
        description:
          'Independent English editorial portal for 3D Chinese Donghua, Xianxia cultivation, apocalypse survival, and short-drama recaps & lore guides.',
      },
      {
        '@type': 'Organization',
        '@id': 'https://daodaoreview.com/#organization',
        name: 'Dao Dao Review',
        url: 'https://daodaoreview.com/en',
        logo: { '@type': 'ImageObject', url: 'https://daodaoreview.com/avatar.jpg' },
      },
    ],
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Editorial Hero */}
      <section className="relative rounded-3xl border border-cyan-500/30 bg-gradient-to-br from-[#100626] via-[#090316] to-[#05010a] p-6 sm:p-10 shadow-[0_0_45px_rgba(6,182,212,0.12)] overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300 mb-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/30">
            <Globe className="w-3.5 h-3.5" /> English Editorial Edition
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/15 border border-purple-400/30 text-purple-200">
            {totalCatalogCount.toLocaleString('en-US')}+ Long-Form Titles Indexed
          </span>
        </div>

        <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight leading-tight max-w-4xl">
          3D Chinese Donghua, Xianxia Cultivation &amp; Short-Drama Lore Guides
        </h1>
        <p className="mt-4 text-sm sm:text-base text-slate-300 max-w-3xl leading-relaxed">
          Welcome to the English edition of <strong className="text-white">Dao Dao Review</strong>. We curate full-arc, 30-minute to 20-hour compilations of 3D cultivation animations, apocalypse survival sagas, and historical transmigration dramas—paired with structured English plot synopses, realm mechanics breakdowns, and distraction-free marathon playback.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            href="/en/series"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-white text-sm font-bold shadow-lg transition"
          >
            <BookOpen className="w-4 h-4" />
            <span>Browse Full Series Directory</span>
          </Link>
          <Link
            href="/en/genre/3d-cultivation"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-purple-500/30 text-cyan-200 text-sm font-semibold transition"
          >
            <Sparkles className="w-4 h-4 text-fuchsia-400" />
            <span>Explore 3D Cultivation</span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-900 border border-slate-800 text-slate-300 text-sm font-medium transition"
          >
            <span>Chuyển sang bản Tiếng Việt (VI)</span>
          </Link>
        </div>
      </section>

      {/* 7 English Genre Pillar Hubs */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
            <Compass className="w-5 h-5 text-cyan-400" />
            <span>Explore by Genre &amp; Narrative Trope</span>
          </h2>
          <Link href="/en/series" className="text-xs sm:text-sm font-semibold text-cyan-400 hover:text-cyan-300">
            View all catalog →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {EN_CATEGORY_HUBS.map((cat) => (
            <Link
              key={cat.enSlug}
              href={`/en/genre/${cat.enSlug}`}
              className="group rounded-2xl border border-purple-800/40 hover:border-cyan-400/50 bg-[#0c061a]/90 p-4 transition shadow-[0_0_20px_rgba(168,85,247,0.06)] flex flex-col justify-between"
            >
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white group-hover:text-cyan-300 transition">
                  {cat.label}
                </h3>
                <p className="mt-1.5 text-xs text-slate-400 line-clamp-2 leading-relaxed">
                  {cat.metaDescription}
                </p>
              </div>
              <span className="mt-3 inline-flex items-center text-xs font-semibold text-cyan-400 group-hover:translate-x-0.5 transition">
                Open Genre Hub →
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Editor's Curated English Spotlights */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <span>Editor’s Featured Series &amp; English Lore Guides</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Hand-reviewed complete sagas with verified embedded playback, multi-part trackers, and full English synopses.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {curatedSpotlights.map((item) => (
            <Link
              key={item.slug}
              href={`/en/watch/${item.slug}`}
              className="group rounded-2xl border border-purple-800/45 hover:border-cyan-400/60 bg-[#0c0618]/95 overflow-hidden flex flex-col sm:flex-row transition shadow-[0_4px_24px_rgba(0,0,0,0.35)]"
            >
              <div className="sm:w-48 aspect-video sm:aspect-auto relative bg-slate-950 flex-shrink-0 overflow-hidden">
                <img
                  src={item.thumbnail}
                  alt={item.enTitle}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                />
                <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/80 text-[11px] font-bold text-cyan-300 border border-cyan-500/30">
                  {item.totalEpisodes > 1
                    ? `${item.totalEpisodes} Episodes`
                    : formatEnglishReadableDuration(item.duration)}
                </span>
              </div>
              <div className="p-4 flex flex-col justify-between flex-1">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-fuchsia-300">
                    {item.enTagline}
                  </span>
                  <h3 className="mt-1 text-sm sm:text-base font-bold text-white group-hover:text-cyan-300 transition line-clamp-2">
                    {item.enTitle}
                  </h3>
                  <p className="mt-2 text-xs text-slate-300/90 line-clamp-3 leading-relaxed">
                    {item.enSynopsis}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-cyan-400 font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <Play className="w-3.5 h-3.5" /> Read Guide &amp; Watch
                  </span>
                  <span className="text-slate-500">16:9 HD</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Latest Long-Form Catalog Additions */}
      {latestFeed.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-fuchsia-400" />
              <span>Latest Long-Form Compilations (≥ 30 Mins to 15+ Hours)</span>
            </h2>
            <Link href="/en/series" className="text-xs sm:text-sm font-semibold text-cyan-400 hover:text-cyan-300">
              Full Catalog →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {latestFeed.map((s: any) => {
              const pres = getEnglishSeriesPresentation(s);
              const thumb = getSafeThumbnail(s.thumbnail, s.id || s.title);
              const epCount = s.episodes?.length || s.totalEpisodes || 1;
              const dur = formatEnglishReadableDuration(s.episodes?.[0]?.duration);

              return (
                <Link
                  key={s.slug}
                  href={`/en/watch/${s.slug}`}
                  className="group rounded-2xl border border-purple-900/45 hover:border-cyan-500/50 bg-[#0b0517]/90 overflow-hidden flex flex-col transition"
                >
                  <div className="aspect-video relative bg-slate-950 overflow-hidden">
                    <img
                      src={thumb}
                      alt={pres.enTitle}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-purple-950/85 border border-purple-400/30 text-[10px] font-bold text-purple-200">
                      {pres.enCategory.shortLabel}
                    </span>
                    <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/80 text-[11px] font-semibold text-cyan-300">
                      <Clock className="w-3 h-3" />
                      {epCount > 1 ? `${epCount} Parts` : dur}
                    </span>
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-white group-hover:text-cyan-300 transition line-clamp-2">
                        {pres.enTitle}
                      </h3>
                      <p className="mt-1 text-[11px] text-slate-400 line-clamp-1">
                        Original Title: {pres.viTitle}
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
        </section>
      )}

      {/* Editorial Standards & E-E-A-T Trust Block */}
      <section className="rounded-2xl border border-emerald-500/25 bg-[#091318]/80 p-5 sm:p-7 space-y-3">
        <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm sm:text-base">
          <ShieldCheck className="w-5 h-5 text-emerald-400" />
          <h2>Editorial Standards, Quality Gatekeeping &amp; Language Transparency</h2>
        </div>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
          Every title indexed on Dao Dao Review must pass our strict minimum 30-minute long-form runtime check, embeddability verification, and high-resolution original poster audit. Because many Asian 3D Donghua and short-drama compilations are distributed by official Vietnamese partner channels, embedded streams carry Vietnamese dubbing/narration while our English edition provides structured English plot recaps, cultivation realm explanations, and multi-episode tracking for international readers and diaspora viewers.
        </p>
      </section>
    </div>
  );
}
