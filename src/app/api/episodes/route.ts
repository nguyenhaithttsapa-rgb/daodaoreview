import { NextResponse } from 'next/server';
import { adminAddEpisodeAsync, adminGetSeriesDetailAsync } from '@/lib/r2Admin';
import { getSeriesApiPayloadAsync } from '@/lib/r2Store';
import { parseVideoUrl } from '@/lib/parser';
import { resolveFacebookVideoUrlAsync } from '@/lib/facebookResolver';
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
    const parsed = parseVideoUrl(effectiveUrl);
    const calculatedPart = partNumber ? Number(partNumber) : (detail.episodes?.length || 0) + 1;

    const newEpisode: Episode = {
      id: 'ep-' + Date.now(),
      seriesId,
      partNumber: calculatedPart,
      title: title || `Tập ${calculatedPart}`,
      originalUrl: effectiveUrl,
      embedUrl: parsed.embedUrl,
      platform: parsed.platform,
      aspectRatio: parsed.aspectRatio,
      duration: duration || '30:00',
      viewsCount: 0,
      publishedAt: new Date().toISOString().split('T')[0],
    };

    const success = await adminAddEpisodeAsync(seriesId, newEpisode);
    if (!success) {
      return NextResponse.json({ error: 'Lỗi khi lưu tập mới' }, { status: 500 });
    }

    return NextResponse.json(newEpisode, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: 'Lỗi server: ' + (error?.message || '') }, { status: 500 });
  }
}
