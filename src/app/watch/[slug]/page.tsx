import { Metadata } from 'next';
import { findFuzzySlugRecoveryAsync, getWatchPageDataAsync } from '@/lib/r2Store';
import VideoPlayer from '@/components/VideoPlayer';
import AdBanner from '@/components/AdBanner';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import UserInteractions from '@/components/UserInteractions';
import SeoArticleView from '@/components/SeoArticleView';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import { countWords, enrichMovieSummary } from '@/lib/summaryEnricher';
import { formatCleanHeadline } from '@/lib/titleFormatter';
import { getCategoryHubByLabel } from '@/lib/hubConfig';
import { Play, Share2, ThumbsUp, ChevronRight, ChevronLeft, CheckCircle2, Bookmark, Sparkles, BookOpen } from 'lucide-react';

interface WatchPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ part?: string }>;
}

export const dynamic = 'force-dynamic';

function durationToIso8601(durStr?: string): string {
  if (!durStr) return 'PT45M';
  const parts = durStr.trim().split(':').map(Number);
  if (parts.some(isNaN)) return 'PT45M';
  if (parts.length === 3) {
    return `PT${parts[0]}H${parts[1]}M${parts[2]}S`;
  }
  if (parts.length === 2) {
    return `PT${parts[0]}M${parts[1]}S`;
  }
  return 'PT45M';
}

function cleanDisplayTitle(raw?: string): string {
  return formatCleanHeadline(raw);
}

function buildSeoPageTitle(
  rawSeriesTitle: string,
  seoHeadline?: string,
  requestedPart: number = 1,
  totalEpisodes: number = 1
): string {
  const partPrefix = totalEpisodes > 1 && requestedPart > 1 ? `Tập ${requestedPart}: ` : '';

  if (seoHeadline) {
    const cleanHead = cleanDisplayTitle(seoHeadline);
    return `${partPrefix}${cleanHead} | Đao Đao Review`;
  }

  let core = cleanDisplayTitle(rawSeriesTitle);
  // Tách bỏ phần đuôi kênh sau dấu | cuối cùng nếu phần trước đã đủ rõ tên phim
  const pipeIdx = core.lastIndexOf(' | ');
  if (pipeIdx >= 22) {
    core = core.slice(0, pipeIdx).trim();
  }

  // Nếu tiêu đề bị dính cả đoạn văn mô tả dài phía sau câu đầu tiên thì cắt gọn ở dấu câu đầu
  if (core.length > 76) {
    const sentenceBreak = core.slice(24).search(/[.!?]\s+/);
    if (sentenceBreak > 0 && 24 + sentenceBreak <= 78) {
      core = core.slice(0, 24 + sentenceBreak).trim();
    }
  }

  if (core.length > 74) {
    const cut = core.slice(0, 74);
    const lastSpace = cut.lastIndexOf(' ');
    core = (lastSpace >= 45 ? cut.slice(0, lastSpace) : cut).replace(/[,:;–—-]+$/, '').trim();
  }

  return `${partPrefix}${core} | Đao Đao Review`;
}

