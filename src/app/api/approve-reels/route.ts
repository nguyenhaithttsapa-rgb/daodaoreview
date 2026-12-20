import { NextResponse } from 'next/server';
import { adminCreateSeriesAsync, adminRegisterChannelAsync } from '@/lib/r2Admin';
import { resolveFacebookVideoUrlAsync } from '@/lib/facebookResolver';
import { getSeriesApiPayloadAsync } from '@/lib/r2Store';
import { slugify } from '@/lib/parser';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import { getCloudflareEnv } from '@/lib/cfEnv';
import { countWords, enrichMovieSummaryWithAI } from '@/lib/summaryEnricher';
import { generateAdSenseEditorialArticleAsync } from '@/lib/adsenseArticleGenerator';
import { pingIndexNowUrlsAsync } from '@/lib/indexNow';
import { SeoArticle, Series } from '@/types/video';

export async function POST(req: Request) {
  try {
    const { items, channelName } = await req.json();

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'Không có video nào được chọn để duyệt' }, { status: 400 });
    }

    const payload = await getSeriesApiPayloadAsync(true);
    const db: Series[] =
      typeof payload === 'string' ? JSON.parse(payload) : await new Response(payload).json();

    let addedCount = 0;
    const approvedUrls: string[] = [];
    const effectiveChannelName = channelName?.trim() || 'Đại Đạo Review';

    for (const item of items) {
      const cleanId = item.id || Date.now().toString().slice(-6);

      const exists = db.some((s) =>
        s.episodes?.some(
          (ep) => ep.originalUrl && (ep.originalUrl === item.url || ep.originalUrl.includes(cleanId))
        )
      );
      if (exists) continue;

      const cat = item.category || 'Tu Tiên';
      const title = item.title.trim();
      const slug = slugify(title) + '-' + cleanId.slice(-4);
      const posterImg = getSafeThumbnail(item.poster, cleanId || title);
      const effectiveItemChannel = item.channelName?.trim() || effectiveChannelName;
      const finalDescription =
        item.description && countWords(item.description) >= 95
          ? item.description.trim()
          : (
              await enrichMovieSummaryWithAI(getCloudflareEnv().AI, {
                title,
                rawDescription: item.description || '',
                channelName: effectiveItemChannel,
                categories: [cat, 'Hoạt Hình 3D', 'Reels'],
                duration: item.duration || '30:00',
                slug,
              })
            ).description;

      const newFilm: Series = {
        id: 'series-2am-' + cleanId,
        slug,
        title,
        description: finalDescription,
        thumbnail: posterImg,
        channelName: effectiveItemChannel,
        categories: [cat, 'Hoạt Hình 3D', 'Reels'],
        totalEpisodes: 1,
        featured: false,
        updatedAt: new Date().toISOString().split('T')[0],
        episodes: [
          {
            id: 'ep-2am-' + cleanId,
            seriesId: 'series-2am-' + cleanId,
            partNumber: 1,
            title,
            originalUrl: item.url,
            embedUrl:
              item.embedUrl ||
              (item.url.includes('youtube.com') || item.url.includes('youtu.be')
                ? `https://www.youtube.com/embed/${cleanId.replace(/^yt_/, '')}?rel=0&iv_load_policy=3&modestbranding=1`
                : 'https://www.facebook.com/plugins/video.php?href=' +
                  encodeURIComponent(item.url) +
                  '&show_text=0&autoplay=0'),
            platform:
              item.platform ||
              (item.url.includes('youtube.com') || item.url.includes('youtu.be') ? 'youtube' : 'facebook'),
            aspectRatio:
              item.aspectRatio ||
              (item.url.includes('youtube.com') || item.url.includes('youtu.be')
                ? '16:9'
                : item.url.includes('/reel/')
                  ? '9:16'
                  : '16:9'),
            duration: item.duration || '30:00',
            thumbnail: posterImg,
            viewsCount: 15000 + Math.floor(Math.random() * 85000),
            publishedAt: new Date().toISOString().split('T')[0],
          },
        ],
      };

      const aiBinding = getCloudflareEnv().AI;
      let finalSeoArticle: SeoArticle | null =
        item.seoArticle && Array.isArray(item.seoArticle.blocks) && item.seoArticle.blocks.length >= 2
          ? {
              ...item.seoArticle,
              slug,
              updatedAt: new Date().toISOString().split('T')[0],
            }
          : null;

      if (!finalSeoArticle) {
        const genArt = await generateAdSenseEditorialArticleAsync(aiBinding, {
          slug,
          title,
          rawDescription: finalDescription,
          channelName: effectiveItemChannel,
          categories: [cat, 'Hoạt Hình 3D'],
          duration: item.duration || '30:00',
          totalEpisodes: 1,
        });
        finalSeoArticle = genArt.article;
      }

      await adminCreateSeriesAsync(newFilm, finalSeoArticle);
      db.unshift(newFilm);
      approvedUrls.push(`https://daodaoreview.com/watch/${newFilm.slug}`);
      addedCount++;

      // Tự động đưa kênh Facebook nguồn của phim vừa duyệt vào danh sách cào nhẹ trên R2 (kể cả khi tập vừa duyệt được cứu qua YouTube)
      if (newFilm.episodes[0]?.platform === 'facebook' || (item.channelUrl && item.channelUrl.includes('facebook.com'))) {
        let chUrl = (item.channelUrl || '').trim();
        let chName = newFilm.channelName;
        if (!chUrl && item.url) {
          try {
            const resolved = await resolveFacebookVideoUrlAsync(item.url);
            chUrl = resolved.channelDirectUrl;
            if ((!chName || chName === 'Đại Đạo Review') && resolved.detectedChannelName) {
              chName = resolved.detectedChannelName;
            }
          } catch {}
        }
        if (chUrl) {
          await adminRegisterChannelAsync({
            name: chName,
            directUrl: chUrl,
            category: cat,
          }).catch(() => false);
        }
      }
    }

    if (addedCount > 0) {
      await pingIndexNowUrlsAsync([
        'https://daodaoreview.com/',
        'https://daodaoreview.com/priority-sitemap.xml',
        'https://daodaoreview.com/feed.xml',
        ...approvedUrls,
      ]);
    }

    return NextResponse.json({
      success: true,
      addedCount,
      message: `🎉 Đã duyệt và đưa thành công ${addedCount} video lên trang chính website!`,
    });
  } catch (error: any) {
    console.error('Lỗi khi duyệt video:', error);
    return NextResponse.json({ error: 'Lỗi khi lưu video duyệt: ' + error?.message }, { status: 500 });
  }
}
