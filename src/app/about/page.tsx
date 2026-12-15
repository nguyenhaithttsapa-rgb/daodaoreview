import { Metadata } from 'next';
import Link from 'next/link';
import { Sparkles, ChevronRight, CheckCircle2 } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Giới Thiệu Dao Dao Review | Đao Đao Review',
  description:
    'Tìm hiểu về sứ mệnh, quy chuẩn biên tập và hệ thống phân loại phim hoạt hình 3D, truyện hay trọn bộ tại DaoDaoReview.com.',
  alternates: { canonical: 'https://daodaoreview.com/about' },
};

export default function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <nav className="flex items-center gap-2 text-sm text-slate-400">
        <Link href="/" className="hover:text-white transition">Trang chủ</Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-cyan-400 font-semibold">Giới Thiệu</span>
      </nav>

      <article className="bg-[#0a0514]/85 border border-purple-900/50 rounded-3xl p-6 sm:p-8 space-y-6 text-slate-300 leading-relaxed shadow-xl">
        <header className="space-y-2 border-b border-purple-900/40 pb-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-xs font-bold">
            <Sparkles className="w-4 h-4" />
            <span>Về DaoDaoReview.com</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            Giới Thiệu Hệ Sinh Thái Đao Đao Review
          </h1>
        </header>

        <section className="space-y-3">
          <p>
            <strong>DaoDaoReview.com</strong> được xây dựng nhằm giải quyết một trải nghiệm phổ biến của khán giả yêu thích hoạt hình 3D Trung Quốc (Donghua) và phim ngắn thuyết minh: tình trạng video bị cắt vụn thành hàng chục đoạn clip ngắn vài phút rời rạc trên mạng xã hội, khiến người xem mất mạch truyện và khó tìm lại các phần tiếp theo.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-cyan-300">Tiêu chuẩn biên tập &amp; kiểm duyệt nội dung</h2>
          <ul className="space-y-2.5">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-cyan-400 flex-shrink-0 mt-0.5" />
              <span><strong>Thời lượng dài trọn vẹn (&ge; 30 phút):</strong> Chỉ tuyển chọn các bản tổng hợp trọn bộ hoặc các phần phim dài liền mạch từ 30 phút tới hơn 10 giờ.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-cyan-400 flex-shrink-0 mt-0.5" />
              <span><strong>Sắp xếp Hệ Liệt chuẩn thứ tự:</strong> Tự động gom nhóm hơn 200 bộ phim dài kỳ tại mục <Link href="/bo-phim" className="text-cyan-400 underline">Hệ Liệt Trọn Bộ</Link> theo đúng trình tự Phần 1, Phần 2... đến tập mới nhất.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-cyan-400 flex-shrink-0 mt-0.5" />
              <span><strong>Tóm tắt &amp; Phân tích chuyên sâu:</strong> Biên tập nội dung giới thiệu rõ bối cảnh, nhân vật và các điểm nhấn cốt truyện giúp người đọc nắm bắt nhanh trước khi xem.</span>
            </li>
          </ul>
        </section>
      </article>
    </div>
  );
}