export async function generateMetadata({ params, searchParams }: WatchPageProps): Promise<Metadata> {
  const { slug } = await params;
  const { part } = await searchParams;
  const watchData = await getWatchPageDataAsync(slug);
  const series = watchData?.series;

  if (!series) {
    const recovery = await findFuzzySlugRecoveryAsync(slug);
    if (recovery.redirectSlug && recovery.redirectSlug !== slug) {
      const redirectedData = await getWatchPageDataAsync(recovery.redirectSlug);
      if (redirectedData?.series) {
        return {
          title: buildSeoPageTitle(
            redirectedData.series.title,
            redirectedData.seoArticle?.headline,
            1,
            redirectedData.series.episodes.length
          ),
          alternates: {
            canonical: `https://daodaoreview.com/watch/${redirectedData.series.slug}`,
          },
        };
      }
    }
    return {
      title: 'Khám Phá Kho Phim Đang Hot | Đao Đao Review',
      robots: {
        index: false,
        follow: true,
      },
    };
  }

  const requestedPart = part ? parseInt(part, 10) : 1;
  const currentEpisode =
    series.episodes.find((ep) => ep.partNumber === requestedPart) ||
    series.episodes[0];

  const pageTitle = buildSeoPageTitle(
    series.title,
    watchData?.seoArticle?.headline,
    requestedPart,
    series.episodes.length
  );

  const rawDesc = cleanDisplayTitle(series.description || '');
  const enrichedDesc = watchData?.seoArticle?.metaDescription
    ? watchData.seoArticle.metaDescription
    : rawDesc.length >= 110
      ? rawDesc
      : `${rawDesc || cleanDisplayTitle(series.title)} - Xem trọn bộ thuyết minh chất lượng cao (${currentEpisode?.duration || 'Full'}) kênh ${series.channelName} hoàn toàn không quảng cáo tại Đao Đao Review.`;
  const pageDesc = enrichedDesc.slice(0, 158);
  const canonicalUrl = `https://daodaoreview.com/watch/${series.slug}`;
  const safeThumb = getSafeThumbnail(series.thumbnail, series.id || series.title);
  const thumbUrl = safeThumb.startsWith('http')
    ? safeThumb
    : `https://daodaoreview.com${safeThumb}`;

  return {
    title: pageTitle,
    description: pageDesc,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: pageTitle,
      description: pageDesc,
      url: canonicalUrl,
      siteName: 'Dao Dao Review',
      images: [
        {
          url: thumbUrl,
          width: 1200,
          height: 630,
          alt: series.title,
        },
      ],
      locale: 'vi_VN',
      type: 'video.movie',
    },
    twitter: {
      card: 'summary_large_image',
      title: pageTitle,
      description: pageDesc,
      images: [thumbUrl],
    },
  };
}

