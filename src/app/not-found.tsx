import Link from 'next/link';
import { Clock, Eye, Film, Home, Play, Search, Sparkles } from 'lucide-react';
import { getHomeDataAsync } from '@/lib/r2Store';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import { extractPartInfo, formatCleanHeadline } from '@/lib/titleFormatter';

const QUICK_CATEGORIES = [
  'Ngôn Tình - Tổng Tài',
  'Báo Thù - Trùng Sinh',
  'Xuyên Không - Cổ Đại',
  'Tiên Hiệp - Tiên Sư Xuống Núi',
  'Mạt Thế - Pháo Đài Di Động',
  'Tu Tiên 3D',
];

function cleanChannelBadge(ch?: string): string {
  if (!ch) return 'Đao Đao Review';
  return ch.replace(/\s*#\d+(?:\.\d+)?$/, '').trim() || 'Đao Đao Review';
}

export default async function NotFound() {
  let hotMovies: any[] = [];
  try {
    const homeData = await getHomeDataAsync();
    hotMovies = (homeData.initialSeries || []).slice(0, 12);
  } catch {
    hotMovies = [];
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {/* Khung thông báo thân thiện + Thanh tìm kiếm cứu khách tức thì */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0e0720]/95 via-[#0a0514]/95 to-slate-950 border border-cyan-500/30 rounded-3xl p-6 sm:p-8 shadow-[0_0_40px_rgba(6,182,212,0.14)]">
        <div className="max-w-3xl mx-auto text-center space-y-5">
          <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs sm:text-sm font-semibold">
            <Film className="w-4 h-4 text-cyan-400" />
            <span>Liên kết cũ đã được cập nhật hoặc gộp vào bản Full Trọn Bộ</span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold bg-gradient-to-r from-cyan-400 via-fuchsia-400 to-purple-400 bg-clip-text text-transparent leading-tight">
            Tìm Nhanh Bộ Phim Bạn Muốn Xem
          </h1>

          <p className="text-sm sm:text-base text-slate-300/85 max-w-2xl mx-auto">
            Đường dẫn bạn vừa bấm có thể đã được nâng cấp sang bản thuyết minh dài trọn bộ mới hơn. Nhập tên phim bên dưới hoặc chọn xem ngay các bộ phim đang thịnh hành!
          </p>

          {/* Thanh tìm kiếm chuyển thẳng sang kết quả lọc tại Trang Chủ */}
          <form action="/" method="GET" className="flex flex-col sm:flex-row gap-3 max-w-2xl mx-auto pt-1">
            <div className="relative flex-1">
              <Search className="w-5 h-5 text-cyan-400 absolute left-4 top-3.5" />
              <input
                type="text"
                name="q"
                placeholder="Nhập tên phim, nhân vật hoặc thể loại (VD: mạt thế, tiểu sư muội, trùng sinh)..."
                className="w-full bg-slate-950/95 border border-slate-700 hover:border-cyan-500/50 focus:border-cyan-400 rounded-2xl pl-12 pr-4 py-3 text-sm sm:text-base text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 text-white font-bold text-sm sm:text-base shadow-[0_0_20px_rgba(6,182,212,0.35)] transition cursor-pointer whitespace-nowrap"
            >
              <Search className="w-4 h-4" />
              <span>Tìm Phim Ngay</span>
            </button>
          </form>

          {/* Các thẻ thể loại gợi ý nhanh */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-bold transition"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Trang Chủ</span>
            </Link>
            {QUICK_CATEGORIES.map((cat) => (
              <Link
                key={cat}
                href={`/?cat=${encodeURIComponent(cat)}`}
                className="px-3.5 py-1.5 rounded-xl bg-slate-900/90 hover:bg-purple-900/40 border border-slate-800 hover:border-purple-500/40 text-slate-300 hover:text-white text-xs font-medium transition"
              >
                {cat}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Kệ Phim Full Trọn Bộ Đang Hot — Giữ chân 100% khách truy cập */}
      {hotMovies.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-5 h-5 text-fuchsia-400" />
              <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                Phim Full Trọn Bộ Đang Xem Nhiều Nhất
              </h2>
            </div>
            <Link
              href="/"
              className="text-xs sm:text-sm font-semibold text-cyan-400 hover:text-cyan-300 transition"
            >
              Xem toàn bộ 5.000+ phim &rarr;
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {hotMovies.map((series) => {
              const cleanTitle = formatCleanHeadline(series.title);
              const partMeta = extractPartInfo(series.title);
              const thumb = getSafeThumbnail(series.thumbnail, series.id || series.title);
              const duration = series.episodes?.[0]?.duration;

              return (
                <Link
                  key={series.id || series.slug}
                  href={`/watch/${series.slug}`}
                  className="group flex flex-col justify-between bg-slate-900/70 rounded-2xl border border-purple-900/40 hover:border-cyan-500/60 overflow-hidden shadow-lg transition duration-300 hover:-translate-y-1 hover:shadow-[0_0_25px_rgba(6,182,212,0.2)]"
                >
                  <div>
                    <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                      <img
                        src={thumb}
                        alt={cleanTitle}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      <div className="absolute inset-0 bg-black/20 group-hover:bg-black/5 transition flex items-center justify-center opacity-0 group-hover:opacity-100">
                        <div className="w-10 h-10 rounded-full bg-cyan-500/90 text-white flex items-center justify-center shadow-[0_0_15px_rgba(6,182,212,0.8)]">
                          <Play className="w-4 h-4 fill-white ml-0.5" />
                        </div>
                      </div>
                      {partMeta.badge && (
                        <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-fuchsia-600/90 text-[11px] font-bold text-white shadow-sm">
                          {partMeta.badge}
                        </span>
                      )}
                      {duration && (
                        <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/85 text-[11px] font-mono font-bold text-amber-300 border border-amber-500/40 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-amber-400" />
                          {duration}
                        </span>
                      )}
                    </div>

                    <div className="p-4 pb-2 space-y-1.5">
                      <h3 className="font-bold text-sm sm:text-base text-white group-hover:text-cyan-300 line-clamp-2 min-h-[2.6rem] leading-snug transition">
                        {cleanTitle}
                      </h3>
                      <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                        {series.description}
                      </p>
                    </div>
                  </div>

                  <div className="px-4 pb-3.5 pt-2 flex items-center justify-between gap-2 text-xs text-slate-400 border-t border-slate-800/60 mt-1">
                    <span className="truncate font-medium text-slate-300">
                      {cleanChannelBadge(series.channelName)}
                    </span>
                    <span className="flex items-center gap-1 flex-shrink-0">
                      <Eye className="w-3 h-3 text-cyan-400" />
                      {(series.totalViews || series.episodes?.[0]?.viewsCount || 18500).toLocaleString()}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
