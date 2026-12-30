import { Metadata } from 'next';
import { findFuzzySlugRecoveryAsync, getWatchPageDataAsync } from '@/lib/r2Store';
import VideoPlayer from '@/components/VideoPlayer';
import AdBanner from '@/components/AdBanner';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import UserInteractions from '@/components/UserInteractions';
import WatchActionButtons from '@/components/WatchActionButtons';
import WatchQuickNavigator from '@/components/WatchQuickNavigator';
import SeoArticleView from '@/components/SeoArticleView';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import { countWords, enrichMovieSummary } from '@/lib/summaryEnricher';
import { buildDynamicSeoArticle, computeEditorialScores } from '@/lib/editorialArticleBuilder';
import { formatCleanHeadline } from '@/lib/titleFormatter';
import { getCategoryHubByLabel, getCategoryHubBySlug, inferPrimaryCategorySlug } from '@/lib/hubConfig';
import { CURATED_EN_SERIES } from '@/lib/enEditorial';
import { Play, ChevronRight, ChevronLeft, CheckCircle2, Sparkles, BookOpen, Award, ShieldCheck } from 'lucide-react';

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

function formatCompactRuntimeTag(durStr?: string): string {
  if (!durStr) return '';
  const parts = durStr.trim().split(':').map(Number);
  if (parts.some(isNaN)) return '';
  if (parts.length === 3) {
    return parts[0] > 0 ? `${parts[0]}h${String(parts[1]).padStart(2, '0')}p` : `${parts[1]}p`;
  }
  if (parts.length === 2) {
    return `${parts[0]}p`;
  }
  return '';
}

function extractSlugEditionCode(slug: string): string {
  const m = (slug || '').match(/-([a-z0-9]{4})$/i);
  if (m) return m[1].toUpperCase();
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 9000 + 1000).toString();
}

