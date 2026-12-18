import { NextResponse } from 'next/server';
import { searchCleanVietnameseYoutubeCandidatesAsync } from '@/lib/youtubeFallback';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const query = String(body?.query || '').trim();
    const minDurationSec = typeof body?.minDurationSec === 'number' ? body.minDurationSec : 1800;

    if (!query || query.length < 2) {
      return NextResponse.json(
        { success: false, error: 'Vui lòng nhập tên bộ phim cần tìm nguồn YouTube tiếng Việt (tối thiểu 2 ký tự).' },
        { status: 400 }
      );
    }

    const candidates = await searchCleanVietnameseYoutubeCandidatesAsync({
      query,
      minDurationSec,
      maxResults: 6,
    });

    return NextResponse.json({
      success: true,
      query,
      count: candidates.length,
      candidates,
      message:
        candidates.length > 0
          ? `✅ Tìm thấy ${candidates.length} nguồn YouTube tiếng Việt sạch & cho phép nhúng 100%! Hãy bấm chọn nguồn phù hợp để đưa xuống khung chỉnh sửa.`
          : `⚠️ Chưa tìm thấy video YouTube tiếng Việt cho phép nhúng khớp với "${query}"${minDurationSec >= 1800 ? ' (>= 30 phút)' : ''}. Bạn có thể thử rút gọn tên phim hoặc bỏ tích lọc >= 30 phút.`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: 'Lỗi khi tìm kiếm nguồn YouTube: ' + (err?.message || '') },
      { status: 500 }
    );
  }
}
