import { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { Award, BookOpen, ChevronRight, Globe, HelpCircle, Play, Volume2 } from 'lucide-react';
import { findFuzzySlugRecoveryAsync, getWatchPageDataAsync } from '@/lib/r2Store';
import VideoPlayer from '@/components/VideoPlayer';
import AdBanner from '@/components/AdBanner';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import { computeEditorialScores } from '@/lib/editorialArticleBuilder';
import {
  buildEnglishEditorialArticle,
  formatEnglishReadableDuration,
  getEnglishSeriesPresentation,
} from '@/lib/enEditorial';

export const dynamic = 'force-dynamic';

interface EnWatchPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ part?: string }>;
}

function durationToIso8601(durStr?: string): string {
  if (!durStr) return 'PT45M';
  const parts = durStr.trim().split(':').map(Number);
  if (parts.some(isNaN)) return 'PT45M';
  if (parts.length === 3) return `PT${parts[0]}H${parts[1]}M${parts[2]}S`;
  if (parts.length === 2) return `PT${parts[0]}M${parts[1]}S`;
  return 'PT45M';
}

export async function generateMetadata({ params, searchParams }: EnWatchPageProps): Promise<Metadata> {
  const { slug } = await params;
  const { part } = await searchParams;
  const watchData = await getWatchPageDataAsync(slug);

  if (!watchData || !watchData.series) {
    return {
      title: 'Explore 3D Donghua & Drama Guides | Dao Dao Review',
      robots: { index: false, follow: true },
    };
  }

  const { series } = watchData;
  const pres = getEnglishSeriesPresentation(series);
  const requestedPart = part ? Math.max(1, parseInt(part, 10) || 1) : 1;
  const epCount = Array.isArray(series.episodes) ? series.episodes.length : 1;
  const partLabel = epCount > 1 && requestedPart > 1 ? ` (Ep ${requestedPart})` : '';
  const suffix = `${partLabel} | Dao Dao Review`;
  const maxEnCore = Math.max(24, 68 - suffix.length);
  const shortEnTitle =
    pres.enTitle.length > maxEnCore
      ? pres.enTitle.slice(0, maxEnCore).replace(/\s+\S*$/, '').replace(/[,:;–—-]+$/, '').trim()
      : pres.enTitle;
  const canonicalUrl = `https://daodaoreview.com/en/watch/${series.slug}`;
  const safeThumb = getSafeThumbnail(series.thumbnail, series.id || series.title);
  const thumbUrl = safeThumb.startsWith('http') ? safeThumb : `https://daodaoreview.com${safeThumb}`;

  return {
    title: `${shortEnTitle}${suffix}`,
    description: pres.enSynopsis.slice(0, 158),
    // Protect Google Crawl Budget & AdSense Quality: index curated high-value English guides while keeping uncurated long-tail toggles follow-only
    robots:
      pres.isCurated && requestedPart === 1 && epCount > 0
        ? { index: true, follow: true }
        : { index: false, follow: true },
    alternates: {
      canonical: canonicalUrl,
      languages: {
        'en': canonicalUrl,
        'vi-VN': `https://daodaoreview.com/watch/${series.slug}`,
        'x-default': `https://daodaoreview.com/watch/${series.slug}`,
      },
    },
    openGraph: {
      title: `${pres.enTitle}${partLabel}`,
      description: pres.enSynopsis.slice(0, 158),
      url: canonicalUrl,
      siteName: 'Dao Dao Review',
      locale: 'en_US',
      type: 'video.other',
      images: [{ url: thumbUrl, width: 1200, height: 630 }],
    },
  };
}

