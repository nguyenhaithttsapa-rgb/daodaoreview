import { NextResponse } from 'next/server';
import { getCloudflareEnv, R2Bucket } from '@/lib/cfEnv';
import { generateAdSenseEditorialArticleAsync } from '@/lib/adsenseArticleGenerator';
import { checkEpisodeEmbedHealthAsync } from '@/lib/deadLinkDoctor';
import { getSlugShardKey, WatchSeriesPayload } from '@/lib/r2Store';
import { getAllSeries } from '@/lib/store';
import { SeoArticle, Series } from '@/types/video';

export const dynamic = 'force-dynamic';

const STATUS_R2_KEY = 'data/adsense-backfill-status.json';
const INDEX_R2_KEY = 'data/seo-articles-index.json';
const ADMIN_ARTICLES_R2_KEY = 'data/admin-seo-articles.json';

async function readR2Json<T>(r2: R2Bucket | undefined, key: string, fallback: T): Promise<T> {
  if (!r2) return fallback;
  try {
    const obj = await r2.get(key);
    if (obj) return await obj.json<T>();
  } catch {}
  return fallback;
}

async function writeR2Json(
  r2: R2Bucket | undefined,
  key: string,
  data: unknown,
  cacheControl?: string
): Promise<void> {
  if (!r2) return;
  await r2.put(key, JSON.stringify(data), {
    httpMetadata: {
      contentType: 'application/json; charset=utf-8',
      ...(cacheControl ? { cacheControl } : {}),
    },
  });
}

async function computeLiveCoverageSummary(r2: R2Bucket | undefined) {
  const [compactList, statusReport, seoIndex, adminArticlesMap] = await Promise.all([
    r2 ? readR2Json<Series[]>(r2, 'data/series-compact.json', []) : Promise.resolve(getAllSeries()),
    readR2Json<any>(r2, STATUS_R2_KEY, null),
    readR2Json<Array<{ slug: string }>>(r2, INDEX_R2_KEY, []),
    readR2Json<Record<string, SeoArticle>>(r2, ADMIN_ARTICLES_R2_KEY, {}),
  ]);

  const totalCatalog = compactList.length || statusReport?.totalCatalog || 4899;
  const coveredSlugSet = new Set<string>();
  for (const it of seoIndex || []) {
    if (it?.slug) coveredSlugSet.add(it.slug);
  }
  for (const k of Object.keys(adminArticlesMap || {})) {
    if (k) coveredSlugSet.add(k);
  }
  for (const g of statusReport?.recentGenerated || []) {
    if (g?.slug) coveredSlugSet.add(g.slug);
  }

  const coveredCount = Math.max(coveredSlugSet.size, Number(statusReport?.coveredCount || 0));
  const targetPct = Number(statusReport?.targetPct || 45);
  const targetCount = Math.ceil((totalCatalog * targetPct) / 100);
  const coveragePct = totalCatalog > 0 ? Number(((coveredCount / totalCatalog) * 100).toFixed(2)) : 0;

  return {
    totalCatalog,
    coveredCount,
    coveragePct,
    targetPct,
    targetCount,
    remainingToTarget: Math.max(0, targetCount - coveredCount),
    dailyWrittenCount: statusReport?.dailyWrittenCount || 0,
    dailyCap: statusReport?.dailyCap || 135,
    quotaPausedToday: Boolean(statusReport?.quotaPausedToday),
    state: statusReport?.state || 'active',
    tierBreakdown: statusReport?.tierBreakdown || null,
    recentGenerated: Array.isArray(statusReport?.recentGenerated)
      ? statusReport.recentGenerated.slice(0, 12)
      : [],
    updatedAt: statusReport?.updatedAt || null,
    compactList,
    coveredSlugSet,
    adminArticlesMap,
    statusReport,
  };
}

