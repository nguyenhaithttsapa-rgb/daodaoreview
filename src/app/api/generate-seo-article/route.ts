import { NextRequest, NextResponse } from 'next/server';
import { getCloudflareEnv } from '@/lib/cfEnv';
import { generateAdSenseEditorialArticleAsync } from '@/lib/adsenseArticleGenerator';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      slug,
      title,
      description,
      channelName,
      duration,
      totalEpisodes,
      categories,
      latestEpisodeLabel,
      preferFastModel = false,
      strictAiOnly = false,
    } = body || {};

    if (!slug || !title) {
      return NextResponse.json({ success: false, error: 'Missing slug or title' }, { status: 400 });
    }

    const { AI } = getCloudflareEnv();
    const result = await generateAdSenseEditorialArticleAsync(AI, {
      slug: String(slug),
      title: String(title),
      rawDescription: description ? String(description) : '',
      channelName: channelName ? String(channelName) : 'Đao Đao Review',
      duration: duration ? String(duration) : '45:00',
      totalEpisodes: Number(totalEpisodes) || 1,
      categories: Array.isArray(categories) ? categories : ['Hoạt Hình 3D', 'Tu Tiên'],
      latestEpisodeLabel: latestEpisodeLabel ? String(latestEpisodeLabel) : undefined,
      preferFastModel: Boolean(preferFastModel),
      strictAiOnly: Boolean(strictAiOnly),
    });

    if (strictAiOnly && (!result.article || result.source !== 'workers-ai')) {
      return NextResponse.json(
        {
          success: false,
          quotaPaused: true,
          source: result.source,
          archetypeId: result.archetypeId,
          error: 'Workers AI daily free neuron quota temporarily paused — waiting for next window to guarantee 100% unique LLM content.',
        },
        { status: 429 }
      );
    }

    return NextResponse.json({
      success: true,
      source: result.source,
      wordCount: result.wordCount,
      archetypeId: result.archetypeId,
      modelUsed: result.modelUsed,
      article: result.article,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Generation error' },
      { status: 500 }
    );
  }
}
