import { NextResponse } from 'next/server';
import { adminAddEpisodeAsync, adminGetSeriesDetailAsync } from '@/lib/r2Admin';
import { getSeriesApiPayloadAsync } from '@/lib/r2Store';
import { parseVideoUrl } from '@/lib/parser';
import { resolveFacebookVideoUrlAsync } from '@/lib/facebookResolver';
import { isReelEmbeddable } from '@/lib/videoChecker';
import { findSafeVietnameseYoutubeFallbackAsync } from '@/lib/youtubeFallback';
import { getCloudflareEnv } from '@/lib/cfEnv';
import { generateAdSenseEditorialArticleAsync } from '@/lib/adsenseArticleGenerator';
import { pingIndexNowUrlsAsync } from '@/lib/indexNow';
import { Episode, Series } from '@/types/video';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { seriesId, originalUrl, title, partNumber, duration } = body;

    if (!seriesId || !originalUrl) {
      return NextResponse.json({ error: 'Thiếu seriesId hoặc originalUrl' }, { status: 400 });
    }

    const payload = await getSeriesApiPayloadAsync(true);
    const seriesList: Series[] =
      typeof payload === 'string' ? JSON.parse(payload) : await new Response(payload).json();

    const compactTarget = seriesList.find((s) => s.id === seriesId);
    if (!compactTarget) {
      return NextResponse.json({ error: 'Không tìm thấy bộ phim' }, { status: 404 });
    }

    const detail = (await adminGetSeriesDetailAsync(compactTarget.slug)) || compactTarget;
    let effectiveUrl = originalUrl.trim();
    if (effectiveUrl.includes('/share/') || effectiveUrl.includes('fb.watch')) {
      const resolved = await resolveFacebookVideoUrlAsync(effectiveUrl);
      if (resolved.canonicalUrl) {
        effectiveUrl = resolved.canonicalUrl;
      }
    }
    const calculatedPart = partNumber ? Number(partNumber) : (detail.episodes?.length || 0) + 1;
    let ytRescued: Awaited<ReturnType<typeof findSafeVietnameseYoutubeFallbackAsync>> = null;

    if (effectiveUrl.includes('facebook.com') || effectiveUrl.includes('fb.watch')) {
      const canEmbed = await isReelEmbeddable(effectiveUrl);
      if (!canEmbed) {
        const lookupTitle = `${detail.title} ${title || `Tập ${calculatedPart}`}`.trim();
        ytRescued = await findSafeVietnameseYoutubeFallbackAsync({
          title: lookupTitle,
          channelHint: detail.channelName || '',
        });
        if (!ytRescued) {
          return NextResponse.json(
            {
              error:
                'Video Facebook này bị chặn nhúng ngoại trang và hiện chưa tìm thấy bản tiếng Việt tương ứng cho phép nhúng trên YouTube.',
            },
            { status: 422 }
          );
        }
        effectiveUrl = ytRescued.originalUrl;
      }
    }

    const parsed = parseVideoUrl(effectiveUrl);

    const newEpisode: Episode = {
      id: 'ep-' + Date.now(),
      seriesId,
      partNumber: calculatedPart,
      title: title || `Tập ${calculatedPart}`,
      originalUrl: effectiveUrl,
      embedUrl: ytRescued ? ytRescued.embedUrl : parsed.embedUrl,
      platform: ytRescued ? 'youtube' : parsed.platform,
      aspectRatio: ytRescued ? '16:9' : parsed.aspectRatio,
      duration: duration || ytRescued?.duration || '30:00',
      ...(ytRescued ? { thumbnail: ytRescued.thumbnail } : {}),
      viewsCount: 0,
      publishedAt: new Date().toISOString().split('T')[0],
    };

    const refreshedAdSense = await generateAdSenseEditorialArticleAsync(getCloudflareEnv().AI, {
      slug: detail.slug,
      title: detail.title,
      rawDescription: detail.description || '',
      channelName: detail.channelName || 'Đao Đao Review',
      categories: detail.categories || ['Hoạt Hình 3D'],
      duration: newEpisode.duration || detail.episodes?.[0]?.duration || '45:00',
      totalEpisodes: (detail.episodes?.length || 0) + 1,
      latestEpisodeLabel: newEpisode.title || `Tập ${calculatedPart}`,
    });

    const success = await adminAddEpisodeAsync(seriesId, newEpisode, refreshedAdSense.article);
    if (!success) {
      return NextResponse.json({ error: 'Lỗi khi lưu tập mới' }, { status: 500 });
    }

    await pingIndexNowUrlsAsync([
      'https://daodaoreview.com/',
      'https://daodaoreview.com/priority-sitemap.xml',
      'https://daodaoreview.com/feed.xml',
      `https://daodaoreview.com/watch/${detail.slug}`,
    ]);

    return NextResponse.json(newEpisode, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: 'Lỗi server: ' + (error?.message || '') }, { status: 500 });
  }
}
