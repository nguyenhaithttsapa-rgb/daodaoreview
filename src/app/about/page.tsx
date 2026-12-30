import { Metadata } from 'next';
import Link from 'next/link';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Globe,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { CATEGORY_HUBS } from '@/lib/hubConfig';

export const metadata: Metadata = {
  title: 'Giới Thiệu & Tiêu Chuẩn Biên Tập | Đao Đao Review',
  description:
    'Tìm hiểu sứ mệnh, quy trình thẩm định chất lượng nội dung 4 bước, tiêu chuẩn biên tập bài phân tích chuyên sâu và chính sách bản quyền nhúng tại DaoDaoReview.com.',
  alternates: {
    canonical: 'https://daodaoreview.com/about',
    languages: {
      'vi-VN': 'https://daodaoreview.com/about',
      en: 'https://daodaoreview.com/en/about',
      'x-default': 'https://daodaoreview.com/about',
    },
  },
};

export default function AboutPage() {
  const aboutJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'AboutPage',
        '@id': 'https://daodaoreview.com/about#aboutpage',
        url: 'https://daodaoreview.com/about',
        name: 'Giới Thiệu Hệ Sinh Thái & Quy Chuẩn Biên Tập Đao Đao Review',
        inLanguage: 'vi-VN',
        mainEntity: { '@id': 'https://daodaoreview.com/#organization' },
      },
      {
        '@type': 'Organization',
        '@id': 'https://daodaoreview.com/#organization',
        name: 'Dao Dao Review',
        alternateName: 'Đao Đao Review',
        url: 'https://daodaoreview.com/',
        logo: {
          '@type': 'ImageObject',
          url: 'https://daodaoreview.com/avatar.jpg',
        },
        publishingPrinciples: 'https://daodaoreview.com/about',
        knowsAbout: [
          'Hoạt hình 3D Trung Quốc (Donghua)',
          'Phim Tiên Hiệp & Huyền Huyễn',
          'Phim Ngắn AI Siêu Thực',
          'Phân tích cốt truyện & Hệ thống tu luyện',
        ],
        inLanguage: ['vi-VN', 'en'],
      },
    ],
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(aboutJsonLd) }}
      />

      <nav className="flex items-center gap-2 text-xs sm:text-sm text-slate-400">
        <Link href="/" className="hover:text-white transition">
          Trang chủ
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-cyan-400 font-semibold">Giới Thiệu &amp; Tiêu Chuẩn Biên Tập</span>
      </nav>

      <article className="glass-panel border border-purple-900/50 rounded-3xl p-6 sm:p-8 space-y-7 text-slate-200 leading-relaxed shadow-xl">
        <header className="space-y-3 border-b border-purple-900/45 pb-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-xs font-bold">
            <Sparkles className="w-4 h-4" />
            <span>Hồ Sơ Ban Biên Tập &amp; Tiêu Chuẩn E-E-A-T</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Giới Thiệu Hệ Sinh Thái &amp; Quy Chuẩn Biên Tập Đao Đao Review
          </h1>
          <p className="text-sm text-slate-300">
            Cổng biên mục, tóm tắt cốt truyện và phân tích chuyên sâu Hoạt Hình 3D Tiên Hiệp Trung Quốc (Donghua) &amp; Phim Ngắn Thuyết Minh Trọn Bộ.
          </p>
        </header>

        <section className="space-y-3">
          <h2 className="text-lg sm:text-xl font-extrabold text-cyan-300 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-cyan-400" />
            <span>1. Sứ mệnh &amp; Giá trị dành cho độc giả</span>
          </h2>
          <p>
            <strong>DaoDaoReview.com (Đao Đao Review)</strong> ra đời để giải quyết bài toán lớn nhất của cộng đồng yêu thích hoạt hình 3D Trung Quốc (Donghua), tiên hiệp tu tiên và phim ngắn kịch tính: tình trạng nội dung trên mạng xã hội bị cắt vụn thành hàng chục đoạn clip rời rạc chỉ dài 1–2 phút, tiêu đề bị chèn quảng cáo gây nhiễu, khiến khán giả đánh mất mạch truyện và không biết thứ tự các mùa tiếp theo.
          </p>
          <p>
            Tại Đao Đao Review, mọi tác phẩm đều được chuẩn hóa tên gốc, gom nhóm khoa học theo từng <strong>Hệ Liệt nhiều phần</strong> và đi kèm hồ sơ bài viết phân tích cốt truyện, hệ thống cảnh giới tu luyện, tuyến nhân vật và đánh giá nhịp phim độc lập từ Ban Biên Tập.
          </p>
        </section>

        <section className="space-y-3.5">
          <h2 className="text-lg sm:text-xl font-extrabold text-cyan-300 flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-400" />
            <span>2. Quy trình thẩm định &amp; biên tập nội dung 4 bước</span>
          </h2>
          <ul className="space-y-3">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-cyan-400 flex-shrink-0 mt-0.5" />
              <span>
                <strong>Tiêu chuẩn thời lượng trọn vẹn (&ge; 30 phút đến 15 giờ):</strong> Hệ thống kiên quyết loại bỏ 100% clip cắt ngắn vài phút, video lồng nhạc/karaoke hoặc livestream bán hàng. Chỉ những bản tổng hợp trọn bộ có cốt truyện và thuyết minh/phụ đề hoàn chỉnh mới được đưa vào danh mục.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-cyan-400 flex-shrink-0 mt-0.5" />
              <span>
                <strong>Đối chiếu tên tác phẩm chuẩn &amp; biên mục Hệ Liệt:</strong> Mỗi bộ phim được kiểm chứng chéo để khôi phục đúng tên tác phẩm gốc và sắp xếp tuần tự từ Phần 1 / Mùa 1 tới tập mới nhất tại chuyên trang{' '}
                <Link href="/bo-phim" className="text-cyan-400 font-semibold underline">
                  Hệ Liệt Trọn Bộ
                </Link>{' '}
                và{' '}
                <Link href="/bang-xep-hang" className="text-cyan-400 font-semibold underline">
                  Bảng Xếp Hạng Phim Hot
                </Link>
                .
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-cyan-400 flex-shrink-0 mt-0.5" />
              <span>
                <strong>Bài phân tích chuyên sâu &amp; chấm điểm biên tập:</strong> Ban biên tập xây dựng hệ thống hơn 2.250 bài bình luận độc bản phân tích xung đột mở màn, bước ngoặt cốt truyện, hệ thống nhân vật và bảng giải đáp thắc mắc (FAQ) giúp người đọc hiểu sâu bối cảnh trước và sau khi thưởng thức.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-cyan-400 flex-shrink-0 mt-0.5" />
              <span>
                <strong>Kiểm định kỹ thuật trình phát tự động:</strong> Hệ thống tự động kiểm tra trạng thái hoạt động của trình phát nhúng định kỳ nhằm kịp thời cập nhật hoặc loại bỏ các nguồn phát bị lỗi từ nền tảng gốc.
              </span>
            </li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg sm:text-xl font-extrabold text-cyan-300 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <span>3. Nguyên tắc bản quyền nhúng công khai &amp; Tuân thủ DMCA</span>
          </h2>
          <p>
            DaoDaoReview.com hoạt động như một chuyên trang biên tập, đánh giá và lập chỉ mục nội dung giải trí. Chúng tôi <strong>không lưu trữ tệp video</strong> trên máy chủ riêng mà chỉ sử dụng mã nhúng công khai chính thức (Official Public Embed Player) do YouTube và Facebook cung cấp đối với các video được chủ kênh cho phép nhúng công khai.
          </p>
          <p>
            Mọi quyền sở hữu trí tuệ đối với video thuộc về các nhà sản xuất và kênh phát hành gốc. Nếu chủ sở hữu bản quyền không muốn tác phẩm xuất hiện dưới dạng nhúng, vui lòng gửi yêu cầu qua trang{' '}
            <Link href="/dmca" className="text-cyan-400 font-semibold underline">
              Chính sách Bản quyền DMCA
            </Link>{' '}
            hoặc{' '}
            <Link href="/contact" className="text-cyan-400 font-semibold underline">
              Liên hệ Ban Biên Tập
            </Link>{' '}
            để được hỗ trợ gỡ bỏ trong vòng 24 giờ làm việc.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg sm:text-xl font-extrabold text-cyan-300 flex items-center gap-2">
            <Globe className="w-5 h-5 text-fuchsia-400" />
            <span>4. Hệ thống 7 chuyên mục trụ cột &amp; Phiên bản Quốc tế (/en)</span>
          </h2>
          <p>
            Kho nội dung trên Đao Đao Review được phân loại vào 7 chuyên mục chuyên sâu cùng{' '}
            <Link href="/en" className="text-emerald-300 font-semibold underline">
              Phiên bản Tiếng Anh (English Edition)
            </Link>{' '}
            phục vụ khán giả quốc tế tìm hiểu thuật ngữ tu tiên và văn hóa Donghua:
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {CATEGORY_HUBS.map((cat) => (
              <Link
                key={cat.slug}
                href={`/the-loai/${cat.slug}`}
                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-purple-900/40 border border-purple-500/30 text-xs font-bold text-cyan-200 hover:text-white transition"
              >
                {cat.label}
              </Link>
            ))}
            <Link
              href="/muc-luc"
              className="px-3 py-1.5 rounded-xl bg-cyan-950/80 border border-cyan-400/40 text-xs font-bold text-cyan-200 hover:text-white transition"
            >
              Mục Lục Toàn Kho Phim
            </Link>
          </div>
        </section>
      </article>
    </div>
  );
}
