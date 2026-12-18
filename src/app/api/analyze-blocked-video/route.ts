import { NextResponse } from 'next/server';
import { analyzeMovieAndFindYoutubeAsync } from '@/lib/aiMovieAnalyzer';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { rawText, filmNameHint, channelHint, imageDataUrl, minDurationSec } = body || {};

    if (!rawText?.trim() && !filmNameHint?.trim() && !imageDataUrl) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Vui lòng dán dòng tiêu đề / caption từ tab Facebook hoặc dán (Ctrl+V) ảnh chụp màn hình video để AI phân tích.',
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

    return NextResponse.json({
      success: true,
      analysis,
      message: analysis.movieTitle
        ? `🤖 AI đã nhận diện phim: "${analysis.movieTitle}" (${analysis.category}) và tìm thấy ${analysis.candidates.length} nguồn YouTube tiếng Việt sạch!`
        : '⚠️ Chưa đủ thông tin chữ trong ảnh/văn bản để nhận diện tên phim. Bạn hãy gõ tên phim hoặc vài câu mô tả ngắn.',
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: 'Lỗi khi AI phân tích phim: ' + (err?.message || '') },
      { status: 500 }
    );
  }
}
