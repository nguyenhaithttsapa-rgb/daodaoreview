import { NextResponse } from 'next/server';
import { getCloudflareEnv } from '@/lib/cfEnv';
import { countWords, enrichMovieSummaryWithAI } from '@/lib/summaryEnricher';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const title = String(body?.title || '').trim();
    if (!title || title.length < 4) {
      return NextResponse.json({ error: 'Thiếu tiêu đề phim hợp lệ' }, { status: 400 });
    }

    const rawDescription = typeof body?.rawDescription === 'string' ? body.rawDescription : '';
    if (countWords(rawDescription) >= 100 && countWords(rawDescription) <= 220 && !body?.force) {
      return NextResponse.json({
        success: true,
        description: rawDescription.trim(),
        wordCount: countWords(rawDescription),
        source: 'existing',
      });
    }

    const { AI } = getCloudflareEnv();
    const enriched = await enrichMovieSummaryWithAI(AI, {
      title,
      rawDescription,
      channelName: typeof body?.channelName === 'string' ? body.channelName : undefined,
      categories: Array.isArray(body?.categories) ? body.categories : undefined,
      duration: typeof body?.duration === 'string' ? body.duration : undefined,
      totalEpisodes: typeof body?.totalEpisodes === 'number' ? body.totalEpisodes : undefined,
      slug: typeof body?.slug === 'string' ? body.slug : undefined,
    });

    return NextResponse.json({
      success: true,
      description: enriched.description,
      wordCount: enriched.wordCount,
      source: enriched.source,
      ...(body?.debug ? { debugNote: enriched.debugNote, hasAiBinding: Boolean(AI) } : {}),
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Không thể tạo tóm tắt nội dung: ' + (error?.message || String(error)) },
      { status: 500 }
    );
  }
}
