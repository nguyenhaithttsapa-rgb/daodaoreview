import { Series, Episode } from '@/types/video';
import { INITIAL_SERIES } from '@/data/seed';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import fs from 'fs';
import path from 'path';

const DATA_FILE = path.join(process.cwd(), 'src', 'data', 'database.json');

interface StoreCache {
  mtimeMs: number;
  seriesList: Series[];
  slugMap: Map<string, Series>;
  fullJson: string | null;
  compactJson: string | null;
}

const cache: StoreCache = {
  mtimeMs: -1,
  seriesList: [],
  slugMap: new Map(),
  fullJson: null,
  compactJson: null,
};

/** Chuẩn hóa toàn bộ đường dẫn thumbnail sang /api/thumbnail/{id} và tính sẵn totalViews. */
function normalizeSeriesList(list: Series[]): Series[] {
  return list.map((s) => {
    const seed = s.id || s.title || '';
    const safeThumb = getSafeThumbnail(s.thumbnail || (s as any).coverImage, seed);
    let totalViews = 0;
    const normalizedEpisodes = Array.isArray(s.episodes)
      ? s.episodes.map((ep) => {
          totalViews += ep.viewsCount || 0;
          return {
            ...ep,
            thumbnail: getSafeThumbnail(ep.thumbnail || safeThumb, ep.id || ep.originalUrl || seed),
          };
        })
      : [];

    return {
      ...s,
      thumbnail: safeThumb,
      totalViews,
      ...((s as any).coverImage !== undefined ? { coverImage: safeThumb } : {}),
      episodes: normalizedEpisodes,
    };
  });
}

function rebuildIndexes(list: Series[], mtimeMs: number) {
  cache.seriesList = list;
  cache.mtimeMs = mtimeMs;
  cache.slugMap = new Map(list.map((s) => [s.slug, s]));
  cache.fullJson = null;
  cache.compactJson = null;
}

function getFileMtimeMs(): number {
  try {
    return fs.statSync(DATA_FILE).mtimeMs;
  } catch {
    return -1;
  }
}

function readData(): Series[] {
  const currentMtime = getFileMtimeMs();
  if (cache.seriesList.length > 0 && currentMtime !== -1 && currentMtime === cache.mtimeMs) {
    return cache.seriesList;
  }

  try {
    if (currentMtime !== -1) {
      const content = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) {
        const normalized = normalizeSeriesList(parsed);
        rebuildIndexes(normalized, currentMtime);
        return cache.seriesList;
      }
    }
  } catch (error) {
    console.error('Error reading data file:', error);
    if (cache.seriesList.length > 0) {
      return cache.seriesList;
    }
  }

  const fallback = normalizeSeriesList(INITIAL_SERIES);
  rebuildIndexes(fallback, currentMtime);
  return cache.seriesList;
}

function writeData(data: Series[]) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
    rebuildIndexes(data, getFileMtimeMs());
  } catch (error) {
    console.error('Error writing data file:', error);
  }
}

export function getAllSeries(): Series[] {
  return readData();
}

export function getSeriesBySlug(slug: string): Series | undefined {
  readData();
  return cache.slugMap.get(slug);
}

/** Trả về chuỗi JSON đầy đủ đã cache theo mtimeMs (phục vụ /api/series cho trang Admin). */
export function getFullSeriesJson(): string {
  const list = readData();
  if (!cache.fullJson) {
    cache.fullJson = JSON.stringify(list);
  }
  return cache.fullJson;
}

/** Trả về chuỗi JSON rút gọn đã cache theo mtimeMs (phục vụ trang chủ để giảm tải RAM/băng thông). */
export function getCompactSeriesJson(): string {
  const list = readData();
  if (!cache.compactJson) {
    const compact = list.map((s) => {
      const eps = Array.isArray(s.episodes) ? s.episodes : [];
      const compactEps: Episode[] = [];
      if (eps[0]) {
        compactEps.push(eps[0]);
      }
      for (let i = 1; i < eps.length; i++) {
        if (eps[i].aspectRatio === '9:16') {
          compactEps.push(eps[i]);
        }
      }
      return {
        id: s.id,
        slug: s.slug,
        title: s.title,
        description: s.description ? s.description.slice(0, 140) : '',
        thumbnail: s.thumbnail,
        channelName: s.channelName,
        categories: s.categories || [],
        genres: (s as any).genres || [],
        totalEpisodes: s.totalEpisodes || eps.length || 1,
        totalViews: s.totalViews || 0,
        updatedAt: s.updatedAt,
        episodes: compactEps,
      };
    });
    cache.compactJson = JSON.stringify(compact);
  }
  return cache.compactJson;
}

export function addSeries(newSeries: Series): Series {
  const list = readData();
  list.unshift(newSeries);
  writeData(list);
  return newSeries;
}

export function addEpisodeToSeries(seriesId: string, episode: Episode): boolean {
  const list = readData();
  const series = list.find((s) => s.id === seriesId);
  if (!series) return false;

  series.episodes.push(episode);
  // Sắp xếp tự động các tập từ nhỏ đến lớn (Part 1, Part 2, Part 3...)
  series.episodes.sort((a, b) => a.partNumber - b.partNumber);
  series.totalEpisodes = series.episodes.length;
  series.updatedAt = new Date().toISOString().split('T')[0];
  writeData(list);
  return true;
}

export function deleteSeries(seriesId: string): boolean {
  const list = readData();
  const filtered = list.filter((s) => s.id !== seriesId);
  if (filtered.length !== list.length) {
    writeData(filtered);
    return true;
  }
  return false;
}

export function updateAllSeries(newList: Series[]): void {
  writeData(normalizeSeriesList(newList));
}

export function updateSeries(seriesId: string, updates: Partial<Series>): Series | null {
  const list = readData();
  const index = list.findIndex((s) => s.id === seriesId);
  if (index === -1) return null;

  list[index] = {
    ...list[index],
    ...updates,
    updatedAt: new Date().toISOString().split('T')[0],
  };

  if (updates.title && list[index].episodes?.length) {
    list[index].episodes.forEach((ep) => {
      ep.title = updates.title!;
    });
  }

  writeData(list);
  return list[index];
}
