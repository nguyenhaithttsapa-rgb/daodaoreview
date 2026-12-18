import { NextResponse } from 'next/server';
import { adminAddEpisodeAsync, adminCreateSeriesAsync, adminRegisterChannelAsync } from '@/lib/r2Admin';
import { getSeriesApiPayloadAsync } from '@/lib/r2Store';
import { parseBatchReels } from '@/lib/smartParser';
import { parseVideoUrl, slugify } from '@/lib/parser';
import { Series, Episode } from '@/types/video';
import { isReelEmbeddable } from '@/lib/videoChecker';
import { resolveFacebookVideoUrlAsync } from '@/lib/facebookResolver';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import { getCloudflareEnv } from '@/lib/cfEnv';
import { enrichMovieSummaryWithAI } from '@/lib/summaryEnricher';
import { findSafeVietnameseYoutubeFallbackAsync } from '@/lib/youtubeFallback';

export async function POST(req: Request) {
  try {
    const { rawText, channelName } = await req.json();

    if (!rawText || !rawText.trim()) {
      return NextResponse.json({ error: 'Nội dung dán vào không được để trống' }, { status: 400 });
    }

    const extractedList = parseBatchReels(rawText);
    if (extractedList.length === 0) {
      return NextResponse.json(
        { error: 'Không tìm thấy link Facebook Reel hoặc YouTube nào trong văn bản' },
        { status: 400 }
      );
    }

    const payload = await getSeriesApiPayloadAsync(true);
    const currentSeriesList: Series[] =
      typeof payload === 'string' ? JSON.parse(payload) : await new Response(payload).json();

    let newlyCreatedSeriesCount = 0;
    let newlyAddedEpisodesCount = 0;
    let blockedCount = 0;
    let rescuedByYoutubeCount = 0;

    for (const item of extractedList) {
      let canonicalItemUrl = item.originalUrl.trim();
      const resolvedMeta = (canonicalItemUrl.includes('facebook.com') || canonicalItemUrl.includes('fb.watch'))
        ? await resolveFacebookVideoUrlAsync(canonicalItemUrl)
        : null;
      if (resolvedMeta?.canonicalUrl) {
        canonicalItemUrl = resolvedMeta.canonicalUrl;
      }
      if (resolvedMeta?.channelDirectUrl) {
        await adminRegisterChannelAsync({
          name: channelName || resolvedMeta.detectedChannelName || 'Kênh Phim Chọn Lọc',
          directUrl: resolvedMeta.channelDirectUrl,
          category: 'Tu Tiên',
        }).catch(() => false);
      }

      const canEmbed = await isReelEmbeddable(canonicalItemUrl);
      let ytRescued: Awaited<ReturnType<typeof findSafeVietnameseYoutubeFallbackAsync>> = null;
      if (!canEmbed) {
        ytRescued = await findSafeVietnameseYoutubeFallbackAsync({
          title: item.rawCaption || item.seriesTitle,
          channelHint: channelName || resolvedMeta?.detectedChannelName || '',
        });
        if (!ytRescued) {
          blockedCount++;
          continue;
        }
        canonicalItemUrl = ytRescued.originalUrl;
        rescuedByYoutubeCount++;
      }

      const parsedVideo = parseVideoUrl(canonicalItemUrl);
      let matchedSeries = currentSeriesList.find((s) => {
        const sClean = s.title.toLowerCase().trim();
        const itemClean = item.seriesTitle.toLowerCase().trim();
        return sClean.includes(itemClean) || itemClean.includes(sClean);
      });

      if (!matchedSeries) {
        const enrichedBatch = await enrichMovieSummaryWithAI(getCloudflareEnv().AI, {
          title: item.seriesTitle,
          rawDescription: item.rawCaption,
          channelName: channelName || resolvedMeta?.detectedChannelName || 'Đại Đạo Review',
          categories: ['Tu Tiên', 'Huyền Huyễn', 'Reels'],
        });
        const newSeries: Series = {
          id: 'series-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
          slug: slugify(item.seriesTitle) + '-' + Math.floor(Math.random() * 1000),
          title: item.seriesTitle,
          description: enrichedBatch.description,
          thumbnail: getSafeThumbnail(canonicalItemUrl, item.seriesTitle),
          channelName: channelName || resolvedMeta?.detectedChannelName || 'Đại Đạo Review',
          categories: ['Tu Tiên', 'Huyền Huyễn', 'Reels'],
          totalEpisodes: 0,
          featured: false,
          updatedAt: new Date().toISOString().split('T')[0],
          episodes: [],
        };

        matchedSeries = await adminCreateSeriesAsync(newSeries);
        currentSeriesList.unshift(matchedSeries);
        newlyCreatedSeriesCount++;
      }

      const existingEp = (matchedSeries.episodes || []).find(
        (ep) => ep.partNumber === item.partNumber || ep.originalUrl === canonicalItemUrl
      );

      if (!existingEp) {
        const newEp: Episode = {
          id: 'ep-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
          seriesId: matchedSeries.id,
          partNumber: item.partNumber,
          title: item.rawCaption
            ? item.rawCaption
                .replace(/(?:tập|tap|part|ep|hồi)\s*\d+/gi, '')
                .replace(/#\d+/g, '')
                .replace(/\s*-\s*$/, '')
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, 80)
            : matchedSeries.title,
          originalUrl: canonicalItemUrl,
          embedUrl: ytRescued ? ytRescued.embedUrl : parsedVideo.embedUrl,
          platform: ytRescued ? 'youtube' : parsedVideo.platform,
          aspectRatio: ytRescued ? '16:9' : parsedVideo.aspectRatio,
          duration: ytRescued ? ytRescued.duration : '30:00',
          thumbnail: ytRescued ? ytRescued.thumbnail : undefined,
          viewsCount: Math.floor(Math.random() * 15000) + 1200,
          publishedAt: new Date().toISOString().split('T')[0],
        };

        await adminAddEpisodeAsync(matchedSeries.id, newEp);
        matchedSeries.episodes.push(newEp);
        newlyAddedEpisodesCount++;
      }
    }

    return NextResponse.json({
      success: true,
      scrapedCount: extractedList.length,
      blockedCount,
      rescuedByYoutubeCount,
      createdSeriesCount: newlyCreatedSeriesCount,
      addedEpisodesCount: newlyAddedEpisodesCount,
      items: extractedList,
    });
  } catch (error: any) {
    console.error('Batch import error:', error);
    return NextResponse.json({ error: 'Lỗi máy chủ khi xử lý dữ liệu hàng loạt: ' + (error?.message || '') }, { status: 500 });
  }
}
