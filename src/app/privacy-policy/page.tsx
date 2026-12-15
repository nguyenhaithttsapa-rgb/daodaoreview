import { Metadata } from 'next';
import Link from 'next/link';
import { ShieldCheck, ChevronRight } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Chính Sách Bảo Mật | Đao Đao Review',
  description:
    'Chính sách bảo mật thông tin người dùng, cookie, Google Analytics và nội dung nhúng bên thứ ba tại DaoDaoReview.com.',
  alternates: { canonical: 'https://daodaoreview.com/privacy-policy' },
};

export default function PrivacyPolicyPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <nav className="flex items-center gap-2 text-sm text-slate-400">
        <Link href="/" className="hover:text-white transition">Trang chủ</Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-cyan-400 font-semibold">Chính Sách Bảo Mật</span>
      </nav>

      <article className="bg-[#0a0514]/85 border border-purple-900/50 rounded-3xl p-6 sm:p-8 space-y-6 text-slate-300 leading-relaxed shadow-xl">
        <header className="space-y-2 border-b border-purple-900/40 pb-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-xs font-bold">
            <ShieldCheck className="w-4 h-4" />
            <span>Cập nhật lần cuối: 15/12/2026</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            Chính Sách Bảo Mật (Privacy Policy)
          </h1>
        </header>

        <section className="space-y-2.5">
          <h2 className="text-lg font-bold text-cyan-300">1. Thông tin chúng tôi thu thập</h2>
          <p>
            <strong>DaoDaoReview.com</strong> không yêu cầu người dùng đăng ký tài khoản hay cung cấp họ tên, số điện thoại để xem phim. Dữ liệu danh sách <em>Yêu Thích</em> và <em>Lịch Sử Xem</em> được lưu cục bộ trực tiếp trên trình duyệt của bạn thông qua <code>localStorage</code> và hoàn toàn nằm dưới quyền kiểm soát của bạn.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-lg font-bold text-cyan-300">2. Cookie, Google Analytics &amp; Đối tác Quảng cáo</h2>
          <p>
            Website sử dụng <strong>Google Analytics (GA4)</strong> và <strong>Cloudflare Web Analytics</strong> nhằm đo lường hiệu năng tải trang, thời lượng xem và cải thiện trải nghiệm người dùng. Các nhà cung cấp bên thứ ba, bao gồm Google, có thể sử dụng cookie để phân phối quảng cáo dựa trên lượt truy cập trước đây của người dùng vào trang web này hoặc các trang web khác.
          </p>
          <p>
            Người dùng có thể tắt tính năng quảng cáo cá nhân hóa bất kỳ lúc nào bằng cách truy cập{' '}
            <a
              href="https://www.google.com/settings/ads"
              target="_blank"
              rel="noopener noreferrer"
              className="text-cyan-400 underline hover:text-cyan-300"
            >
              Cài đặt Quảng cáo Google
            </a>
            .
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-lg font-bold text-cyan-300">3. Trình phát nhúng từ bên thứ ba</h2>
          <p>
            Các video trên website được phát thông qua trình nhúng chính thức của <strong>YouTube</strong> và <strong>Facebook</strong>. Khi bạn tương tác phát video, các nền tảng này có thể áp dụng chính sách cookie riêng theo quy định của Google và Meta.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-lg font-bold text-cyan-300">4. Liên hệ về quyền riêng tư</h2>
          <p>
            Mọi thắc mắc liên quan đến dữ liệu và quyền riêng tư, vui lòng xem thông tin tại trang{' '}
            <Link href="/contact" className="text-cyan-400 underline hover:text-cyan-300">
              Liên Hệ
            </Link>{' '}
            hoặc gửi email trực tiếp về <strong>contact@daodaoreview.com</strong>.
          </p>
        </section>
      </article>
    </div>
  );
}
