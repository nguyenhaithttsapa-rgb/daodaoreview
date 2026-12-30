import { useState, useEffect, useCallback } from 'react';
import { Series } from '@/types/video';

export interface SavedItem {
  seriesId: string;
  slug: string;
  title: string;
  thumbnail: string;
  savedAt: number;
  lastPart?: number;
}

const LIBRARY_SYNC_EVENT = 'ddr:library-updated';

function readStorageList(key: string): SavedItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function useUserLibrary() {
  const [favorites, setFavorites] = useState<SavedItem[]>([]);
  const [history, setHistory] = useState<SavedItem[]>([]);
  const [mounted, setMounted] = useState(false);

  const syncFromStorage = useCallback(() => {
    setFavorites(readStorageList('dao_favorites'));
    setHistory(readStorageList('dao_history'));
  }, []);

  useEffect(() => {
    setMounted(true);
    syncFromStorage();
    const onCustomSync = () => syncFromStorage();
    window.addEventListener(LIBRARY_SYNC_EVENT, onCustomSync);
    window.addEventListener('storage', onCustomSync);
    return () => {
      window.removeEventListener(LIBRARY_SYNC_EVENT, onCustomSync);
      window.removeEventListener('storage', onCustomSync);
    };
  }, [syncFromStorage]);

  const saveToLocalStorage = (key: string, data: SavedItem[]) => {
    setTimeout(() => {
      try {
        localStorage.setItem(key, JSON.stringify(data));
        window.dispatchEvent(new Event(LIBRARY_SYNC_EVENT));
      } catch {
        // Ignore storage quota errors
      }
    }, 0);
  };

  const toggleFavorite = (series: Series) => {
    const exists = favorites.some((f) => f.seriesId === series.id);
    const newFavs = exists
      ? favorites.filter((f) => f.seriesId !== series.id)
      : [
          {
            seriesId: series.id,
            slug: series.slug,
            title: series.title,
            thumbnail: series.thumbnail || '',
            savedAt: Date.now(),
          },
          ...favorites,
        ];
    setFavorites(newFavs);
    saveToLocalStorage('dao_favorites', newFavs);
  };

  const isFavorite = (seriesId: string) => {
    return favorites.some((f) => f.seriesId === seriesId);
  };

  const addToHistory = (series: Series, part: number) => {
    const filtered = history.filter((h) => h.seriesId !== series.id);
    const newHist = [
      {
        seriesId: series.id,
        slug: series.slug,
        title: series.title,
        thumbnail: series.thumbnail || '',
        savedAt: Date.now(),
        lastPart: part,
      },
      ...filtered,
    ].slice(0, 50);
    setHistory(newHist);
    saveToLocalStorage('dao_history', newHist);
  };

  const removeFromHistory = (seriesId: string) => {
    const next = history.filter((h) => h.seriesId !== seriesId);
    setHistory(next);
    saveToLocalStorage('dao_history', next);
  };

  const clearHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem('dao_history');
      window.dispatchEvent(new Event(LIBRARY_SYNC_EVENT));
    } catch {}
  };

  return {
    favorites,
    history,
    toggleFavorite,
    isFavorite,
    addToHistory,
    removeFromHistory,
    clearHistory,
    mounted,
  };
}
