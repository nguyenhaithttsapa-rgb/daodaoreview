import { Metadata } from 'next';
import Link from 'next/link';
import { FileText, ChevronRight } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Điều Khoản Sử Dụng | Đao Đao Review',
  description:
    'Quy định và điều khoản sử dụng dịch vụ xem tổng hợp hoạt hình 3D, review phim trọn bộ miễn phí tại DaoDaoReview.com.',
  alternates: { canonical: 'https://daodaoreview.com/terms' },
};

export default function TermsPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <nav className="flex items-center gap-2 text-sm text-slate-400">
        <Link href="/" className="hover:text-white transition">Trang chủ</Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-cyan-400 font-semibold">Điều Khoản Sử Dụng</span>
      </nav>

      <article className="bg-[#0a0514]/85 border border-purple-900/50 rounded-3xl p-6 sm:p-8 space-y-6 text-slate-300 leading-relaxed shadow-xl">
        <header className="space-y-2 border-b border-purple-900/40 pb-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-fuchsia-500/15 border border-fuchsia-500/35 text-fuchsia-300 text-xs font-bold">
            <FileText className="w-4 h-4" />
            <span>Hiệu lực từ: 15/12/2026</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            Điều Khoản Sử Dụng (Terms of Service)
          </h1>
        </header>

        <section className="space-y-2.5">
          <h2 className="text-lg font-bold text-cyan-300">1. Phạm vi dịch vụ</h2>
          <p>
            <strong>DaoDaoReview.com</strong> là cổng thông tin tổng hợp, biên tập bài phân tích và sắp xếp danh mục video review phim, hoạt hình 3D công khai từ các nền tảng mạng xã hội (YouTube, Facebook) thông qua mã nhúng chính thức. Website không lưu trữ tệp video gốc trên máy chủ riêng.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-lg font-bold text-cyan-300">2. Quyền &amp; Trách nhiệm người dùng</h2>
          <p>
            Người dùng được phép truy cập, tìm kiếm, lưu tủ phim cá nhân và xem nội dung miễn phí phục vụ mục đích giải trí lành mạnh. Nghiêm cấm các hành vi tấn công DDoS, khai thác lỗ hổng kỹ thuật hoặc sao chép trái phép toàn bộ cơ sở dữ liệu bài viết phân tích độc bản của website.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-lg font-bold text-cyan-300">3. Miễn trừ trách nhiệm nội dung bên thứ ba</h2>
          <p>
            Mọi video nhúng giữ nguyên nguồn dẫn và quyền kiểm soát phát từ kênh đăng tải gốc trên YouTube/Facebook. Khi chủ sở hữu gốc gỡ bỏ hoặc giới hạn quyền nhúng, hệ thống kiểm tra tự động của chúng tôi sẽ cập nhật trạng thái tương ứng.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-lg font-bold text-cyan-300">4. Thay đổi điều khoản</h2>
          <p>
            Ban quản trị có quyền điều chỉnh điều khoản này nhằm phù hợp với quy định pháp luật và chính sách nền tảng đối tác. Mọi vấn đề bản quyền xin xem thêm tại{' '}
            <Link href="/dmca" className="text-cyan-400 underline hover:text-cyan-300">
              Chính Sách Bản Quyền DMCA
            </Link>.
          </p>
        </section>
      </article>
    </div>
  );
}
