import { NextRequest, NextResponse } from 'next/server';
import { getCloudflareEnv } from '@/lib/cfEnv';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { slug, title, description, channelName, duration, totalEpisodes, categories } = body || {};
    if (!slug || !title) {
      return NextResponse.json({ error: 'Missing slug or title' }, { status: 400 });
    }

    const { AI } = getCloudflareEnv();
    if (!AI) {
      return NextResponse.json({ error: 'Workers AI binding unavailable' }, { status: 503 });
    }

    const systemPrompt =
      'Bạn là nhà phê bình điện ảnh hoạt hình 3D & phim ngắn thuyết minh chuyên nghiệp của Đao Đao Review. Hãy trả về ĐÚNG 1 JSON hợp lệ (không markdown ```json) phân tích bộ phim theo cấu trúc: {"headline":"...","metaDescription":"...(135-155 ký tự)","genreLabel":"...","angleLabel":"...","blocks":[{"heading":"...","paragraphs":["...(80-110 từ)","...(70-100 từ)"]},{"heading":"...","paragraphs":["..."],"bullets":["...","...","..."]},{"heading":"...","paragraphs":["..."],"infoTable":[{"label":"Tên phim","value":"..."},{"label":"Thời lượng","value":"..."},{"label":"Điểm nhấn","value":"..."}]}],"faqs":[{"question":"...","answer":"..."},{"question":"...","answer":"..."}]}. Viết tiếng Việt sắc sảo, bám sát tên nhân vật và tình tiết riêng của phim, tuyệt đối không dùng văn mẫu chung chung.';

    const userPrompt = `Phân tích bộ phim:\n- Tiêu đề: ${title}\n- Mô tả cốt truyện: ${description || ''}\n- Kênh thuyết minh: ${channelName || 'Đao Đao Review'}\n- Thời lượng: ${duration || 'Full trọn bộ'}\n- Số tập/nguồn: ${totalEpisodes || 1}\n- Thể loại: ${(categories || []).join(', ')}`;

    const aiRes = await AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      max_tokens: 1400,
      temperature: 0.45,
    });

    const rawText = String((aiRes as any)?.response || '').trim();
    const jsonStart = rawText.indexOf('{');
    const jsonEnd = rawText.lastIndexOf('}');
    if (jsonStart === -1 || jsonEnd === -1) {
      return NextResponse.json({ error: 'Invalid JSON from AI', rawText }, { status: 502 });
    }

    const parsed = JSON.parse(rawText.slice(jsonStart, jsonEnd + 1));
    return NextResponse.json({
      source: 'workers-ai',
      article: {
        slug,
        updatedAt: new Date().toISOString().slice(0, 10),
        ...parsed,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Generation error' }, { status: 500 });
  }
}
