import { NextResponse } from 'next/server';
import { adminDeleteSeriesAsync } from '@/lib/r2Admin';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { seriesId } = body;

    if (!seriesId) {
      return NextResponse.json({ error: 'Thiếu seriesId' }, { status: 400 });
    }

    const deleted = await adminDeleteSeriesAsync(seriesId);
    if (!deleted) {
      return NextResponse.json({ error: 'Không tìm thấy bộ phim để xóa' }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: 'Đã xóa bộ phim thành công!' });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Lỗi khi xóa phim' }, { status: 500 });
  }
}
