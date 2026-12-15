'use client';

import { useState } from 'react';
import { CheckCircle2, Loader2, Send } from 'lucide-react';

export default function ContactForm() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('general');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setResult(null);

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, topic, message }),
      });
      const data = await res.json();
      if (res.ok && data?.ok) {
        setResult({ ok: true, text: data.message });
        setName('');
        setEmail('');
        setMessage('');
      } else {
        setResult({ ok: false, text: data?.error || 'Gửi tin nhắn thất bại, vui lòng thử lại.' });
      }
    } catch {
      setResult({ ok: false, text: 'Lỗi kết nối mạng, vui lòng thử lại sau giây lát.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="p-5 sm:p-6 rounded-2xl bg-slate-900/80 border border-cyan-500/30 space-y-4"
    >
      <h2 className="text-lg font-bold text-white">Gửi Tin Nhắn Trực Tiếp Đến Ban Biên Tập</h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label htmlFor="cf-name" className="text-xs font-semibold text-slate-300">
            Họ tên của bạn *
          </label>
          <input
            id="cf-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nhập họ và tên..."
            className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-cyan-400 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="cf-email" className="text-xs font-semibold text-slate-300">
            Địa chỉ Email nhận phản hồi *
          </label>
          <input
            id="cf-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-cyan-400 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="cf-topic" className="text-xs font-semibold text-slate-300">
          Chủ đề liên hệ
        </label>
        <select
          id="cf-topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-cyan-400 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none"
        >
          <option value="general">Góp ý nội dung / Báo lỗi tập phim</option>
          <option value="ads">Hợp tác truyền thông &amp; Quảng cáo</option>
          <option value="dmca">Yêu cầu bản quyền / DMCA</option>
        </select>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="cf-msg" className="text-xs font-semibold text-slate-300">
          Nội dung chi tiết *
        </label>
        <textarea
          id="cf-msg"
          rows={4}
          required
          minLength={10}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Nhập nội dung hoặc đường dẫn bài viết bạn cần hỗ trợ..."
          className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-cyan-400 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none"
        />
      </div>

      {result && (
        <div
          className={`p-3.5 rounded-xl text-sm flex items-start gap-2 ${
            result.ok
              ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/60 border border-rose-500/40 text-rose-200'
          }`}
        >
          {result.ok && <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />}
          <span>{result.text}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 disabled:opacity-60 text-white font-bold text-sm shadow-[0_0_20px_rgba(6,182,212,0.3)] transition cursor-pointer"
      >
        {submitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Đang gửi...</span>
          </>
        ) : (
          <>
            <Send className="w-4 h-4" />
            <span>Gửi Phản Hồi</span>
          </>
        )}
      </button>
    </form>
  );
}
