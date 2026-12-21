'use client';

import { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Lightbulb, Loader2, Send, X } from 'lucide-react';
import { trackGaEvent } from '@/lib/analytics';

export interface OpenMovieRequestOptions {
  requestType?: 'request_movie' | 'report_episode';
  movieName?: string;
  sourceSlug?: string;
}

const OPEN_MODAL_EVENT = 'ddr:open-movie-request';

export function openMovieRequestModal(options: OpenMovieRequestOptions = {}) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_MODAL_EVENT, { detail: options }));
}

export default function MovieRequestModal() {
  const [open, setOpen] = useState(false);
  const [requestType, setRequestType] = useState<'request_movie' | 'report_episode'>('request_movie');
  const [movieName, setMovieName] = useState('');
  const [referenceUrl, setReferenceUrl] = useState('');
  const [note, setNote] = useState('');
  const [sourceSlug, setSourceSlug] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = ((e as CustomEvent<OpenMovieRequestOptions>).detail || {});
      setRequestType(detail.requestType || 'request_movie');
      setMovieName(detail.movieName || '');
      setSourceSlug(detail.sourceSlug || '');
      setReferenceUrl('');
      setNote('');
      setHoneypot('');
      setFeedback(null);
      setOpen(true);
    };
    window.addEventListener(OPEN_MODAL_EVENT, handler);
    return () => window.removeEventListener(OPEN_MODAL_EVENT, handler);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (movieName.trim().length < 2) {
      setFeedback({ ok: false, text: 'Bạn hãy nhập tên bộ phim cần yêu cầu (ít nhất 2 ký tự).' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/movie-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestType,
          movieName: movieName.trim(),
          referenceUrl: referenceUrl.trim(),
          note: note.trim(),
          sourceSlug,
          website: honeypot,
        }),
      });
      const data = await res.json();
      if (res.ok && data?.ok) {
        trackGaEvent('movie_request_submitted', {
          request_type: requestType,
          source_slug: sourceSlug || 'navbar',
        });
        setFeedback({
          ok: true,
          text:
            data.message ||
            'Đã gửi yêu cầu thành công! Ban biên tập sẽ sớm tìm và cập nhật lên web.',
        });
        setReferenceUrl('');
        setNote('');
      } else {
        setFeedback({
          ok: false,
          text: data?.error || 'Không thể gửi yêu cầu lúc này, vui lòng thử lại.',
        });
      }
    } catch {
      setFeedback({
        ok: false,
        text: 'Lỗi kết nối mạng, bạn vui lòng thử lại sau giây lát.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Yêu cầu phim mới hoặc báo tập mới"
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-gradient-to-br from-[#120726] via-[#0a0514] to-slate-950 border border-cyan-500/40 shadow-[0_0_40px_rgba(6,182,212,0.25)] p-5 sm:p-6 space-y-4 text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-500 to-fuchsia-600 flex items-center justify-center shadow-lg flex-shrink-0">
              <Lightbulb className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                Yêu Cầu Phim &amp; Báo Tập Mới
              </h2>
              <p className="text-xs text-slate-400">
                Gửi trực tiếp tới Ban biên tập Đao Đao Review để ưu tiên tìm bản thuyết minh/Vietsub sạch.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Đóng cửa sổ"
            className="p-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2 chế độ */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-950/90 border border-slate-800 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setRequestType('request_movie');
              setFeedback(null);
            }}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl transition cursor-pointer ${
              requestType === 'request_movie'
                ? 'bg-gradient-to-r from-cyan-600 to-purple-600 text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>Yêu cầu phim mới</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRequestType('report_episode');
              setFeedback(null);
            }}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl transition cursor-pointer ${
              requestType === 'report_episode'
                ? 'bg-gradient-to-r from-amber-500 to-fuchsia-600 text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <BellRing className="w-3.5 h-3.5" />
            <span>Báo tập mới / Lỗi tập</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Honeypot ẩn chống bot */}
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            className="hidden"
            aria-hidden="true"
          />

          <div>
            <label className="block text-xs font-bold text-cyan-300 mb-1.5">
              {requestType === 'report_episode'
                ? 'Tên bộ phim cần cập nhật tập mới / kiểm tra nguồn *'
                : 'Tên bộ phim bạn muốn xem (Tiếng Việt / Tiếng Trung / Mô tả) *'}
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={movieName}
              onChange={(e) => setMovieName(e.target.value)}
              placeholder={
                requestType === 'report_episode'
                  ? 'VD: Ác Ý Xinh Đẹp Tập 16, Seoul Đậm Chất Sơn Đông Tập 21...'
                  : 'VD: Ác Ý Xinh Đẹp, Phim AI xuyên không thời Tống, Tiên Nghịch...'
              }
              className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Link video tham khảo trên Facebook / YouTube / TikTok (Không bắt buộc)
            </label>
            <input
              type="text"
              maxLength={320}
              value={referenceUrl}
              onChange={(e) => setReferenceUrl(e.target.value)}
              placeholder="Dán link Reel / clip ngắn bạn vô tình thấy để Admin tìm trọn bộ nhanh hơn..."
              className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-200 placeholder-slate-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Ghi chú thêm (Tập đang thiếu, tình tiết nhớ mang máng, hoặc server bị lỗi)
            </label>
            <textarea
              rows={2}
              maxLength={600}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Đang hóng phần tiếp theo thuyết minh tiếng Việt, hoặc tập 2 bị tắt tiếng..."
              className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-200 placeholder-slate-500 focus:outline-none resize-none"
            />
          </div>

          {feedback && (
            <div
              className={`p-3 rounded-xl text-xs font-semibold flex items-start gap-2 ${
                feedback.ok
                  ? 'bg-emerald-950/70 border border-emerald-500/45 text-emerald-200'
                  : 'bg-rose-950/70 border border-rose-500/45 text-rose-200'
              }`}
            >
              {feedback.ok && <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 transition cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold shadow-lg transition cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang gửi...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Gửi Yêu Cầu Ngay</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
