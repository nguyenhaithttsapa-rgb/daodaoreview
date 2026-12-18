import { NextResponse } from 'next/server';
import {
  getDeadLinkDoctorStatusAsync,
  manualReplaceDeadSeriesWithYoutubeAsync,
  scanAndHealDeadLinksBatchAsync,
} from '@/lib/deadLinkDoctor';
import { searchCleanVietnameseYoutubeCandidatesAsync } from '@/lib/youtubeFallback';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const status = await getDeadLinkDoctorStatusAsync();
    return NextResponse.json({
      success: true,
      ...status,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: 'Lỗi tải trạng thái Bot Bác Sĩ: ' + (error?.message || '') },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || 'scan');

    if (action === 'replace') {
      const { seriesId, slug, candidate } = body || {};
      if (!slug || !candidate?.videoId) {
        return NextResponse.json(
          { success: false, error: 'Thiếu slug bộ phim hoặc video YouTube thay thế' },
          { status: 400 }
        );
      }

      const res = await manualReplaceDeadSeriesWithYoutubeAsync({
        seriesId: String(seriesId || ''),
        slug: String(slug),
        candidate,
      });

      return NextResponse.json({
        success: true,
        cursor: res.cursor,
        message: `✅ Đã thay nguồn YouTube chất lượng ("${candidate.title}") cho phim "/watch/${slug}" thành công (giữ nguyên 100% URL Google)!`,
      });
    }

    if (action === 'search_youtube') {
      const query = String(body?.query || '').trim();
      const minDurationSec = typeof body?.minDurationSec === 'number' ? body.minDurationSec : 1800;
      if (query.length < 2) {
        return NextResponse.json(
          { success: false, error: 'Vui lòng nhập tên phim cần tìm trên YouTube' },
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
        candidates,
      });
    }

    const result = await scanAndHealDeadLinksBatchAsync({
      batchSize: body?.batchSize,
      direction: body?.direction,
      keyword: body?.keyword,
      autoReplace: body?.autoReplace,
      resetCursor: body?.resetCursor,
    });

    const msgParts: string[] = [
      `Đã kiểm tra ${result.scannedCount} bộ phim (${result.healthyCount} đang phát tốt`,
    ];
    if (result.deadCount > 0) {
      msgParts.push(
        `phát hiện ${result.deadCount} link chết: tự thay YouTube ${result.healedYoutubeCount} bộ, chuyển tập dự phòng ${result.healedBackupCount} bộ, chờ chọn tay ${result.needsManualCount} bộ)`
      );
    } else {
      msgParts.push('0 link chết trong lô này)');
    }

    return NextResponse.json({
      success: true,
      ...result,
      message: `🩺 ${msgParts.join(' • ')}!`,
    });
  } catch (error: any) {
    console.error('Dead-Link Doctor bot error:', error);
    return NextResponse.json(
      { success: false, error: 'Lỗi khi Bot quét link chết: ' + (error?.message || '') },
      { status: 500 }
    );
  }
}
