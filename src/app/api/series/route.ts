import { NextResponse } from 'next/server';
import {
  adminCreateSeriesAsync,
  adminGetSeriesDetailAsync,
  adminUpdateSeriesAsync,
} from '@/lib/r2Admin';
import { getSeriesApiPayloadAsync } from '@/lib/r2Store';
import { slugify } from '@/lib/parser';
import { Series } from '@/types/video';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import { getCloudflareEnv } from '@/lib/cfEnv';
import { countWords, enrichMovieSummaryWithAI } from '@/lib/summaryEnricher';
import { generateAdSenseEditorialArticleAsync } from '@/lib/adsenseArticleGenerator';
import { pingIndexNowUrlsAsync } from '@/lib/indexNow';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const slug = searchParams.get('slug');
  if (slug) {
    const detail = await adminGetSeriesDetailAsync(slug);
    if (!detail) {
      return NextResponse.json({ error: 'Không tìm thấy bộ phim' }, { status: 404 });
    }
    return NextResponse.json(detail, {
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  const isCompact = searchParams.get('compact') === '1';
  const isAdmin = searchParams.get('admin') === '1';
  const payload = await getSeriesApiPayloadAsync(isCompact);

  return new NextResponse(payload, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': isCompact && !isAdmin ? 'public, max-age=30, s-maxage=60' : 'no-store',
    },
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { title, description, thumbnail, channelName, categories } = body;

    if (!title) {
      return NextResponse.json({ error: 'Tiêu đề không được để trống' }, { status: 400 });
    }

    const cleanTitle = title.trim();
    const slug = slugify(cleanTitle) + '-' + Math.floor(Math.random() * 1000);
    const cats = Array.isArray(categories) && categories.length ? categories : ['Tu Tiên'];
    const chName = channelName || 'Admin Review';
    const aiBinding = getCloudflareEnv().AI;

    const finalDescription =
      description && countWords(description) >= 90
        ? description.trim()
        : (
            await enrichMovieSummaryWithAI(aiBinding, {
              title: cleanTitle,
              rawDescription: description || '',
              channelName: chName,
              categories: cats,
              slug,
            })
          ).description;

    const adsenseRes = await generateAdSenseEditorialArticleAsync(aiBinding, {
      slug,
      title: cleanTitle,
      rawDescription: finalDescription,
      channelName: chName,
      categories: cats,
      duration: '45:00',
      totalEpisodes: 1,
    });

    const newSeries: Series = {
      id: 'series-' + Date.now(),
      slug,
      title: cleanTitle,
      description: finalDescription,
      thumbnail: getSafeThumbnail(thumbnail, cleanTitle),
      channelName: chName,
      categories: cats,
      totalEpisodes: 0,
      featured: false,
      updatedAt: new Date().toISOString().split('T')[0],
      episodes: [],
    };

    const saved = await adminCreateSeriesAsync(newSeries, adsenseRes.article);
    await pingIndexNowUrlsAsync([
      'https://daodaoreview.com/',
      'https://daodaoreview.com/priority-sitemap.xml',
      'https://daodaoreview.com/feed.xml',
      `https://daodaoreview.com/watch/${saved.slug}`,
    ]);
    return NextResponse.json(saved, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Lỗi server khi thêm bộ phim: ' + (error?.message || '') },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { id, title, categories, description } = body;

    if (!id || !title) {
      return NextResponse.json({ error: 'Thiếu ID hoặc tiêu đề phim' }, { status: 400 });
    }

    const updated = await adminUpdateSeriesAsync(id, {
      title: title.trim(),
      slug: slugify(title) + '-' + id.slice(-4),
      categories: categories || undefined,
      description: description || undefined,
    });

    if (!updated) {
      return NextResponse.json({ error: 'Không tìm thấy bộ phim' }, { status: 404 });
    }

    return NextResponse.json({ success: true, series: updated });
  } catch (error: any) {
    return NextResponse.json({ error: 'Lỗi khi sửa bộ phim: ' + error?.message }, { status: 500 });
  }
}
