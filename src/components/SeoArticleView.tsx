'use client';

import { useState } from 'react';
import { SeoArticle } from '@/types/video';
import { BookOpen, HelpCircle, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';

interface SeoArticleViewProps {
  article: SeoArticle;
}

export default function SeoArticleView({ article }: SeoArticleViewProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <article className="relative rounded-2xl bg-[#0a0514]/80 backdrop-blur-md border border-cyan-500/25 shadow-[0_0_25px_rgba(6,182,212,0.08)] p-5 sm:p-7 space-y-6">
      {/* Nhãn chuyên mục & Tiêu đề bài phân tích */}
      <header className="space-y-2.5 border-b border-purple-900/50 pb-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 font-semibold">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Bài Phân Tích Chuyên Sâu</span>
          </span>
          <span className="px-2.5 py-1 rounded-full bg-purple-950/70 border border-purple-500/30 text-fuchsia-300 font-medium">
            {article.genreLabel}
          </span>
          <span className="text-slate-400 ml-auto hidden sm:inline">
            Cập nhật: {article.updatedAt}
          </span>
        </div>

        <h2 className="text-xl sm:text-2xl font-bold text-white leading-snug tracking-tight">
          {article.headline}
        </h2>

        <p className="text-xs sm:text-sm text-cyan-300/90 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 flex-shrink-0 text-cyan-400" />
          <span>{article.angleLabel}</span>
        </p>
      </header>

      {/* Nội dung đầy đủ luôn nằm sẵn trong SSR HTML phục vụ Googlebot/Bingbot */}
      <div
        className={`space-y-6 transition-all ${
          expanded ? '' : 'max-h-[460px] sm:max-h-none overflow-hidden relative'
        }`}
      >
        {article.blocks.map((block, idx) => (
          <section key={idx} className="space-y-3.5">
            <h3 className="text-lg sm:text-xl font-bold text-cyan-200 flex items-start gap-2.5">
              <span className="mt-1.5 w-1.5 h-5 rounded-full bg-gradient-to-b from-cyan-400 to-fuchsia-500 flex-shrink-0" />
              <span>{block.heading}</span>
            </h3>

            {block.paragraphs.map((para, pIdx) => (
              <p key={pIdx} className="text-slate-200/95 text-[15px] sm:text-base leading-relaxed">
                {para}
              </p>
            ))}

            {block.bullets && block.bullets.length > 0 && (
              <ul className="space-y-2.5 pl-1 pt-1">
                {block.bullets.map((item, bIdx) => (
                  <li
                    key={bIdx}
                    className="flex items-start gap-2.5 text-slate-200/95 text-[15px] sm:text-base leading-relaxed"
                  >
                    <span className="mt-2 w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)] flex-shrink-0" />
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
                    className="flex items-start gap-3 p-3 rounded-xl bg-purple-950/25 border border-purple-500/20 text-slate-200/95 text-[15px] sm:text-base leading-relaxed"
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
              <div className="overflow-hidden rounded-xl border border-purple-500/25 bg-[#110822]/80 mt-2">
                <table className="w-full text-left text-sm">
                  <tbody className="divide-y divide-purple-900/40">
                    {block.infoTable.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-purple-900/20 transition">
                        <th className="py-2.5 px-3.5 font-semibold text-cyan-300 w-2/5 sm:w-1/3 align-top bg-purple-950/30">
                          {row.label}
                        </th>
                        <td className="py-2.5 px-3.5 text-slate-200 align-top">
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
          <section className="pt-4 border-t border-purple-900/50 space-y-3.5">
            <h3 className="text-lg font-bold text-fuchsia-300 flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-fuchsia-400" />
              <span>Giải Đáp Thắc Mắc Nhanh Về Bộ Phim</span>
            </h3>
            <div className="space-y-3">
              {article.faqs.map((faq, fIdx) => (
                <div
                  key={fIdx}
                  className="p-3.5 rounded-xl bg-purple-950/30 border border-purple-500/20 space-y-1.5"
                >
                  <h4 className="font-semibold text-white text-[15px]">{faq.question}</h4>
                  <p className="text-sm sm:text-[15px] text-slate-300 leading-relaxed">{faq.answer}</p>
                </div>
              ))}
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
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600/90 to-purple-600/90 text-white text-sm font-semibold shadow-[0_0_15px_rgba(6,182,212,0.3)]"
        >
          <span>{expanded ? 'Thu gọn bài phân tích' : 'Đọc toàn bộ bài phân tích'}</span>
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>
    </article>
  );
}
