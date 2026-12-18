import { NextResponse } from 'next/server';
import { getCloudflareEnv } from '@/lib/cfEnv';
import { analyzeMovieAndFindYoutubeAsync } from '@/lib/aiMovieAnalyzer';
import { generateAdSenseEditorialArticleAsync } from '@/lib/adsenseArticleGenerator';
import { enrichMovieSummaryWithAI } from '@/lib/summaryEnricher';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      rawText,
      filmNameHint,
      channelHint,
      categoryHint,
      imageDataUrl,
      minDurationSec,
      autoStageAdSense = false,
    } = body || {};

    if (!rawText?.trim() && !filmNameHint?.trim() && !imageDataUrl) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Vui lòng chọn / kéo thả / bấm Ctrl+V dán ảnh chụp màn hình video (hoặc nhập dòng tiêu đề) để AI phân tích.',
        },
        { status: 400 }
      );
    }

    const analysis = await analyzeMovieAndFindYoutubeAsync({
      rawText: rawText ? String(rawText) : '',
      filmNameHint: filmNameHint ? String(filmNameHint) : '',
      channelHint: channelHint ? String(channelHint) : '',
      imageDataUrl: imageDataUrl ? String(imageDataUrl) : undefined,
      minDurationSec: typeof minDurationSec === 'number' ? minDurationSec : 1800,
    });

    const finalCategory = (categoryHint && String(categoryHint).trim()) || analysis.category || 'Tu Tiên';
    let autoStagedItem: any = null;

    if (autoStageAdSense && analysis.candidates.length > 0) {
      const topYt = analysis.candidates[0];
      const aiBinding = getCloudflareEnv().AI;
      const baseTitle = (filmNameHint?.trim() || analysis.movieTitle || topYt.title || 'Phim Mới')
        .replace(/\(Full[^)]*\)/gi, '')
        .trim();
      const formattedTitle = `${baseTitle} (Full Trọn Bộ ${topYt.duration})`;
      const effectiveChannel =
        (channelHint && String(channelHint).trim()) ||
        topYt.channelName ||
        analysis.detectedChannel ||
        'YouTube Phim Việt';

      const enrichedSum = await enrichMovieSummaryWithAI(aiBinding, {
        title: formattedTitle,
        rawDescription: analysis.plotSummary || topYt.title,
        channelName: effectiveChannel,
        categories: [finalCategory, 'Hoạt Hình 3D', 'Phim Dài Full'],
        duration: topYt.duration,
        slug: `yt_${topYt.videoId}`,
      });

      const adSenseArt = await generateAdSenseEditorialArticleAsync(aiBinding, {
        slug: `yt_${topYt.videoId}`,
        title: formattedTitle,
        rawDescription: `${analysis.plotSummary || ''} ${enrichedSum.description}`.trim(),
        channelName: effectiveChannel,
        categories: [finalCategory, 'Hoạt Hình 3D', 'Phim Dài Full'],
        duration: topYt.duration,
        totalEpisodes: 1,
        latestEpisodeLabel: analysis.episodeOrSeasonBadge || undefined,
      });

      autoStagedItem = {
        id: `yt_${topYt.videoId}`,
        url: topYt.originalUrl,
        embedUrl: topYt.embedUrl,
        title: formattedTitle,
        description: enrichedSum.description,
        seoArticle: adSenseArt.article,
        articleWordCount: adSenseArt.wordCount,
        category: finalCategory,
        // Luôn dùng ảnh bìa HD chuẩn 16:9 gốc của video YouTube (không lấy ảnh chụp màn hình dính tab trình duyệt!)
        poster: topYt.thumbnail,
        duration: topYt.duration,
        channelName: effectiveChannel,
        channelUrl: '',
        platform: 'youtube',
        aspectRatio: '16:9',
        replacedFromBlocked: true,
      };
    }

    return NextResponse.json({
      success: true,
      analysis: {
        ...analysis,
        category: finalCategory,
      },
      autoStagedItem,
      message: analysis.movieTitle
        ? analysis.candidates.length > 0
          ? `🤖 Vision AI đã đọc ảnh nhận diện phim "${analysis.movieTitle}" (${finalCategory}), tìm thấy ${analysis.candidates.length} nguồn YouTube tiếng Việt sạch${autoStagedItem ? ` và tự động viết sẵn bài phân tích chuẩn AdSense (${autoStagedItem.articleWordCount} từ) đưa xuống Danh Sách Chờ Duyệt!` : '!'}`
          : `🤖 Vision AI đã nhận diện tên phim từ ảnh là "${analysis.movieTitle}", nhưng chưa thấy bản dài >= 30 phút cho phép nhúng trên YouTube. Bạn có thể bỏ tích ">= 30 phút" để tìm thêm các tập ngắn hơn!`
        : '⚠️ Chưa đọc được chữ tên phim rõ ràng trong ảnh này. Bạn có thể chụp rõ phần tiêu đề dưới video hoặc gõ thêm tên gợi ý.',
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: 'Lỗi khi AI phân tích ảnh chụp phim: ' + (err?.message || '') },
      { status: 500 }
    );
  }
}