export default async function WatchPage({ params, searchParams }: WatchPageProps) {
  const { slug } = await params;
  const { part } = await searchParams;

  const watchData = await getWatchPageDataAsync(slug);
  if (!watchData || !watchData.series) {
    const recovery = await findFuzzySlugRecoveryAsync(slug);
    if (recovery.redirectSlug && recovery.redirectSlug !== slug) {
      const qs = part ? `?part=${encodeURIComponent(part)}` : '';
      permanentRedirect(`/watch/${recovery.redirectSlug}${qs}`);
    }
    notFound();
  }

  const { series, prevSeries, nextSeries, validIndex, totalSeries } = watchData;
  const relatedSeries = watchData.relatedSeries || [];
  const seoArticle = watchData.seoArticle || null;
  const franchiseHub = watchData.franchiseHub || null;

  const requestedPart = part ? parseInt(part, 10) : 1;
  const currentEpisode =
    series.episodes.find((ep) => ep.partNumber === requestedPart) ||
    series.episodes[0];

  const nextEpisode = series.episodes.find(
    (ep) => ep.partNumber === (currentEpisode?.partNumber || 1) + 1
  );

  const safeThumb = getSafeThumbnail(series.thumbnail, series.id || series.title);
  const thumbFullUrl = safeThumb.startsWith('http')
    ? safeThumb
    : `https://daodaoreview.com${safeThumb}`;

  const rawDescForPage = (series.description || '').trim();
  const richSummaryText =
    !seoArticle && countWords(rawDescForPage) < 85
      ? enrichMovieSummary({
          title: series.title,
          rawDescription: rawDescForPage,
          channelName: series.channelName,
          categories: series.categories,
          duration: currentEpisode?.duration,
          totalEpisodes: series.episodes.length,
          slug: series.slug,
        })
      : rawDescForPage;

  const schemaGraph: Record<string, unknown>[] = [
    {
      '@type': 'VideoObject',
      name: currentEpisode?.title || series.title,
      description: seoArticle?.metaDescription || richSummaryText || series.title,
      thumbnailUrl: [thumbFullUrl],
      uploadDate: `${currentEpisode?.publishedAt || series.updatedAt || '2026-10-01'}T00:00:00+07:00`,
      duration: durationToIso8601(currentEpisode?.duration),
      embedUrl: currentEpisode?.embedUrl,
      publisher: {
        '@type': 'Organization',
        name: 'Đao Đao Review',
        url: 'https://daodaoreview.com/',
      },
      interactionStatistic: {
        '@type': 'InteractionCounter',
        interactionType: { '@type': 'WatchAction' },
        userInteractionCount: currentEpisode?.viewsCount || 25000,
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: franchiseHub
        ? [
            {
              '@type': 'ListItem',
              position: 1,
              name: 'Trang chủ',
              item: 'https://daodaoreview.com/',
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: `Trọn Bộ ${franchiseHub.title}`,
              item: `https://daodaoreview.com/bo-phim/${franchiseHub.hubSlug}`,
            },
            {
              '@type': 'ListItem',
              position: 3,
              name: cleanDisplayTitle(series.title),
              item: `https://daodaoreview.com/watch/${series.slug}`,
            },
          ]
        : [
            {
              '@type': 'ListItem',
              position: 1,
              name: 'Trang chủ',
              item: 'https://daodaoreview.com/',
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: cleanDisplayTitle(series.title),
              item: `https://daodaoreview.com/watch/${series.slug}`,
            },
          ],
    },
  ];

  if (seoArticle) {
    schemaGraph.push({
      '@type': 'Article',
      headline: seoArticle.headline,
      description: seoArticle.metaDescription,
      image: [thumbFullUrl],
      dateModified: `${seoArticle.updatedAt}T00:00:00+07:00`,
      author: {
        '@type': 'Organization',
        name: 'Đao Đao Review',
        url: 'https://daodaoreview.com/',
      },
      publisher: {
        '@type': 'Organization',
        name: 'Đao Đao Review',
        logo: {
          '@type': 'ImageObject',
          url: 'https://daodaoreview.com/avatar.jpg',
        },
      },
      mainEntityOfPage: `https://daodaoreview.com/watch/${series.slug}`,
    });

    if (seoArticle.faqs && seoArticle.faqs.length > 0) {
      schemaGraph.push({
        '@type': 'FAQPage',
        mainEntity: seoArticle.faqs.map((f) => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: f.answer,
          },
        })),
      });
    }
  }

  const videoJsonLd = {
    '@context': 'https://schema.org',
    '@graph': schemaGraph,
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(videoJsonLd) }}
      />
      {/* Breadcrumb Navigation */}
      <div className="flex items-center gap-2 text-sm text-slate-400 mb-4 overflow-hidden text-ellipsis whitespace-nowrap">
        <Link href="/" className="hover:text-white transition">Trang chủ</Link>
        {franchiseHub && (
          <>
            <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />
            <Link
              href={`/bo-phim/${franchiseHub.hubSlug}`}
              className="hover:text-cyan-300 transition font-semibold text-cyan-400/90"
            >
              Trọn Bộ {franchiseHub.title}
            </Link>
          </>
        )}
        <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />
        <Link href={`/watch/${series.slug}`} className="hover:text-white transition font-medium text-slate-300 truncate">
          {cleanDisplayTitle(series.title)}
        </Link>
        <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />
        <span className="text-cyan-400 neon-text-blue font-semibold flex-shrink-0">Tập {currentEpisode.partNumber}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Cột chính: Trình phát Video + Thông tin */}
        <div className="lg:col-span-2 space-y-6">
          {/* Trình phát Video Nhúng tích hợp vuốt chuyển phim tuần tự */}
          <VideoPlayer
            episode={currentEpisode}
            prevFilm={{
              slug: prevSeries.slug,
              title: prevSeries.title,
              thumbnail: prevSeries.thumbnail
            }}
            nextFilm={{
              slug: nextSeries.slug,
              title: nextSeries.title,
              thumbnail: nextSeries.thumbnail
            }}
            currentIndex={validIndex}
            totalFilms={totalSeries}
          />
          
          {/* Bộ điều hướng chuyển phim tuần tự Trước / Sau */}
          <div className="w-full space-y-2 mt-2">
            <div className="grid grid-cols-2 gap-3">
              <Link 
                href={`/watch/${prevSeries.slug}`}
                className="group flex items-center gap-3 p-3 rounded-2xl bg-[#0a0514]/90 hover:bg-[#160a2c] border border-cyan-500/30 hover:border-cyan-400 transition-all shadow-[0_0_15px_rgba(6,182,212,0.15)] hover:shadow-[0_0_20px_rgba(6,182,212,0.3)] min-w-0"
              >
                <div className="w-10 h-10 rounded-xl bg-cyan-950/80 border border-cyan-500/40 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                  <ChevronLeft className="w-5 h-5 text-cyan-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] text-cyan-400 font-semibold tracking-wider uppercase">
                    ❮ PHIM TRƯỚC
                  </div>
                  <div className="text-sm font-bold text-white truncate group-hover:text-cyan-300 transition-colors">
                    {prevSeries.title}
                  </div>
                </div>
              </Link>

              <Link 
                href={`/watch/${nextSeries.slug}`}
                className="group flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#0a0514]/90 hover:bg-[#160a2c] border border-purple-500/30 hover:border-purple-400 transition-all shadow-[0_0_15px_rgba(168,85,247,0.15)] hover:shadow-[0_0_20px_rgba(168,85,247,0.3)] min-w-0 text-right"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] text-fuchsia-400 font-semibold tracking-wider uppercase">
                    PHIM TIẾP THEO ❯
                  </div>
                  <div className="text-sm font-bold text-white truncate group-hover:text-fuchsia-300 transition-colors">
                    {nextSeries.title}
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-purple-950/80 border border-purple-500/40 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                  <ChevronRight className="w-5 h-5 text-fuchsia-400" />
                </div>
              </Link>
            </div>

            {/* Chỉ dẫn cử chỉ vuốt thông minh */}
            <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-purple-950/20 border border-purple-500/20 text-xs text-slate-400">
              <div className="flex items-center gap-2 text-cyan-400">
                <Sparkles className="w-4 h-4 animate-pulse" />
                <span>Vuốt màn hình (lên/xuống hoặc sang trái/phải) để chuyển phim</span>
              </div>
              <span className="text-slate-400 font-mono text-[11px] bg-purple-900/40 px-2 py-0.5 rounded border border-purple-500/20">
                Phim {validIndex + 1}/{totalSeries}
              </span>
            </div>
          </div>


          {/* Tiêu đề & Tác vụ */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                  {cleanDisplayTitle(currentEpisode.title)}
                </h1>
                <p className="text-sm text-slate-400 mt-2">
                  Thuộc bộ: <span className="text-slate-200 font-medium">{cleanDisplayTitle(series.title)}</span> • Đăng ngày {currentEpisode.publishedAt}
                </p>
              <div className="mt-4"><UserInteractions series={series} currentPart={currentEpisode.partNumber} /></div>
</div>

              {/* Nút chuyển tập kế tiếp nhanh */}
              {nextEpisode && (
                <Link
                  href={`/watch/${series.slug}?part=${nextEpisode.partNumber}`}
                  className="inline-flex items-center gap-2 bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 shadow-[0_0_15px_rgba(6,182,212,0.4)] text-white text-base font-semibold px-4 py-2 rounded-xl shadow-lg transition self-start sm:self-auto"
                >
                  <span>Tập Tiếp ({nextEpisode.partNumber})</span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              )}
            </div>

            {/* Kênh & Tương tác */}
            <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-[#0a0514]/60 backdrop-blur-md border border-purple-900/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-purple-900/30 border border-purple-500/20 overflow-hidden border border-slate-700">
                  <img
                    src={series.channelAvatar || '/avatar.jpg'}
                    alt={series.channelName}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div>
                  <h4 className="text-base font-bold text-white flex items-center gap-1.5">
                    <span>{series.channelName}</span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" />
                  </h4>
                  <p className="text-sm text-slate-400">Review Hoạt Hình Chuyên Nghiệp</p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-sm font-semibold">
                <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-900/30 hover:bg-cyan-900/40 border border-purple-500/20 hover:border-cyan-500/40 hover:shadow-[0_0_10px_rgba(6,182,212,0.3)] text-slate-200 transition">
                  <ThumbsUp className="w-4 h-4 text-cyan-400 neon-text-blue" />
                  <span>Thích</span>
                </button>
                <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-900/30 hover:bg-cyan-900/40 border border-purple-500/20 hover:border-cyan-500/40 hover:shadow-[0_0_10px_rgba(6,182,212,0.3)] text-slate-200 transition">
                  <Bookmark className="w-4 h-4 text-fuchsia-400" />
                  <span>Theo dõi</span>
                </button>
                <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-900/30 hover:bg-cyan-900/40 border border-purple-500/20 hover:border-cyan-500/40 hover:shadow-[0_0_10px_rgba(6,182,212,0.3)] text-slate-200 transition">
                  <Share2 className="w-4 h-4" />
                  <span>Chia sẻ</span>
                </button>
              </div>
            </div>

            {/* Mô tả bộ phim */}
            <div className="p-4 rounded-xl bg-[#0a0514]/40 backdrop-blur-md border border-purple-900/40/80 text-base text-slate-300 leading-relaxed space-y-3">
              <h4 className="font-semibold text-white">Tóm tắt nội dung:</h4>
              {(() => {
                const rawDesc = (series.description || '').trim();
                const displaySummary =
                  !seoArticle && countWords(rawDesc) < 85
                    ? enrichMovieSummary({
                        title: series.title,
                        rawDescription: rawDesc,
                        channelName: series.channelName,
                        categories: series.categories,
                        duration: currentEpisode.duration,
                        totalEpisodes: series.episodes.length,
                        slug: series.slug,
                      })
                    : rawDesc;
                return displaySummary
                  .split(/\n{2,}/)
                  .map((p) => p.trim())
                  .filter(Boolean)
                  .map((para, idx) => (
                    <p key={idx} className="text-slate-300 leading-relaxed">
                      {para}
                    </p>
                  ));
              })()}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {franchiseHub && (
                  <Link
                    href={`/bo-phim/${franchiseHub.hubSlug}`}
                    className="inline-flex items-center gap-1.5 text-sm px-3 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 font-bold transition"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Mục Lục Trọn Bộ {franchiseHub.title} ({franchiseHub.partCount} Phần)</span>
                  </Link>
                )}
                {series.categories.map((cat) => {
                  const catHub = getCategoryHubByLabel(cat);
                  return (
                    <Link
                      key={cat}
                      href={catHub ? `/the-loai/${catHub.slug}` : `/the-loai/tu-tien-3d`}
                      className="text-sm px-2.5 py-1 rounded-md bg-purple-900/30 hover:bg-purple-800/50 border border-purple-500/20 hover:border-fuchsia-400/50 text-fuchsia-400 font-medium transition"
                    >
                      #{cat}
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Bài phân tích chuyên sâu chuẩn SEO (chỉ hiển thị với các bộ phim đã có bài độc bản) */}
            {seoArticle && <SeoArticleView article={seoArticle} />}

          </div>
        </div>

        {/* Cột phụ: Danh sách tập (Next Episodes Playlist) & Quảng cáo Sidebar */}
        <div className="space-y-6">
          <div className="bg-[#0a0514]/80 backdrop-blur-md border border-purple-900/40 rounded-2xl p-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-purple-900/40">
              <h3 className="font-bold text-white text-lg flex items-center gap-2">
                <Play className="w-4 h-4 text-cyan-400 fill-cyan-400" />
                <span>Danh Sách Tập ({series.episodes.length})</span>
              </h3>
              <span className="text-sm text-slate-400">Bấm để đổi tập</span>
            </div>

            <div className="divide-y divide-slate-800/60 mt-2 max-h-[520px] overflow-y-auto pr-1">
              {series.episodes.map((ep) => {
                const isActive = ep.partNumber === currentEpisode.partNumber;
                return (
                  <Link
                    key={ep.id}
                    href={`/watch/${series.slug}?part=${ep.partNumber}`}
                    className={`flex items-center gap-3 p-3 rounded-xl my-1 transition ${
                      isActive
                        ? 'bg-purple-600/20 border border-purple-500/40 text-fuchsia-300 shadow-[inset_0_0_15px_rgba(168,85,247,0.2)]'
                        : 'hover:bg-purple-900/20 text-slate-300'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex-shrink-0 flex items-center justify-center font-bold text-xs ${
                        isActive ? 'bg-gradient-to-r from-cyan-600 to-purple-600 text-white shadow-[0_0_10px_rgba(168,85,247,0.5)] border-transparent' : 'bg-purple-900/30 border border-purple-500/20 text-slate-400'
                      }`}
                    >
                      {ep.partNumber}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-semibold truncate ${isActive ? 'text-white' : ''}`}>
                        {ep.title}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                        <span className="uppercase">{ep.platform}</span>
                        <span>•</span>
                        <span>{ep.aspectRatio === '9:16' ? 'Dọc (Reel)' : 'Ngang (16:9)'}</span>
                      </div>
                    </div>
                    {isActive && (
                      <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-fuchsia-500 shadow-[0_0_10px_rgba(168,85,247,0.5)] text-white flex-shrink-0">
                        Đang xem
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Quảng cáo sidebar */}
          <AdBanner position="sidebar" />
        </div>
      </div>

      {/* Khu vực Phim Đề Xuất Liên Quan & Các Tập Cùng Bộ Phim */}
      {(() => {
        const siblingEpisodes =
          series.episodes.length > 1
            ? series.episodes
                .filter((ep) => ep.partNumber !== currentEpisode.partNumber)
                .slice(0, 6)
                .map((ep) => ({
                  key: `sib-${ep.id}-${ep.partNumber}`,
                  href: `/watch/${series.slug}?part=${ep.partNumber}`,
                  title: `Tập ${ep.partNumber}: ${cleanDisplayTitle(ep.title || series.title)}`,
                  thumbnail: getSafeThumbnail(ep.thumbnail || series.thumbnail, ep.id || series.id),
                  channelName: series.channelName,
                  badge: `Tập ${ep.partNumber} • Cùng Phim`,
                }))
            : [];

        const externalCards = relatedSeries.map((rel) => ({
          key: `rel-${rel.id}-${rel.slug}`,
          href: `/watch/${rel.slug}`,
          title: cleanDisplayTitle(rel.title),
          thumbnail: getSafeThumbnail(rel.thumbnail, rel.id || rel.title),
          channelName: rel.channelName,
          badge: rel.isSameMovie ? 'Cùng Bộ Phim' : '',
        }));

        const combinedCards = [...siblingEpisodes, ...externalCards].slice(0, 12);
        if (combinedCards.length === 0) return null;

        const hasSameMovie = combinedCards.some((c) => Boolean(c.badge));

        return (
          <section className="mt-10 pt-8 border-t border-purple-900/40">
            <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-cyan-400" />
              <span>{hasSameMovie ? 'Các Tập Cùng Phim & Đề Xuất Đang Hot' : 'Phim Đề Xuất Đang Hot'}</span>
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {combinedCards.map((card) => (
                <Link
                  key={card.key}
                  href={card.href}
                  className={`group rounded-xl overflow-hidden bg-[#0a0514]/80 border transition flex flex-col ${
                    card.badge
                      ? 'border-cyan-500/50 hover:border-cyan-400 shadow-[0_0_14px_rgba(6,182,212,0.15)]'
                      : 'border-purple-900/40 hover:border-cyan-500/50'
                  }`}
                >
                  <div className="aspect-video w-full overflow-hidden bg-slate-900 relative">
                    <img
                      src={card.thumbnail}
                      alt={card.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                    {card.badge && (
                      <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-gradient-to-r from-cyan-600/95 to-purple-600/95 text-[10px] font-bold text-white shadow-md">
                        {card.badge}
                      </span>
                    )}
                  </div>
                  <div className="p-2.5 flex-1 flex flex-col justify-between">
                    <h3 className="text-xs font-semibold text-slate-200 group-hover:text-cyan-300 line-clamp-2">
                      {card.title}
                    </h3>
                    <span className="text-[11px] text-slate-400 mt-1 truncate">
                      {card.channelName}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        );
      })()}
    </div>
  );
}
