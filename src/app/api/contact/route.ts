import { NextRequest, NextResponse } from 'next/server';
import { getCloudflareEnv } from '@/lib/cfEnv';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = String(body?.name || '').trim().slice(0, 100);
    const email = String(body?.email || '').trim().slice(0, 140);
    const topic = String(body?.topic || 'general').trim().slice(0, 60);
    const message = String(body?.message || '').trim().slice(0, 3000);

    if (!name || !email || !email.includes('@') || message.length < 10) {
      return NextResponse.json(
        { ok: false, error: 'Vui lòng nhập đầy đủ họ tên, email hợp lệ và nội dung từ 10 ký tự trở lên.' },
        { status: 400 }
      );
    }

    const record = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      name,
      email,
      topic,
      message,
    };

    const { R2_BUCKET } = getCloudflareEnv();
    if (R2_BUCKET) {
      await R2_BUCKET.put(`contacts/${record.id}.json`, JSON.stringify(record, null, 2), {
        httpMetadata: { contentType: 'application/json; charset=utf-8' },
      });
    }

    return NextResponse.json({
      ok: true,
      ticketId: record.id,
      message: 'Đã tiếp nhận phản hồi thành công. Ban biên tập sẽ phản hồi qua email trong vòng 24 giờ làm việc.',
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Không thể gửi tin nhắn lúc này, vui lòng thử lại.' },
      { status: 500 }
    );
  }
}
