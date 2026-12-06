import { NextResponse } from 'next/server';
import { adminDeleteEpisodeAsync } from '@/lib/r2Admin';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { seriesId, episodeId } = body;

    if (!seriesId || !episodeId) {
      return NextResponse.json({ error: 'Thiếu seriesId hoặc episodeId' }, { status: 400 });
    }

    const res = await adminDeleteEpisodeAsync(seriesId, episodeId);
    if (res === 'series_not_found') {
      return NextResponse.json({ error: 'Không tìm thấy bộ phim' }, { status: 404 });
    }
    if (res === 'episode_not_found') {
      return NextResponse.json({ error: 'Không tìm thấy tập phim' }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: 'Đã xóa tập phim thành công!' });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Lỗi khi xóa tập' }, { status: 500 });
  }
}
