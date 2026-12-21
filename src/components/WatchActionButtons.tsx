'use client';

import { useEffect, useState } from 'react';
import { Bookmark, BellRing, Check, Share2, ThumbsUp } from 'lucide-react';
import { Series } from '@/types/video';
import { useUserLibrary } from '@/hooks/useUserLibrary';
import { trackGaEvent } from '@/lib/analytics';
import { openMovieRequestModal } from '@/components/MovieRequestModal';
import { formatCleanHeadline } from '@/lib/titleFormatter';

interface WatchActionButtonsProps {
  series: Series;
  episodeId: string;
}

export default function WatchActionButtons({ series, episodeId }: WatchActionButtonsProps) {
  const { toggleFavorite, isFavorite, mounted } = useUserLibrary();
  const [liked, setLiked] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('dao_liked_episodes');
      if (raw) {
        const list: string[] = JSON.parse(raw);
        setLiked(list.includes(episodeId));
      } else {
        setLiked(false);
      }
    } catch {
      setLiked(false);
    }
  }, [episodeId]);

  const handleLike = () => {
    const next = !liked;
    setLiked(next);
    trackGaEvent('episode_like_toggle', {
      series_id: series.id,
      episode_id: episodeId,
      action: next ? 'like' : 'unlike',
    });
    setTimeout(() => {
      try {
        const raw = localStorage.getItem('dao_liked_episodes');
        const list: string[] = raw ? JSON.parse(raw) : [];
        const updated = next
          ? Array.from(new Set([episodeId, ...list])).slice(0, 200)
          : list.filter((id) => id !== episodeId);
        localStorage.setItem('dao_liked_episodes', JSON.stringify(updated));
      } catch {}
    }, 0);
  };

  const handleBookmark = () => {
    toggleFavorite(series);
    trackGaEvent('channel_bookmark_toggle', {
      series_id: series.id,
      series_slug: series.slug,
    });
  };

  const handleShare = async () => {
    const shareUrl = typeof window !== 'undefined' ? window.location.href : `https://daodaoreview.com/watch/${series.slug}`;
    trackGaEvent('share_review_click', { series_id: series.id, series_slug: series.slug });

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: series.title,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard copy if user dismissed native share sheet
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {}
  };

  const saved = mounted && isFavorite(series.id);

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-semibold">
      <button
        type="button"
        onClick={handleLike}
        aria-pressed={liked}
        className={`min-h-[38px] flex items-center gap-1.5 px-3 py-2 rounded-xl border transition cursor-pointer ${
          liked
            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 shadow-[0_0_12px_rgba(6,182,212,0.35)]'
            : 'bg-purple-900/30 hover:bg-cyan-900/40 border-purple-500/20 hover:border-cyan-500/40 text-slate-200'
        }`}
      >
        <ThumbsUp className={`w-4 h-4 text-cyan-400 ${liked ? 'fill-cyan-400' : ''}`} />
        <span>{liked ? 'Đã thích' : 'Thích'}</span>
      </button>

      <button
        type="button"
        onClick={handleBookmark}
        aria-pressed={saved}
        className={`min-h-[38px] flex items-center gap-1.5 px-3 py-2 rounded-xl border transition cursor-pointer ${
          saved
            ? 'bg-fuchsia-500/20 border-fuchsia-400 text-fuchsia-200 shadow-[0_0_12px_rgba(217,70,239,0.3)]'
            : 'bg-purple-900/30 hover:bg-purple-800/40 border-purple-500/20 hover:border-fuchsia-500/40 text-slate-200'
        }`}
      >
        <Bookmark className={`w-4 h-4 text-fuchsia-400 ${saved ? 'fill-fuchsia-400' : ''}`} />
        <span>{saved ? 'Đã lưu tủ' : 'Lưu tủ phim'}</span>
      </button>

      <button
        type="button"
        onClick={handleShare}
        className="min-h-[38px] flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-900/30 hover:bg-cyan-900/40 border border-purple-500/20 hover:border-cyan-500/40 text-slate-200 transition cursor-pointer"
      >
        {copied ? (
          <>
            <Check className="w-4 h-4 text-emerald-400" />
            <span className="text-emerald-300">Đã chép link!</span>
          </>
        ) : (
          <>
            <Share2 className="w-4 h-4 text-slate-300" />
            <span>Chia sẻ</span>
          </>
        )}
      </button>

      <button
        type="button"
        onClick={() =>
          openMovieRequestModal({
            requestType: 'report_episode',
            movieName: formatCleanHeadline(series.title),
            sourceSlug: series.slug,
          })
        }
        className="min-h-[38px] flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 hover:border-amber-400 text-amber-200 transition cursor-pointer"
        title="Báo tập mới hoặc yêu cầu bộ phim khác"
      >
        <BellRing className="w-4 h-4 text-amber-400" />
        <span>Báo tập mới / Yêu cầu</span>
      </button>
    </div>
  );
}