export default async function EnWatchPage({ params, searchParams }: EnWatchPageProps) {
  const { slug } = await params;
  const { part } = await searchParams;

  const watchData = await getWatchPageDataAsync(slug);
  if (!watchData || !watchData.series) {
    const recovery = await findFuzzySlugRecoveryAsync(slug);
    if (recovery.redirectSlug && recovery.redirectSlug !== slug) {
      if (recovery.redirectSlug.startsWith('/')) {
        permanentRedirect('/en/series');
      }
      const qs = part ? `?part=${encodeURIComponent(part)}` : '';
      permanentRedirect(`/en/watch/${recovery.redirectSlug}${qs}`);
    }
    notFound();
  }

  const { series, prevSeries, nextSeries, validIndex, totalSeries } = watchData;
  const relatedSeries = watchData.relatedSeries || [];
  const episodesList = Array.isArray(series.episodes) ? series.episodes : [];
  const requestedPart = part ? Math.max(1, parseInt(part, 10) || 1) : 1;
  const currentEpisode =
    episodesList.find((ep) => ep.partNumber === requestedPart) || episodesList[0] || null;
  const nextEpisode = currentEpisode
    ? episodesList.find((ep) => ep.partNumber === (currentEpisode.partNumber || 1) + 1)
    : undefined;

  const pres = getEnglishSeriesPresentation(series);
  const enArticle = buildEnglishEditorialArticle(series, currentEpisode || undefined);
  const scores = computeEditorialScores(series.slug, episodesList.length, currentEpisode?.duration);
  const safeThumb = getSafeThumbnail(series.thumbnail, series.id || series.title);
  const thumbFullUrl = safeThumb.startsWith('http') ? safeThumb : `https://daodaoreview.com${safeThumb}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      ...(currentEpisode?.embedUrl
        ? [
            {
              '@type': 'VideoObject',
              name: pres.enTitle,
              description: pres.enSynopsis,
              thumbnailUrl: [thumbFullUrl],
              uploadDate: `${currentEpisode.publishedAt || series.updatedAt || '2026-12-25'}T00:00:00+07:00`,
              duration: durationToIso8601(currentEpisode.duration),
              embedUrl: currentEpisode.embedUrl,
              inLanguage: 'vi',
            },
          ]
        : []),
      {
        '@type': 'Article',
        headline: enArticle.headline,
        description: enArticle.metaDescription,
        inLanguage: 'en-US',
        image: [thumbFullUrl],
        dateModified: `${enArticle.updatedAt}T00:00:00+07:00`,
        author: { '@type': 'Organization', name: 'Dao Dao Review Editorial Team', url: 'https://daodaoreview.com/en' },
        publisher: {
          '@type': 'Organization',
          name: 'Dao Dao Review',
          logo: { '@type': 'ImageObject', url: 'https://daodaoreview.com/avatar.jpg' },
        },
        mainEntityOfPage: `https://daodaoreview.com/en/watch/${series.slug}`,
      },
      ...(enArticle.faqs && enArticle.faqs.length > 0
        ? [
            {
              '@type': 'FAQPage',
              mainEntity: enArticle.faqs.map((f) => ({
                '@type': 'Question',
                name: f.question,
                acceptedAnswer: { '@type': 'Answer', text: f.answer },
              })),
            },
          ]
        : []),
    ],
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Breadcrumb */}
      <nav className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-slate-400 overflow-hidden whitespace-nowrap">
        <Link href="/en" className="hover:text-white transition">English Home</Link>
        <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />
        <Link
          href={`/en/genre/${pres.enCategory.enSlug}`}
          className="hover:text-cyan-300 text-cyan-400 font-semibold flex-shrink-0"
        >
          {pres.enCategory.shortLabel}
        </Link>
        <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />
        <span className="text-slate-200 truncate">{pres.enTitle}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
        {/* Main Column */}
        <div className="lg:col-span-2 space-y-5">
          {currentEpisode ? (
            <VideoPlayer
              episode={currentEpisode}
              prevFilm={{
                slug: `../en/watch/${prevSeries.slug}`,
                title: prevSeries.title,
                thumbnail: prevSeries.thumbnail,
              }}
              nextFilm={{
                slug: `../en/watch/${nextSeries.slug}`,
                title: nextSeries.title,
                thumbnail: nextSeries.thumbnail,
              }}
              currentIndex={validIndex}
              totalFilms={totalSeries}
            />
          ) : null}

          {/* Audio / Editorial Transparency Banner */}
          <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/25 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-cyan-200">
            <span className="inline-flex items-center gap-1.5">
              <Volume2 className="w-4 h-4 text-cyan-400 flex-shrink-0" />
              <span>
                <strong>Audio Note:</strong> Embedded stream features original visuals with Vietnamese dub/narration, paired with our English lore &amp; episode guide below.
              </span>
            </span>
            <Link
              href={`/watch/${series.slug}${requestedPart > 1 ? `?part=${requestedPart}` : ''}`}
              className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 font-bold underline"
            >
              <Globe className="w-3.5 h-3.5" /> Switch to Vietnamese Page
            </Link>
          </div>

          {/* Quick Episode Selector (Mobile & Desktop Friendly) */}
          {episodesList.length > 1 && (
            <section className="rounded-2xl border border-purple-800/50 bg-[#0c0618]/95 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">
                  Select Episode / Part ({currentEpisode?.partNumber || 1} of {episodesList.length})
                </h2>
                {nextEpisode && (
                  <Link
                    href={`/en/watch/${series.slug}?part=${nextEpisode.partNumber}`}
                    className="px-3 py-1 rounded-lg bg-gradient-to-r from-cyan-500 to-purple-600 text-white text-xs font-bold"
                  >
                    Next Ep ({nextEpisode.partNumber}) →
                  </Link>
                )}
              </div>
              <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto pr-1">
                {episodesList.map((ep) => {
                  const active = ep.partNumber === (currentEpisode?.partNumber || 1);
                  return (
                    <Link
                      key={ep.id}
                      href={ep.partNumber === 1 ? `/en/watch/${series.slug}` : `/en/watch/${series.slug}?part=${ep.partNumber}`}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                        active
                          ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 shadow-[0_0_12px_rgba(6,182,212,0.3)]'
                          : 'bg-slate-900/90 border-purple-800/40 text-slate-300 hover:border-cyan-500/40'
                      }`}
                    >
                      Ep {ep.partNumber} ({formatEnglishReadableDuration(ep.duration)})
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* Title & Editorial Scorecard */}
          <header className="space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-fuchsia-300">
              {pres.enTagline} • Channel: {series.channelName || 'Dao Dao Partner'}
            </span>
            <h1 className="text-xl sm:text-3xl font-extrabold text-white leading-snug">
              {pres.enTitle}
              {episodesList.length > 1 ? ` — Episode ${currentEpisode?.partNumber || 1}` : ''}
            </h1>
            <p className="text-xs text-slate-400">
              Original Catalog Reference: <span className="text-slate-200">{pres.viTitle}</span> • Updated {series.updatedAt || '2026-12-25'}
            </p>
          </header>

          <AdBanner />

          {/* In-Depth English Editorial Review & Lore Breakdown */}
          <article className="rounded-3xl border border-purple-800/50 bg-[#0b0518]/95 p-5 sm:p-8 space-y-6 shadow-[0_8px_32px_rgba(0,0,0,0.4)]">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-purple-900/50">
              <div className="flex items-center gap-2 text-cyan-300 font-bold text-sm">
                <BookOpen className="w-4 h-4 text-cyan-400" />
                <span>{enArticle.genreLabel}</span>
              </div>
              <div className="flex items-center gap-2 text-xs font-bold text-amber-300 bg-amber-500/10 border border-amber-400/30 px-3 py-1 rounded-full">
                <Award className="w-3.5 h-3.5" />
                <span>
                  Editorial Score: {scores.overall}/10 (Plot {scores.plot} • Visuals {scores.visuals} • Pacing {scores.pacing})
                </span>
              </div>
            </div>

            {enArticle.blocks.map((block, idx) => (
              <section key={idx} className="space-y-3">
                <h2 className="text-lg sm:text-xl font-bold text-white">{block.heading}</h2>
                {block.paragraphs.map((p, pIdx) => (
                  <p key={pIdx} className="text-sm sm:text-base text-slate-300 leading-relaxed">
                    {p}
                  </p>
                ))}
                {block.bullets && block.bullets.length > 0 && (
                  <ul className="space-y-2 pl-4 list-disc text-sm text-cyan-100/90">
                    {block.bullets.map((b, bIdx) => (
                      <li key={bIdx} className="leading-relaxed">{b}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}

            {enArticle.faqs && enArticle.faqs.length > 0 && (
              <section className="pt-4 border-t border-purple-900/50 space-y-3">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <HelpCircle className="w-5 h-5 text-cyan-400" />
                  <span>Frequently Asked Questions</span>
                </h2>
                <div className="space-y-3">
                  {enArticle.faqs.map((faq, fIdx) => (
                    <div key={fIdx} className="rounded-2xl bg-slate-950/75 border border-purple-900/40 p-4 space-y-1">
                      <h3 className="text-sm font-bold text-cyan-200">{faq.question}</h3>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{faq.answer}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </article>
        </div>

        {/* Sidebar: Related Series in English */}
        <aside className="space-y-4">
          <div className="rounded-2xl border border-purple-800/45 bg-[#0c0618]/90 p-4 space-y-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Play className="w-4 h-4 text-cyan-400" />
              <span>Related Long-Form Series</span>
            </h2>
            <div className="space-y-3">
              {relatedSeries.slice(0, 8).map((rel: any) => {
                const relPres = getEnglishSeriesPresentation(rel);
                const rThumb = getSafeThumbnail(rel.thumbnail, rel.id || rel.title);
                return (
                  <Link
                    key={rel.slug}
                    href={`/en/watch/${rel.slug}`}
                    className="group flex gap-3 rounded-xl p-2 hover:bg-purple-950/40 transition"
                  >
                    <div className="w-28 aspect-video rounded-lg overflow-hidden bg-slate-950 flex-shrink-0">
                      <img src={rThumb} alt={relPres.enTitle} loading="lazy" className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-xs font-bold text-white group-hover:text-cyan-300 line-clamp-2">
                        {relPres.enTitle}
                      </h3>
                      <span className="mt-1 block text-[11px] text-cyan-400/80">
                        {relPres.enCategory.shortLabel}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
