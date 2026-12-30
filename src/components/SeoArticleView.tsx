'use client';

import { useMemo, useState } from 'react';
import { SeoArticle } from '@/types/video';
import {
  BookOpen,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Clock,
  ListTree,
} from 'lucide-react';

interface SeoArticleViewProps {
  article: SeoArticle;
}

export default function SeoArticleView({ article }: SeoArticleViewProps) {
  const [expanded, setExpanded] = useState(false);
  const [showToc, setShowToc] = useState(false);
  const [openFaqMap, setOpenFaqMap] = useState<Record<number, boolean>>({ 0: true, 1: true });

  // Tính thời gian đọc ước tính giúp nâng cao tín hiệu Editorial UX cho độc giả & Google AdSense
  const readingStats = useMemo(() => {
    const parts: string[] = [article.headline || ''];
    for (const b of article.blocks || []) {
      parts.push(b.heading || '');
      if (b.paragraphs) parts.push(...b.paragraphs);
      if (b.bullets) parts.push(...b.bullets);
      if (b.numberedItems) parts.push(...b.numberedItems);
    }
    for (const f of article.faqs || []) {
      parts.push(f.question || '', f.answer || '');
    }
    const wordCount = parts
      .join(' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    const minutes = Math.max(2, Math.round(wordCount / 220));
    return { wordCount, minutes };
  }, [article]);

  const toggleFaq = (idx: number) => {
    setOpenFaqMap((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  return (
    <article
      data-cinema-dim="true"
      className="relative rounded-3xl glass-panel border border-cyan-500/25 shadow-[0_10px_34px_rgba(0,0,0,0.45)] p-5 sm:p-7 space-y-6"
    >
      {/* Nhãn chuyên mục, Thời gian đọc & Tiêu đề bài phân tích */}
      <header className="space-y-3 border-b border-purple-900/50 pb-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-950/85 border border-cyan-500/40 text-cyan-300 font-bold">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Bài Phân Tích Chuyên Sâu</span>
          </span>
          <span className="px-2.5 py-1 rounded-full bg-purple-950/70 border border-purple-500/30 text-fuchsia-300 font-semibold">
            {article.genreLabel}
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900/90 border border-slate-700/80 text-slate-300 font-medium">
            <Clock className="w-3 h-3 text-amber-400" />
            <span>~{readingStats.minutes} phút đọc</span>
          </span>
          <span className="text-slate-400 ml-auto hidden sm:inline">
            Cập nhật: {String(article.updatedAt || '').slice(0, 10)}
          </span>
        </div>

        <h2 className="text-xl sm:text-2xl font-extrabold text-white leading-snug tracking-tight">
          {article.headline}
        </h2>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <p className="text-xs sm:text-sm text-cyan-300/90 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 flex-shrink-0 text-cyan-400" />
            <span>{article.angleLabel}</span>
          </p>

          {article.blocks.length >= 2 && (
            <button
              type="button"
              onClick={() => setShowToc((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/30 text-xs font-bold text-cyan-200 transition cursor-pointer"
            >
              <ListTree className="w-3.5 h-3.5 text-cyan-400" />
              <span>{showToc ? 'Ẩn mục lục' : 'Mục lục bài đọc'}</span>
            </button>
          )}
        </div>

        {/* Mục lục chuyển đoạn nhanh chuẩn UX báo điện tử & Google AdSense */}
        {showToc && article.blocks.length >= 2 && (
          <nav
            aria-label="Mục lục bài phân tích"
            className="mt-2 p-3.5 rounded-2xl bg-slate-950/85 border border-cyan-500/25 space-y-1.5"
          >
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-400 mb-1">
              Chuyển nhanh đến phần:
            </div>
            <ol className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs sm:text-[13px]">
              {article.blocks.map((block, idx) => (
                <li key={`toc-${idx}`}>
                  <a
                    href={`#article-sec-${idx}`}
                    onClick={() => setExpanded(true)}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-cyan-950/50 text-slate-200 hover:text-cyan-300 transition"
                  >
                    <span className="w-5 h-5 rounded-md bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-bold text-[11px] flex items-center justify-center flex-shrink-0">
                      {idx + 1}
                    </span>
                    <span className="truncate font-medium">{block.heading}</span>
                  </a>
                </li>
              ))}
              {article.faqs && article.faqs.length > 0 && (
                <li>
                  <a
                    href="#article-sec-faq"
                    onClick={() => setExpanded(true)}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-purple-950/50 text-fuchsia-200 hover:text-fuchsia-300 transition"
                  >
                    <span className="w-5 h-5 rounded-md bg-fuchsia-500/15 border border-fuchsia-500/30 text-fuchsia-300 font-bold text-[11px] flex items-center justify-center flex-shrink-0">
                      ?
                    </span>
                    <span className="truncate font-medium">Giải đáp thắc mắc nhanh (FAQ)</span>
                  </a>
                </li>
              )}
            </ol>
          </nav>
        )}
      </header>

      {/* Nội dung đầy đủ luôn nằm sẵn 100% trong SSR HTML phục vụ Googlebot/Bingbot */}
      <div
        className={`space-y-6 transition-all ${
          expanded ? '' : 'max-h-[480px] sm:max-h-none overflow-hidden relative'
        }`}
      >
        {article.blocks.map((block, idx) => (
          <section
            key={idx}
            id={`article-sec-${idx}`}
            className="space-y-3.5 scroll-mt-24"
          >
            <h3 className="text-lg sm:text-xl font-extrabold text-cyan-200 flex items-start gap-2.5">
              <span className="mt-1.5 w-1.5 h-5 rounded-full bg-gradient-to-b from-cyan-400 to-fuchsia-500 flex-shrink-0" />
              <span>{block.heading}</span>
            </h3>

            {block.paragraphs.map((para, pIdx) => (
              <p
                key={pIdx}
                className="text-slate-200/95 text-[15px] sm:text-base leading-[1.8]"
              >
                {para}
              </p>
            ))}

            {block.bullets && block.bullets.length > 0 && (
              <ul className="space-y-2.5 pl-1 pt-1">
                {block.bullets.map((item, bIdx) => (
                  <li
                    key={bIdx}
                    className="flex items-start gap-2.5 text-slate-200/95 text-[15px] sm:text-base leading-[1.75]"
                  >
                    <span className="mt-2.5 w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)] flex-shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}

            {block.numberedItems && block.numberedItems.length > 0 && (
              <ol className="space-y-3 pt-1">
                {block.numberedItems.map((item, nIdx) => (
                  <li
                    key={nIdx}
                    className="flex items-start gap-3 p-3.5 rounded-xl bg-purple-950/25 border border-purple-500/20 text-slate-200/95 text-[15px] sm:text-base leading-[1.75]"
                  >
                    <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-cyan-600 to-purple-600 text-white text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                      {nIdx + 1}
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ol>
            )}

            {block.infoTable && block.infoTable.length > 0 && (
              <div className="overflow-hidden rounded-2xl border border-purple-500/25 bg-[#110822]/85 mt-2">
                <table className="w-full text-left text-sm">
                  <tbody className="divide-y divide-purple-900/40">
                    {block.infoTable.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-purple-900/20 transition">
                        <th className="py-2.5 px-3.5 font-bold text-cyan-300 w-2/5 sm:w-1/3 align-top bg-purple-950/30">
                          {row.label}
                        </th>
                        <td className="py-2.5 px-3.5 text-slate-200 align-top leading-relaxed">
                          {row.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ))}

        {article.faqs && article.faqs.length > 0 && (
          <section
            id="article-sec-faq"
            className="pt-5 border-t border-purple-900/50 space-y-3.5 scroll-mt-24"
          >
            <h3 className="text-lg font-extrabold text-fuchsia-300 flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-fuchsia-400" />
              <span>Giải Đáp Thắc Mắc Nhanh Về Bộ Phim</span>
            </h3>
            <div className="space-y-2.5">
              {article.faqs.map((faq, fIdx) => {
                const isOpen = openFaqMap[fIdx] ?? fIdx < 2;
                return (
                  <div
                    key={fIdx}
                    className="rounded-2xl bg-purple-950/30 border border-purple-500/25 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleFaq(fIdx)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center justify-between gap-3 p-3.5 sm:p-4 text-left hover:bg-purple-900/20 transition cursor-pointer"
                    >
                      <h4 className="font-bold text-white text-sm sm:text-[15px]">
                        {faq.question}
                      </h4>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      )}
                    </button>
                    <div
                      className={`px-3.5 sm:px-4 pb-3.5 text-sm sm:text-[15px] text-slate-300 leading-relaxed ${
                        isOpen ? 'block' : 'hidden'
                      }`}
                    >
                      {faq.answer}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {!expanded && (
          <div className="sm:hidden pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0a0514] via-[#0a0514]/90 to-transparent" />
        )}
      </div>

      {/* Nút thu gọn / mở rộng dành riêng cho màn hình điện thoại */}
      <div className="sm:hidden pt-1 flex justify-center">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-purple-600 text-white text-sm font-bold shadow-[0_4px_16px_rgba(6,182,212,0.3)] cursor-pointer"
        >
          <span>{expanded ? 'Thu gọn bài phân tích' : 'Đọc toàn bộ bài phân tích'}</span>
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>
    </article>
  );
}
