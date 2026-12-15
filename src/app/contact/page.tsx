import { Metadata } from 'next';
import Link from 'next/link';
import { Mail, ChevronRight, Globe, Shield } from 'lucide-react';
import ContactForm from '@/components/ContactForm';

export const metadata: Metadata = {
  title: 'Liên Hệ & Hợp Tác | Đao Đao Review',
  description:
    'Thông tin liên hệ chính thức của DaoDaoReview.com về góp ý nội dung, bản quyền DMCA và hợp tác quảng cáo.',
  alternates: { canonical: 'https://daodaoreview.com/contact' },
};

export default function ContactPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <nav className="flex items-center gap-2 text-sm text-slate-400">
        <Link href="/" className="hover:text-white transition">Trang chủ</Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-cyan-400 font-semibold">Liên Hệ</span>
      </nav>

      <article className="bg-[#0a0514]/85 border border-purple-900/50 rounded-3xl p-6 sm:p-8 space-y-6 text-slate-300 leading-relaxed shadow-xl">
        <header className="space-y-2 border-b border-purple-900/40 pb-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-xs font-bold">
            <Mail className="w-4 h-4" />
            <span>Hỗ Trợ 24/7</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            Liên Hệ &amp; Hợp Tác Quảng Cáo
          </h1>
        </header>

        <p>
          Ban biên tập <strong>DaoDaoReview.com</strong> luôn sẵn sàng lắng nghe góp ý từ khán giả, các kênh sáng tạo nội dung hoạt hình 3D, cũng như đối tác truyền thông.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-cyan-500/30 space-y-2">
            <div className="flex items-center gap-2 text-cyan-300 font-bold">
              <Mail className="w-4 h-4" />
              <span>Hợp Tác &amp; Góp Ý Chung</span>
            </div>
            <p className="text-sm text-slate-300">Email: <strong>contact@daodaoreview.com</strong></p>
            <p className="text-xs text-slate-400">Báo lỗi link tập phim, đề xuất bổ sung series mới hoặc liên hệ tài trợ.</p>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900/80 border border-purple-500/30 space-y-2">
            <div className="flex items-center gap-2 text-fuchsia-300 font-bold">
              <Shield className="w-4 h-4" />
              <span>Bản Quyền &amp; DMCA</span>
            </div>
            <p className="text-sm text-slate-300">Email: <strong>dmca@daodaoreview.com</strong></p>
            <p className="text-xs text-slate-400">
              Xử lý gỡ bỏ liên kết theo{' '}
              <Link href="/dmca" className="text-cyan-400 underline">
                Quy trình DMCA
              </Link>{' '}
              trong vòng 24 giờ.
            </p>
          </div>
        </div>

        <ContactForm />

        <div className="p-4 rounded-xl bg-purple-950/25 border border-purple-500/20 flex items-center gap-3 text-sm">
          <Globe className="w-5 h-5 text-cyan-400 flex-shrink-0" />
          <span>
            Website chính thức: <strong>https://daodaoreview.com</strong>
          </span>
        </div>
      </article>
    </div>
  );
}
