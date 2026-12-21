import { NextRequest, NextResponse } from 'next/server';
import { getCloudflareEnv } from '@/lib/cfEnv';

export const dynamic = 'force-dynamic';

export interface MovieRequestItem {
  id: string;
  requestType: 'request_movie' | 'report_episode';
  movieName: string;
  referenceUrl?: string;
  note?: string;
  sourceSlug?: string;
  status: 'pending' | 'done';
  createdAt: string;
  country?: string;
}

const R2_REQUESTS_KEY = 'data/movie-requests.json';
const MAX_STORED_REQUESTS = 100;

declare global {
  // eslint-disable-next-line no-var
  var __ddrMovieRequestsFallback: MovieRequestItem[] | undefined;
}

async function readMovieRequests(): Promise<MovieRequestItem[]> {
  const { R2_BUCKET } = getCloudflareEnv();
  if (R2_BUCKET) {
    try {
      const obj = await R2_BUCKET.get(R2_REQUESTS_KEY);
      if (!obj) return [];
      const parsed = await obj.json<MovieRequestItem[]>();
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return Array.isArray(globalThis.__ddrMovieRequestsFallback)
    ? globalThis.__ddrMovieRequestsFallback
    : [];
}

async function writeMovieRequests(items: MovieRequestItem[]): Promise<void> {
  const trimmed = items.slice(0, MAX_STORED_REQUESTS);
  const { R2_BUCKET } = getCloudflareEnv();
  if (R2_BUCKET) {
    await R2_BUCKET.put(R2_REQUESTS_KEY, JSON.stringify(trimmed), {
      httpMetadata: {
        contentType: 'application/json; charset=utf-8',
        cacheControl: 'no-store',
      },
    });
    return;
  }
  globalThis.__ddrMovieRequestsFallback = trimmed;
}

// Public POST: Khán giả gửi yêu cầu phim mới hoặc báo tập mới/báo lỗi nguồn
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Honeypot chặn bot spam tự động (0ms)
    if (body?.website && String(body.website).trim().length > 0) {
      return NextResponse.json({ ok: true });
    }

    const requestType =
      body?.requestType === 'report_episode' ? 'report_episode' : 'request_movie';
    const movieName = String(body?.movieName || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160);
    const referenceUrl = String(body?.referenceUrl || '')
      .trim()
      .slice(0, 320);
    const note = String(body?.note || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 600);
    const sourceSlug = String(body?.sourceSlug || '')
      .trim()
      .slice(0, 180);

    if (movieName.length < 2) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Vui lòng nhập tên bộ phim bạn muốn yêu cầu (từ 2 ký tự trở lên).',
        },
        { status: 400 }
      );
    }

    const existing = await readMovieRequests();
    const nowMs = Date.now();
    const normalizedName = movieName.toLowerCase();

    // Chống gửi trùng lặp liên tiếp trong 5 phút
    const isDuplicateRecent = existing.some((item) => {
      if (item.status !== 'pending') return false;
      if (item.movieName.toLowerCase() !== normalizedName) return false;
      const ageMs = nowMs - new Date(item.createdAt).getTime();
      return ageMs >= 0 && ageMs < 5 * 60 * 1000;
    });

    if (isDuplicateRecent) {
      return NextResponse.json({
        ok: true,
        message: 'Yêu cầu bộ phim này đã được ghi nhận! Ban biên tập sẽ sớm cập nhật.',
      });
    }

    const country = (req.headers.get('cf-ipcountry') || '').toUpperCase().slice(0, 4);
    const newItem: MovieRequestItem = {
      id: `req_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
      requestType,
      movieName,
      referenceUrl: referenceUrl || undefined,
      note: note || undefined,
      sourceSlug: sourceSlug || undefined,
      status: 'pending',
      createdAt: new Date(nowMs).toISOString(),
      country: country || undefined,
    };

    await writeMovieRequests([newItem, ...existing]);

    return NextResponse.json({
      ok: true,
      id: newItem.id,
      message:
        requestType === 'report_episode'
          ? 'Đã gửi thông báo tập mới / kiểm tra nguồn phim tới Ban biên tập!'
          : 'Đã gửi yêu cầu phim thành công! Ban biên tập sẽ tìm bản thuyết minh/Vietsub sạch sớm nhất.',
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        ok: false,
        error: err?.message || 'Không thể gửi yêu cầu lúc này, vui lòng thử lại.',
      },
      { status: 500 }
    );
  }
}

// Admin GET (đã được bảo vệ Basic Auth bởi middleware.ts)
export async function GET() {
  const items = await readMovieRequests();
  const pendingCount = items.filter((x) => x.status === 'pending').length;
  return NextResponse.json({
    ok: true,
    pendingCount,
    total: items.length,
    items,
  });
}

// Admin PATCH: Đánh dấu đã xử lý / mở lại (bảo vệ Basic Auth bởi middleware.ts)
export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const id = String(body?.id || '').trim();
    const status = body?.status === 'pending' ? 'pending' : 'done';
    if (!id) {
      return NextResponse.json({ ok: false, error: 'Thiếu ID yêu cầu' }, { status: 400 });
    }
    const items = await readMovieRequests();
    const updated = items.map((item) =>
      item.id === id ? { ...item, status: status as 'pending' | 'done' } : item
    );
    await writeMovieRequests(updated);
    return NextResponse.json({
      ok: true,
      pendingCount: updated.filter((x) => x.status === 'pending').length,
      items: updated,
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err?.message || 'Lỗi cập nhật' }, { status: 500 });
  }
}

// Admin DELETE: Xóa 1 yêu cầu hoặc dọn toàn bộ mục đã xong (bảo vệ Basic Auth bởi middleware.ts)
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = (searchParams.get('id') || '').trim();
    const clearDone = searchParams.get('clearDone') === '1';

    const items = await readMovieRequests();
    let updated: MovieRequestItem[];
    if (clearDone) {
      updated = items.filter((x) => x.status !== 'done');
    } else if (id) {
      updated = items.filter((x) => x.id !== id);
    } else {
      return NextResponse.json({ ok: false, error: 'Thiếu tham số xóa' }, { status: 400 });
    }

    await writeMovieRequests(updated);
    return NextResponse.json({
      ok: true,
      pendingCount: updated.filter((x) => x.status === 'pending').length,
      items: updated,
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err?.message || 'Lỗi xóa yêu cầu' }, { status: 500 });
  }
}