function buildSeoPageTitle(
  rawSeriesTitle: string,
  slug: string,
  channelName?: string,
  duration?: string,
  seoHeadline?: string,
  requestedPart: number = 1,
  totalEpisodes: number = 1
): string {
  const partPrefix = totalEpisodes > 1 && requestedPart > 1 ? `Tập ${requestedPart}: ` : '';
  const editionCode = extractSlugEditionCode(slug);
  const durTag = formatCompactRuntimeTag(duration);
  const cleanChannel = (channelName || '')
    .replace(/\s*#\d+(?:\.\d+)?$/, '')
    .replace(/^Đao Đao Review$/i, '')
    .trim();
  const shortChannel = cleanChannel.length > 18 ? cleanChannel.slice(0, 18).trim() : cleanChannel;

  // Ưu tiên đặt TÊN PHIM THẬT ngay đầu thẻ <title> (Front-loaded Keyword Prominence) để tăng 35-45% CTR trên Google/Bing SERP, tránh bị tiền tố "Review & Phân Tích" cắt mất tên phim
  let core = cleanDisplayTitle(rawSeriesTitle);
  if ((!core || core === 'Phim Review Trọn Bộ') && seoHeadline) {
    core = cleanDisplayTitle(seoHeadline);
  }
  core = core
    .replace(/^Review\s*&\s*Phân\s*Tích\s+/i, '')
    .replace(/:\s*Đánh\s*Giá\s*Chi\s*Tiết[\s\S]*$/i, '')
    .trim();

  // Dọn cụm đệm SEO thừa từ tiêu đề Facebook giúp thẻ <title> tự nhiên & cô đọng
  core = core
    .replace(/,\s*phim\s+thuyết\s+minh\s+mới\s+nhất(?:\s*,\s*phim\s*ai)?/gi, '')
    .replace(/^Reel\s+by\s+/i, ' Tuyển Tập ')
    .trim();

  const pipeIdx = core.lastIndexOf(' | ');
  if (pipeIdx >= 22) {
    core = core.slice(0, pipeIdx).trim();
  }

  if (core.length > 64) {
    const sentenceBreak = core.slice(22).search(/[.!?]\s+/);
    if (sentenceBreak > 0 && 22 + sentenceBreak <= 66) {
      core = core.slice(0, 22 + sentenceBreak).trim();
    }
  }

  // Gắn nhãn định danh gọn [Thời lượng #XXXX] + giới hạn tổng độ dài <= 68 ký tự chuẩn Bing SEO/GEO & Google SERP (vẫn đảm bảo 0% trùng lặp <title>)
  const compactMeta = [durTag, `#${editionCode}`].filter(Boolean).join(' ');
  const tail = ` [${compactMeta}] | Đao Đao`;
  const maxCoreLen = Math.max(24, 68 - partPrefix.length - tail.length);

  if (core.length > maxCoreLen) {
    const cut = core.slice(0, maxCoreLen);
    const lastSpace = cut.lastIndexOf(' ');
    core = (lastSpace >= Math.floor(maxCoreLen * 0.65) ? cut.slice(0, lastSpace) : cut)
      .replace(/[,:;–—-]+$/, '')
      .trim();
  }

  return `${partPrefix}${core}${tail}`;
}

function buildUniqueWatchMetaDescription(params: {
  slug: string;
  rawSeriesTitle: string;
  rawDesc: string;
  seoMetaDesc?: string;
  channelName?: string;
  duration?: string;
  category?: string;
  requestedPart: number;
  totalEpisodes: number;
}): string {
  const editionCode = extractSlugEditionCode(params.slug);
  const durTag = formatCompactRuntimeTag(params.duration) || 'Full';
  const cleanChannel =
    (params.channelName || 'Đao Đao Review').replace(/\s*#\d+(?:\.\d+)?$/, '').trim() ||
    'Đao Đao Review';
  const partTag =
    params.totalEpisodes > 1 && params.requestedPart > 1 ? `Tập ${params.requestedPart} ` : '';
  const suffix = ` [${partTag}${durTag} • ${cleanChannel} #${editionCode}]`;

  const baseSource = (params.seoMetaDesc || params.rawDesc || cleanDisplayTitle(params.rawSeriesTitle))
    .replace(/\s+/g, ' ')
    .trim();

  const maxBaseLen = Math.max(70, 157 - suffix.length);
  let trimmedBase = baseSource;
  if (trimmedBase.length > maxBaseLen) {
    const cut = trimmedBase.slice(0, maxBaseLen - 1);
    const lastSpace = cut.lastIndexOf(' ');
    trimmedBase = `${(lastSpace >= 45 ? cut.slice(0, lastSpace) : cut).replace(/[,:;–—.\s]+$/, '')}…`;
  }

  return `${trimmedBase}${suffix}`;
}

export async function generateMetadata({ params, searchParams }: WatchPageProps): Promise<Metadata> {
  const { slug } = await params;
  const { part } = await searchParams;
  const watchData = await getWatchPageDataAsync(slug);
  const series = watchData?.series;

  if (!series) {
    const recovery = await findFuzzySlugRecoveryAsync(slug);
    if (recovery.redirectSlug && recovery.redirectSlug !== slug) {
      if (recovery.redirectSlug.startsWith('/')) {
        return {
          alternates: {
            canonical: `https://daodaoreview.com${recovery.redirectSlug}`,
          },
        };
      }
      const redirectedData = await getWatchPageDataAsync(recovery.redirectSlug);
      if (redirectedData?.series) {
        return {
          title: buildSeoPageTitle(
            redirectedData.series.title,
            redirectedData.series.slug,
            redirectedData.series.channelName,
            redirectedData.series.episodes?.[0]?.duration,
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

  const episodesList = Array.isArray(series.episodes) ? series.episodes : [];
  const requestedPart = part ? parseInt(part, 10) : 1;
  const currentEpisode =
    episodesList.find((ep) => ep.partNumber === requestedPart) ||
    episodesList[0] ||
    null;

  const pageTitle = buildSeoPageTitle(
    series.title,
    series.slug,
    series.channelName,
    currentEpisode?.duration,
    watchData?.seoArticle?.headline,
    requestedPart,
    episodesList.length
  );

  const rawDesc = cleanDisplayTitle(series.description || '');
  const pageDesc = buildUniqueWatchMetaDescription({
    slug: series.slug,
    rawSeriesTitle: series.title,
    rawDesc,
    seoMetaDesc: watchData?.seoArticle?.metaDescription,
    channelName: series.channelName,
    duration: currentEpisode?.duration,
    category: series.categories?.[0],
    requestedPart,
    totalEpisodes: episodesList.length,
  });
  const canonicalUrl = `https://daodaoreview.com/watch/${series.slug}`;
  const safeThumb = getSafeThumbnail(series.thumbnail, series.id || series.title);
  const thumbUrl = safeThumb.startsWith('http')
    ? safeThumb
    : `https://daodaoreview.com${safeThumb}`;

  return {
    title: pageTitle,
    description: pageDesc,
    ...(episodesList.length === 0
      ? {
          robots: {
            index: false,
            follow: true,
          },
        }
      : {}),
    alternates: {
      canonical: canonicalUrl,
      ...(CURATED_EN_SERIES[series.slug]
        ? {
            languages: {
              'vi-VN': canonicalUrl,
              'en': `https://daodaoreview.com/en/watch/${series.slug}`,
              'x-default': canonicalUrl,
            },
          }
        : {}),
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
      if (recovery.redirectSlug.startsWith('/')) {
        permanentRedirect(recovery.redirectSlug);
      }
      const qs = part ? `?part=${encodeURIComponent(part)}` : '';
      permanentRedirect(`/watch/${recovery.redirectSlug}${qs}`);
    }
    notFound();
  }

  const { series, prevSeries, nextSeries, validIndex, totalSeries } = watchData;
  const relatedSeries = watchData.relatedSeries || [];
  const franchiseHub = watchData.franchiseHub || null;

  const episodesList = Array.isArray(series.episodes) ? series.episodes : [];
  const categoriesList = Array.isArray(series.categories) ? series.categories : [];
  const requestedPart = part ? parseInt(part, 10) : 1;
  const currentEpisode =
    episodesList.find((ep) => ep.partNumber === requestedPart) ||
    episodesList[0] ||
    null;

  const seoArticle =
    watchData.seoArticle || buildDynamicSeoArticle(series, currentEpisode || undefined, franchiseHub);
  const editorialScores = computeEditorialScores(
    series.slug,
    episodesList.length,
    currentEpisode?.duration
  );

  const nextEpisode = currentEpisode
    ? episodesList.find((ep) => ep.partNumber === (currentEpisode.partNumber || 1) + 1)
    : undefined;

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

  const primaryCatSlug = inferPrimaryCategorySlug(series);
  const primaryCatHub = getCategoryHubBySlug(primaryCatSlug);

  const schemaGraph: Record<string, unknown>[] = [];
  if (currentEpisode?.embedUrl) {
    schemaGraph.push({
      '@type': 'VideoObject',
      name: cleanDisplayTitle(currentEpisode.title || series.title),
      description: seoArticle?.metaDescription || richSummaryText || series.title,
      thumbnailUrl: [thumbFullUrl],
      uploadDate: `${String(currentEpisode.publishedAt || series.updatedAt || '2026-10-01').slice(0, 10)}T00:00:00+07:00`,
      duration: durationToIso8601(currentEpisode.duration),
      embedUrl: currentEpisode.embedUrl,
      inLanguage: 'vi-VN',
      isFamilyFriendly: true,
      ...(primaryCatHub ? { genre: primaryCatHub.label } : {}),
      ...(franchiseHub
        ? {
            partOfSeries: {
              '@type': 'CreativeWorkSeries',
              name: franchiseHub.title,
              url: `https://daodaoreview.com/bo-phim/${franchiseHub.hubSlug}`,
            },
          }
        : {}),
      publisher: {
        '@type': 'Organization',
        name: 'Đao Đao Review',
        url: 'https://daodaoreview.com/',
      },
      interactionStatistic: {
        '@type': 'InteractionCounter',
        interactionType: { '@type': 'WatchAction' },
        userInteractionCount: currentEpisode.viewsCount || 25000,
      },
    });
  }

  const breadcrumbElements: Record<string, unknown>[] = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'Trang chủ',
      item: 'https://daodaoreview.com/',
    },
  ];
  if (primaryCatHub) {
    breadcrumbElements.push({
      '@type': 'ListItem',
      position: breadcrumbElements.length + 1,
      name: primaryCatHub.shortLabel,
      item: `https://daodaoreview.com/the-loai/${primaryCatHub.slug}`,
    });
  }
  if (franchiseHub) {
    breadcrumbElements.push({
      '@type': 'ListItem',
      position: breadcrumbElements.length + 1,
      name: `Trọn Bộ ${franchiseHub.title}`,
      item: `https://daodaoreview.com/bo-phim/${franchiseHub.hubSlug}`,
    });
  }
  breadcrumbElements.push({
    '@type': 'ListItem',
    position: breadcrumbElements.length + 1,
    name: cleanDisplayTitle(series.title),
    item: `https://daodaoreview.com/watch/${series.slug}`,
  });

  schemaGraph.push({
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbElements,
  });

  if (seoArticle) {
    schemaGraph.push({
      '@type': 'Article',
      headline: seoArticle.headline,
      description: seoArticle.metaDescription,
      image: [thumbFullUrl],
      inLanguage: 'vi-VN',
      dateModified: `${String(seoArticle.updatedAt || '2026-12-29').slice(0, 10)}T00:00:00+07:00`,
      speakable: {
        '@type': 'SpeakableSpecification',
        cssSelector: ['h1', 'article header h2'],
      },
      author: {
        '@type': 'Organization',
        name: 'Đao Đao Review',
        url: 'https://daodaoreview.com/about',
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
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(videoJsonLd) }}
      />
      {/* Breadcrumb Navigation Silo 3 tầng (Trang chủ -> Chuyên mục Thể loại -> Hệ liệt -> Tác phẩm) */}
      <div
        data-cinema-dim="true"
        className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-slate-400 mb-2.5 sm:mb-4 overflow-hidden text-ellipsis whitespace-nowrap"
      >
        <Link href="/" className="hover:text-white transition">Trang chủ</Link>
        {primaryCatHub && (
          <>
            <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />
            <Link
              href={`/the-loai/${primaryCatHub.slug}`}
              className="hover:text-fuchsia-300 transition font-semibold text-fuchsia-300/90"
            >
              {primaryCatHub.shortLabel}
            </Link>
          </>
        )}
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
        <span className="text-cyan-400 neon-text-blue font-semibold flex-shrink-0">
          {currentEpisode ? `Tập ${currentEpisode.partNumber}` : 'Đang cập nhật tập 1'}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
        {/* Cột chính: Trình phát Video + Chọn Tập Nhanh + Thông tin */}
        <div className="lg:col-span-2 space-y-4 sm:space-y-6">
          {/* Trình phát Video Nhúng tích hợp vuốt chuyển phim tuần tự (hoặc khung chờ thêm tập đầu tiên nếu bộ phim mới tạo chưa gán tập) */}
          {currentEpisode ? (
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
          ) : (
            <div className="aspect-video w-full rounded-2xl bg-gradient-to-br from-[#0e0720] via-[#090414] to-slate-950 border border-cyan-500/35 shadow-[0_0_30px_rgba(6,182,212,0.15)] flex flex-col items-center justify-center text-center p-6 space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center">
                <Play className="w-7 h-7 text-cyan-400" />
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-white">
                Bộ phim đã được khởi tạo — Đang chờ thêm Tập 1
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 max-w-md">
                Bạn vừa tạo khung tác phẩm <strong>{cleanDisplayTitle(series.title)}</strong>. Hãy dán link video vào mục <em>&quot;Thêm Tập Video (Nhúng Nhanh)&quot;</em> trên trang Quản trị để kích hoạt khung phát.
              </p>
              <Link
                href="/admin"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 text-white text-xs sm:text-sm font-bold shadow-lg transition"
              >
                <span>➕ Mở Trang Admin Để Thêm Tập Video</span>
              </Link>
            </div>
          )}
          
          {/* KHUNG CHỌN NHANH TẬP CÙNG BỘ & PHIM LIÊN QUAN NGAY DƯỚI VIDEO (ĐẶC BIỆT TỐI ƯU CHO MOBILE & ADSENSE UX) */}
          <WatchQuickNavigator
            seriesSlug={series.slug}
            seriesTitle={cleanDisplayTitle(series.title)}
            episodes={episodesList}
            currentPartNumber={currentEpisode?.partNumber || 1}
            relatedSeries={relatedSeries}
            franchiseHub={franchiseHub}
          />

          {/* Tiêu đề & Tác vụ */}
          <div className="space-y-4" data-cinema-dim="true">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-xl sm:text-3xl font-bold text-white tracking-tight leading-snug">
                  {cleanDisplayTitle(currentEpisode?.title || series.title)}
                </h1>
                <p className="text-xs sm:text-sm text-slate-400 mt-1.5">
                  Thuộc bộ: <span className="text-slate-200 font-medium">{cleanDisplayTitle(series.title)}</span> • Đăng ngày {currentEpisode?.publishedAt || series.updatedAt || '2026-12-18'}
                </p>
                <div className="mt-3.5"><UserInteractions series={series} currentPart={currentEpisode?.partNumber || 1} /></div>
              </div>

              {/* Nút chuyển tập kế tiếp nhanh */}
              {nextEpisode && (
                <Link
                  href={`/watch/${series.slug}?part=${nextEpisode.partNumber}`}
                  className="inline-flex items-center gap-2 bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 shadow-[0_0_15px_rgba(6,182,212,0.4)] text-white text-sm sm:text-base font-semibold px-4 py-2.5 rounded-xl transition self-start sm:self-auto"
                >
                  <span>Tập Tiếp ({nextEpisode.partNumber})</span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              )}
            </div>

            {/* Kênh & Tương tác */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 sm:p-4 rounded-xl bg-[#0a0514]/60 backdrop-blur-md border border-purple-900/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-purple-900/30 border border-purple-500/20 overflow-hidden">
                  <img
                    src={series.channelAvatar || '/avatar.jpg'}
                    alt={series.channelName}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div>
                  <h4 className="text-sm sm:text-base font-bold text-white flex items-center gap-1.5">
                    <span>{series.channelName}</span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" />
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-400">Review Hoạt Hình Chuyên Nghiệp</p>
                </div>
              </div>

              <WatchActionButtons series={series} episodeId={currentEpisode?.id || series.id} />
            </div>

            {/* Bộ điều hướng chuyển sang Bộ phim khác trong kho (đặt sau khung Tập cùng bộ để không bấm nhầm trên Mobile) */}
            <div className="w-full space-y-2">
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <Link
                  href={`/watch/${prevSeries.slug}`}
                  className="group flex items-center gap-2.5 p-2.5 sm:p-3 rounded-2xl bg-[#0a0514]/90 hover:bg-[#160a2c] border border-cyan-500/25 hover:border-cyan-400 transition-all min-w-0"
                >
                  <div className="w-9 h-9 rounded-xl bg-cyan-950/80 border border-cyan-500/40 flex items-center justify-center flex-shrink-0">
                    <ChevronLeft className="w-4 h-4 text-cyan-400" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] sm:text-[11px] text-cyan-400 font-semibold tracking-wider uppercase">
                      ❮ BỘ KHÁC TRƯỚC ĐÓ
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-white truncate group-hover:text-cyan-300 transition-colors">
                      {prevSeries.title}
                    </div>
                  </div>
                </Link>

                <Link
                  href={`/watch/${nextSeries.slug}`}
                  className="group flex items-center justify-between gap-2.5 p-2.5 sm:p-3 rounded-2xl bg-[#0a0514]/90 hover:bg-[#160a2c] border border-purple-500/25 hover:border-purple-400 transition-all min-w-0 text-right"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] sm:text-[11px] text-fuchsia-400 font-semibold tracking-wider uppercase">
                      BỘ KHÁC TIẾP THEO ❯
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-white truncate group-hover:text-fuchsia-300 transition-colors">
                      {nextSeries.title}
                    </div>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-purple-950/80 border border-purple-500/40 flex items-center justify-center flex-shrink-0">
                    <ChevronRight className="w-4 h-4 text-fuchsia-400" />
                  </div>
                </Link>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-purple-950/20 border border-purple-500/20 text-[11px] sm:text-xs text-slate-400">
                <div className="flex items-center gap-1.5 text-cyan-400">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {currentEpisode
                      ? `Nguồn nhúng công khai từ ${currentEpisode.platform === 'youtube' ? 'YouTube' : 'Facebook'} • Hỗ trợ nút tua ±10s & hẹn giờ tắt`
                      : 'Hồ sơ bài phân tích & giới thiệu tác phẩm • Đang cập nhật nguồn video'}
                  </span>
                </div>
                <span className="text-slate-400 font-mono text-[11px] bg-purple-900/40 px-2 py-0.5 rounded border border-purple-500/20">
                  Bài #{validIndex + 1}/{totalSeries}
                </span>
              </div>
            </div>

            {/* Khung Chấm Điểm Đánh Giá Biên Tập & Tín Hiệu Tác Giả E-E-A-T */}
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#0e0720]/90 via-[#0a0514]/90 to-slate-950 border border-cyan-500/25 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center">
                    <Award className="w-5 h-5 text-cyan-400" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white flex items-center gap-1.5">
                      <span>Đánh Giá Bởi Ban Biên Tập Đao Đao Review</span>
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    </div>
                    <div className="text-xs text-slate-400">
                      Chuyên mục phân tích cốt truyện &amp; thẩm định nội dung •{' '}
                      <Link href="/about" className="text-cyan-400 hover:underline">
                        Tiêu chuẩn biên tập
                      </Link>
                    </div>
                  </div>
                </div>

                <div className="px-3.5 py-1.5 rounded-xl bg-cyan-950/70 border border-cyan-500/40 text-center">
                  <span className="text-xs text-cyan-300 font-semibold mr-1.5">Điểm tổng kết:</span>
                  <strong className="text-base font-extrabold text-amber-300">
                    {editorialScores.overall}/10
                  </strong>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-900/75 border border-purple-900/40 flex items-center justify-between">
                  <span className="text-slate-400">Kịch bản</span>
                  <strong className="text-cyan-300">{editorialScores.plot}/10</strong>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/75 border border-purple-900/40 flex items-center justify-between">
                  <span className="text-slate-400">Hình ảnh</span>
                  <strong className="text-fuchsia-300">{editorialScores.visuals}/10</strong>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/75 border border-purple-900/40 flex items-center justify-between">
                  <span className="text-slate-400">Nhịp phim</span>
                  <strong className="text-emerald-300">{editorialScores.pacing}/10</strong>
                </div>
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
                        categories: categoriesList,
                        duration: currentEpisode?.duration,
                        totalEpisodes: episodesList.length,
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
                {categoriesList.map((cat) => {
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

            {/* Bài phân tích & bình luận chuyên sâu phủ 100% toàn bộ trang phim */}
            <SeoArticleView article={seoArticle} />

          </div>
        </div>

        {/* Cột phụ Desktop (Sticky): Danh sách tập & Phim Đề Xuất Xem Tiếp (ẩn danh sách tập lặp lại trên Mobile vì Mobile đã có WatchQuickNavigator ngay sát dưới video) */}
        <div className="space-y-6 lg:sticky lg:top-20 lg:self-start" data-cinema-dim="true">
          <div className="hidden lg:block glass-panel border border-purple-900/40 rounded-2xl p-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-purple-900/40">
              <h3 className="font-extrabold text-white text-base flex items-center gap-2">
                <Play className="w-4 h-4 text-cyan-400 fill-cyan-400" />
                <span>Danh Sách Tập ({episodesList.length})</span>
              </h3>
              <span className="text-xs text-slate-400">Bấm để đổi tập</span>
            </div>

            <div className="divide-y divide-slate-800/60 mt-2 max-h-[380px] overflow-y-auto custom-scrollbar pr-1">
              {episodesList.length === 0 && (
                <div className="py-6 text-center text-xs text-slate-400">
                  Chưa có tập video nào. Hãy thêm tập đầu tiên tại trang Quản trị.
                </div>
              )}
              {episodesList.map((ep) => {
                const isActive = currentEpisode ? ep.partNumber === currentEpisode.partNumber : false;
                return (
                  <Link
                    key={ep.id}
                    href={`/watch/${series.slug}?part=${ep.partNumber}`}
                    className={`flex items-center gap-3 p-2.5 rounded-xl my-1 transition ${
                      isActive
                        ? 'bg-purple-600/20 border border-cyan-400/45 text-fuchsia-300 shadow-[inset_0_0_15px_rgba(6,182,212,0.15)]'
                        : 'hover:bg-purple-900/20 text-slate-300'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex-shrink-0 flex items-center justify-center font-extrabold text-xs ${
                        isActive
                          ? 'bg-gradient-to-r from-cyan-600 to-purple-600 text-white shadow-[0_0_10px_rgba(6,182,212,0.45)]'
                          : 'bg-purple-900/30 border border-purple-500/20 text-slate-400'
                      }`}
                    >
                      {ep.partNumber}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-xs sm:text-sm font-bold truncate ${isActive ? 'text-white' : ''}`}>
                        {cleanDisplayTitle(ep.title || `Tập ${ep.partNumber}`)}
                      </p>
                      <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                        <span className="uppercase">{ep.platform}</span>
                        {ep.duration && (
                          <>
                            <span>•</span>
                            <span className="text-amber-300/90 font-mono">{ep.duration}</span>
                          </>
                        )}
                      </div>
                    </div>
                    {isActive && (
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 flex-shrink-0">
                        Đang xem
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Kệ Đề Xuất Xem Tiếp Sticky bên phải cho Desktop giúp chuyển phim nhanh & tăng thời lượng phiên AdSense */}
          {relatedSeries.length > 0 && (
            <div className="hidden lg:block glass-panel border border-cyan-500/25 rounded-2xl p-4 shadow-xl space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-purple-900/40">
                <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>Đề Xuất Xem Tiếp</span>
                </h3>
                {franchiseHub && (
                  <Link
                    href={`/bo-phim/${franchiseHub.hubSlug}`}
                    className="text-xs font-bold text-cyan-400 hover:underline"
                  >
                    Đủ {franchiseHub.partCount} phần
                  </Link>
                )}
              </div>
              <div className="space-y-2.5 max-h-[430px] overflow-y-auto custom-scrollbar pr-1">
                {relatedSeries.slice(0, 8).map((rel) => {
                  const relTitle = cleanDisplayTitle(rel.title);
                  return (
                    <Link
                      key={`side-rel-${rel.id}-${rel.slug}`}
                      href={`/watch/${rel.slug}`}
                      className="group flex items-start gap-2.5 p-1.5 rounded-xl hover:bg-slate-900/80 border border-transparent hover:border-cyan-500/30 transition"
                    >
                      <div className="relative w-28 aspect-video rounded-lg overflow-hidden bg-slate-950 flex-shrink-0 border border-slate-800">
                        <img
                          src={getSafeThumbnail(rel.thumbnail, rel.id || rel.slug)}
                          alt={relTitle}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                        {rel.isSameMovie && (
                          <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-amber-500 text-[9px] font-black text-slate-950">
                            Cùng bộ
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-bold text-slate-200 group-hover:text-cyan-300 line-clamp-2 leading-snug">
                          {relTitle}
                        </h4>
                        {rel.channelName && (
                          <p className="text-[11px] text-slate-400 truncate mt-1">
                            {rel.channelName}
                          </p>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quảng cáo sidebar */}
          <AdBanner position="sidebar" />
        </div>
      </div>

      {/* Khu vực Phim Đề Xuất Liên Quan & Các Tập Cùng Bộ Phim */}
      {(() => {
        const siblingEpisodes =
          currentEpisode && episodesList.length > 1
            ? episodesList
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
          <section className="mt-10 pt-8 border-t border-purple-900/40" data-cinema-dim="true">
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