export async function GET() {
  try {
    const { R2_BUCKET } = getCloudflareEnv();
    const summary = await computeLiveCoverageSummary(R2_BUCKET);
    return NextResponse.json({
      success: true,
      totalCatalog: summary.totalCatalog,
      coveredCount: summary.coveredCount,
      coveragePct: summary.coveragePct,
      targetPct: summary.targetPct,
      targetCount: summary.targetCount,
      remainingToTarget: summary.remainingToTarget,
      dailyWrittenCount: summary.dailyWrittenCount,
      dailyCap: summary.dailyCap,
      quotaPausedToday: summary.quotaPausedToday,
      state: summary.state,
      tierBreakdown: summary.tierBreakdown,
      recentGenerated: summary.recentGenerated,
      updatedAt: summary.updatedAt,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: 'Lỗi tải tiến độ độ phủ AdSense: ' + (err?.message || '') },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const batchCount = Math.min(4, Math.max(1, Number(body?.count) || 3));
    const { R2_BUCKET, AI } = getCloudflareEnv();

    const summary = await computeLiveCoverageSummary(R2_BUCKET);
    const { compactList, coveredSlugSet, adminArticlesMap } = summary;

    // Chọn ra các bộ phim ưu tiên cao nhất chưa có bài chuyên sâu (Trang chủ / nhiều tập / YouTube / lượt xem cao)
    const uncovered = compactList
      .map((s, idx) => {
        const isYt = s.episodes?.[0]?.platform === 'youtube' || (s.episodes?.[0]?.embedUrl || '').includes('youtube');
        const score =
          (idx < 48 ? 10000 : idx < 300 ? 6000 : 0) +
          (isYt ? 3000 : 0) +
          ((s.totalEpisodes || 1) >= 2 ? 1500 : 0) +
          Math.min(2500, Math.floor((s.totalViews || 0) / 30));
        return { s, idx, score };
      })
      .filter((x) => x.s?.slug && !coveredSlugSet.has(x.s.slug))
      .sort((a, b) => b.score - a.score);

    const writtenItems: any[] = [];
    let quotaPaused = false;

    for (const cand of uncovered.slice(0, batchCount * 3)) {
      if (writtenItems.length >= batchCount) break;
      const s = cand.s;

      // Kiểm tra trong shard xem đã có bài chưa để tránh viết trùng
      let shardMap: Record<string, WatchSeriesPayload> = {};
      const shardKey = getSlugShardKey(s.slug);
      if (R2_BUCKET) {
        shardMap = await readR2Json<Record<string, WatchSeriesPayload>>(R2_BUCKET, shardKey, {});
        if (shardMap[s.slug]?.seoArticle) {
          coveredSlugSet.add(s.slug);
          continue;
        }
      }

      const fullSeries = shardMap[s.slug]?.series || s;
      const ep0 = fullSeries.episodes?.[0];
      const aliveCheck = await checkEpisodeEmbedHealthAsync(ep0);
      if (!aliveCheck.alive) continue;

      const gen = await generateAdSenseEditorialArticleAsync(AI, {
        slug: fullSeries.slug,
        title: fullSeries.title,
        rawDescription: fullSeries.description || '',
        channelName: fullSeries.channelName || 'Đao Đao Review',
        categories: fullSeries.categories || ['Hoạt Hình 3D', 'Tu Tiên'],
        duration: ep0?.duration || '45:00',
        totalEpisodes: fullSeries.totalEpisodes || fullSeries.episodes?.length || 1,
        preferFastModel: true,
        strictAiOnly: true,
      });

      if (gen.source === 'ai-quota-paused' || !gen.article) {
        quotaPaused = true;
        break;
      }

      // Lưu bài mới lên R2 (articles/{slug}.json + shard + admin-seo-articles.json để sync_to_r2.mjs kéo ngược về local seo_articles.json!) — KHÔNG CHẠM VÀO BẤT KỲ URL NÀO!
      adminArticlesMap[fullSeries.slug] = gen.article;
      coveredSlugSet.add(fullSeries.slug);

      const writes: Promise<unknown>[] = [
        writeR2Json(R2_BUCKET, `articles/${fullSeries.slug}.json`, gen.article, 'public, max-age=300'),
      ];
      if (R2_BUCKET && shardMap[fullSeries.slug]) {
        shardMap[fullSeries.slug] = {
          ...shardMap[fullSeries.slug],
          seoArticle: gen.article,
        };
        writes.push(writeR2Json(R2_BUCKET, shardKey, shardMap));
      }
      await Promise.all(writes);

      writtenItems.push({
        slug: fullSeries.slug,
        title: fullSeries.title,
        tier: cand.idx < 300 ? 1 : 2,
        wordCount: gen.wordCount,
        archetypeId: gen.archetypeId,
        modelUsed: gen.modelUsed,
        headline: gen.article.headline,
        generatedAt: new Date().toISOString(),
      });
    }

    if (writtenItems.length > 0 && R2_BUCKET) {
      await writeR2Json(R2_BUCKET, ADMIN_ARTICLES_R2_KEY, adminArticlesMap);
    }

    const newCoveredCount = Math.max(
      coveredSlugSet.size,
      summary.coveredCount + writtenItems.length
    );
    const newPct =
      summary.totalCatalog > 0
        ? Number(((newCoveredCount / summary.totalCatalog) * 100).toFixed(2))
        : 0;
    const mergedRecent = [...writtenItems, ...(summary.recentGenerated || [])].slice(0, 15);

    if (R2_BUCKET) {
      await writeR2Json(
        R2_BUCKET,
        STATUS_R2_KEY,
        {
          ...(summary.statusReport || {}),
          totalCatalog: summary.totalCatalog,
          coveredCount: newCoveredCount,
          coveragePct: newPct,
          targetPct: summary.targetPct,
          targetCount: summary.targetCount,
          remainingToTarget: Math.max(0, summary.targetCount - newCoveredCount),
          quotaPausedToday: quotaPaused,
          recentGenerated: mergedRecent,
          updatedAt: new Date().toISOString(),
        },
        'public, max-age=30'
      );
    }

    return NextResponse.json({
      success: true,
      writtenCount: writtenItems.length,
      quotaPaused,
      coveredCount: newCoveredCount,
      coveragePct: newPct,
      targetPct: summary.targetPct,
      targetCount: summary.targetCount,
      remainingToTarget: Math.max(0, summary.targetCount - newCoveredCount),
      recentGenerated: mergedRecent,
      message:
        writtenItems.length > 0
          ? `✍️ Đã viết & xuất bản trực tiếp ${writtenItems.length} bài phân tích chuyên sâu 550–750 từ (100% LLM độc bản, giữ nguyên 100% URL)! Độ phủ mới: ${newCoveredCount}/${summary.totalCatalog} (${newPct}%).`
          : quotaPaused
          ? '⏸ Hạn mức 10.000 Neurons miễn phí hôm nay trên Cloudflare Workers AI vừa chạm trần — hệ thống tự động tạm nghỉ chờ reset lúc 07:00 sáng (00:00 UTC) để bảo đảm 100% bài viết đều là văn bản AI độc bản (tuyệt đối không chèn văn mẫu lặp lại)!'
          : 'Không tìm thấy phim mới cần viết trong lô này.',
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: 'Lỗi khi viết lô bài AdSense: ' + (err?.message || '') },
      { status: 500 }
    );
  }
}
