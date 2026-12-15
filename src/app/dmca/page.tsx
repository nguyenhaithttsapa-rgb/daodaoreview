import { Metadata } from 'next';
import Link from 'next/link';
import { Scale, ChevronRight } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Chính Sách Bản Quyền & DMCA | Đao Đao Review',
  description:
    'Quy trình tiếp nhận và xử lý yêu cầu bản quyền (DMCA Takedown) đối với liên kết video nhúng tại DaoDaoReview.com.',
  alternates: { canonical: 'https://daodaoreview.com/dmca' },
};

export default function DmcaPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <nav className="flex items-center gap-2 text-sm text-slate-400">
        <Link href="/" className="hover:text-white transition">Trang chủ</Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-cyan-400 font-semibold">Bản Quyền &amp; DMCA</span>
      </nav>

      <article className="bg-[#0a0514]/85 border border-purple-900/50 rounded-3xl p-6 sm:p-8 space-y-6 text-slate-300 leading-relaxed shadow-xl">
        <header className="space-y-2 border-b border-purple-900/40 pb-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-bold">
            <Scale className="w-4 h-4" />
            <span>Tôn trọng Sở hữu Trí tuệ</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            Chính Sách Bản Quyền &amp; Quy Trình DMCA
          </h1>
        </header>

        <section className="space-y-2.5">
          <h2 className="text-lg font-bold text-cyan-300">1. Cơ chế hoạt động tôn trọng tác giả gốc</h2>
          <p>
            <strong>DaoDaoReview.com</strong> chỉ hiển thị các video được chủ sở hữu kênh cho phép nhúng công khai thông qua giao diện iframe chính thức của <strong>Facebook</strong> và <strong>YouTube</strong>, đồng thời ghi rõ tên kênh gốc trên mỗi trang phim. Chúng tôi không re-upload hay lưu trữ tệp video bản quyền trên máy chủ riêng.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-lg font-bold text-cyan-300">2. Yêu cầu gỡ bỏ liên kết (DMCA Takedown)</h2>
          <p>
            Nếu bạn là chủ sở hữu bản quyền hợp pháp và mong muốn gỡ bỏ liên kết hoặc mã nhúng một nội dung cụ thể khỏi <strong>DaoDaoReview.com</strong>, vui lòng gửi yêu cầu về địa chỉ email: <strong>dmca@daodaoreview.com</strong> (hoặc qua trang{' '}
            <Link href="/contact" className="text-cyan-400 underline hover:text-cyan-300">
              Liên Hệ
            </Link>
            ) kèm theo:
          </p>
          <ul className="list-disc pl-6 space-y-1.5">
            <li>Đường dẫn URL chính xác trên <code>daodaoreview.com</code> cần xử lý.</li>
            <li>Thông tin chứng minh quyền sở hữu hợp pháp đối với tác phẩm.</li>
            <li>Thông tin liên hệ chính thức để chúng tôi phản hồi xác nhận.</li>
          </ul>
          <p>
            Chúng tôi cam kết xác minh và gỡ bỏ liên kết vi phạm trong vòng <strong>24 giờ làm việc</strong> kể từ khi nhận được yêu cầu hợp lệ.
          </p>
        </section>
      </article>
    </div>
  );
}
