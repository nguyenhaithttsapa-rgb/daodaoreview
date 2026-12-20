export const INDEXNOW_HOST = 'daodaoreview.com';
export const INDEXNOW_KEY = '5d1a03a3348433d435e89b34514de8f0';
export const INDEXNOW_KEY_LOCATION = `https://${INDEXNOW_HOST}/${INDEXNOW_KEY}.txt`;

function normalizeIndexNowUrls(urls: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of urls) {
    const u = String(raw || '').trim();
    if (!u || !u.startsWith(`https://${INDEXNOW_HOST}`)) continue;
    if (!seen.has(u)) {
      seen.add(u);
      out.push(u);
    }
    if (out.length >= 1000) break;
  }
  return out;
}

async function postSingleIndexNow(endpoint: string, payload: Record<string, unknown>): Promise<number> {
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(6000),
    });
    return res.status;
  } catch {
    return 0;
  }
}

export async function pingIndexNowUrlsAsync(
  urls: string[]
): Promise<{ bingStatus: number; globalStatus: number }> {
  const urlList = normalizeIndexNowUrls(urls);
  if (urlList.length === 0) {
    return { bingStatus: 0, globalStatus: 0 };
  }

  const payload = {
    host: INDEXNOW_HOST,
    key: INDEXNOW_KEY,
    keyLocation: INDEXNOW_KEY_LOCATION,
    urlList,
  };

  const [bingStatus, globalStatus] = await Promise.all([
    postSingleIndexNow('https://www.bing.com/indexnow', payload),
    postSingleIndexNow('https://api.indexnow.org/indexnow', payload),
  ]);

  return { bingStatus, globalStatus };
}
