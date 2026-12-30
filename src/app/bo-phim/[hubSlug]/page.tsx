import { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  BookOpen,
  ChevronRight,
  Clock,
  Eye,
  Flame,
  Layers,
  Play,
  Sparkles,
} from 'lucide-react';
import { getFranchiseHubBySlugAsync, getHubsIndexAsync } from '@/lib/r2Store';
import { getCategoryHubBySlug } from '@/lib/hubConfig';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';

export const dynamic = 'force-dynamic';

interface HubPageProps {
  params: Promise<{ hubSlug: string }>;
}

export async function generateMetadata({ params }: HubPageProps): Promise<Metadata> {
  const { hubSlug } = await params;
  const hub = await getFranchiseHubBySlugAsync(hubSlug);
  if (!hub) {
    return {
      title: 'Khám Phá Hệ Liệt Phim Dài Kỳ | Đao Đao Review',
      robots: { index: false, follow: true },
    };
  }

  const tail = ` (${hub.partCount} Phần) | Đao Đao`;
  const maxNameLen = Math.max(20, 66 - 'Trọn Bộ '.length - tail.length);
  let shortHubName = hub.title.trim();
  if (shortHubName.length > maxNameLen) {
    const cut = shortHubName.slice(0, maxNameLen);
    const sp = cut.lastIndexOf(' ');
    shortHubName = (sp >= 14 ? cut.slice(0, sp) : cut).replace(/[,:;–—-]+$/, '').trim();
  }
  const pageTitle = `Trọn Bộ ${shortHubName}${tail}`;
  const pageDesc = `Xem trọn bộ ${hub.title} đủ ${hub.partCount} phần/mùa (${hub.totalDurationLabel}) sắp xếp đúng thứ tự từ Phần 1 đến tập mới nhất thuyết minh chất lượng cao không quảng cáo.`;
  const canonicalUrl = `https://daodaoreview.com/bo-phim/${hub.hubSlug}`;
  const safeThumb = getSafeThumbnail(hub.thumbnail, hub.hubSlug);
  const thumbUrl = safeThumb.startsWith('http') ? safeThumb : `https://daodaoreview.com${safeThumb}`;

  return {
    title: pageTitle,
    description: pageDesc,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title: pageTitle,
      description: pageDesc,
      url: canonicalUrl,
      siteName: 'Dao Dao Review',
      images: [{ url: thumbUrl, width: 1200, height: 630, alt: hub.title }],
      locale: 'vi_VN',
      type: 'website',
    },
  };
}

export default async function FranchiseHubPage({ params }: HubPageProps) {
  const { hubSlug } = await params;
  const [hub, allHubs] = await Promise.all([
    getFranchiseHubBySlugAsync(hubSlug),
    getHubsIndexAsync(),
  ]);

  if (!hub) {
    notFound();
  }

  const categoryDef = getCategoryHubBySlug(hub.primaryCategorySlug);
  const firstPart = hub.items[0];
  const latestPart = hub.items[hub.items.length - 1];
  const siblingHubs = (allHubs.franchises || [])
    .filter((h) => h.hubSlug !== hub.hubSlug && h.primaryCategorySlug === hub.primaryCategorySlug)
    .slice(0, 6);

  const schemaGraph = [
    {
      '@type': 'CollectionPage',
      name: `Trọn Bộ ${hub.title} — Đủ ${hub.partCount} Phần Thuyết Minh`,
      description: `Mục lục tổng hợp trọn bộ ${hub.title} gồm ${hub.partCount} phần (${hub.totalDurationLabel}) theo đúng thứ tự cốt truyện.`,
      url: `https://daodaoreview.com/bo-phim/${hub.hubSlug}`,
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: hub.items.length,
        itemListElement: hub.items.map((item, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: item.cleanTitle,
          url: `https://daodaoreview.com/watch/${item.slug}`,
        })),
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: 'https://daodaoreview.com/' },
        { '@type': 'ListItem', position: 2, name: 'Hệ Liệt Phim', item: 'https://daodaoreview.com/bo-phim' },
        {
          '@type': 'ListItem',
          position: 3,
          name: `Trọn Bộ ${hub.title}`,
          item: `https://daodaoreview.com/bo-phim/${hub.hubSlug}`,
        },
      ],
    },
    {
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: `Bộ phim ${hub.title} hiện có tổng cộng bao nhiêu phần trên Đao Đao Review?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `Hệ liệt ${hub.title} hiện đã được cập nhật ${hub.partCount} phần/mùa (tổng thời lượng khoảng ${hub.totalDurationLabel}), sắp xếp tuần tự từ phần mở đầu đến phần mới nhất trên trang này.`,
          },
        },
        {
          '@type': 'Question',
          name: `Thứ tự xem chuẩn của bộ ${hub.title} bắt đầu từ phần nào?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `Bạn nên bắt đầu từ mục số 1 (${firstPart?.cleanTitle || hub.title}) ở đầu danh sách bên dưới và xem lần lượt theo số thứ tự tăng dần để nắm trọn mạch truyện.`,
          },
        },
      ],
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({ '@context': 'https://schema.org', '@graph': schemaGraph }),
        }}
      />

      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-sm text-slate-400 overflow-x-auto whitespace-nowrap">
        <Link href="/" className="hover:text-white transition">
          Trang chủ
        </Link>
        <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />
        <Link href="/bo-phim" className="hover:text-white transition">
          Hệ Liệt Trọn Bộ
        </Link>
        {categoryDef && (
          <>
            <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />
            <Link href={`/the-loai/${categoryDef.slug}`} className="hover:text-cyan-300 transition">
              {categoryDef.shortLabel}
            </Link>
          </>
        )}
        <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />
        <span className="text-cyan-400 font-semibold">{hub.title}</span>
      </nav>

      {/* Hero Banner Hệ Liệt */}
      <section className="bg-gradient-to-br from-[#0e0720]/95 via-[#0a0514]/95 to-slate-950 border border-cyan-500/35 rounded-3xl p-5 sm:p-7 shadow-[0_0_40px_rgba(6,182,212,0.14)]">
        <div className="flex flex-col md:flex-row gap-6 items-start">
          <div className="relative w-full md:w-80 aspect-video rounded-2xl overflow-hidden border border-purple-800/60 bg-slate-950 flex-shrink-0 shadow-xl">
            <img
              src={getSafeThumbnail(hub.thumbnail, hub.hubSlug)}
              alt={`Trọn bộ ${hub.title}`}
              className="w-full h-full object-cover"
            />
            <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-black/85 text-xs font-mono font-bold text-amber-300 border border-amber-500/40 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>{hub.totalDurationLabel}</span>
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/40 uppercase tracking-wider">
                Hệ Liệt Dài Kỳ • {hub.partCount} Phần/Mùa
              </span>
              {categoryDef && (
                <Link
                  href={`/the-loai/${categoryDef.slug}`}
                  className="px-3 py-1 rounded-full text-xs font-bold bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/40 hover:bg-fuchsia-500/25 transition"
                >
                  {categoryDef.label}
                </Link>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white leading-tight">
              Trọn Bộ {hub.title} — Mục Lục Đủ {hub.partCount} Phần Thuyết Minh
            </h1>

            <p className="text-sm sm:text-base text-slate-300/90 leading-relaxed">
              Trang tổng hợp chính thức toàn bộ <strong className="text-cyan-300">{hub.partCount} phần/mùa</strong> ({hub.totalEpisodes} tập nguồn phát, tổng thời lượng <strong className="text-amber-300">{hub.totalDurationLabel}</strong>) của hệ liệt <strong>{hub.title}</strong>. Tất cả các phần dưới đây đã được chuẩn hóa theo đúng trình tự diễn biến cốt truyện để bạn bấm xem nối tiếp dễ dàng nhất.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {firstPart && (
                <Link
                  href={`/watch/${firstPart.slug}`}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 text-white font-bold text-sm shadow-[0_0_20px_rgba(6,182,212,0.35)] transition"
                >
                  <Play className="w-4 h-4 fill-white" />
                  <span>Xem Ngay Từ Đầu ({firstPart.partBadge || 'Phần 1'})</span>
                </Link>
              )}
              {latestPart && latestPart.slug !== firstPart?.slug && (
                <Link
                  href={`/watch/${latestPart.slug}`}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-purple-500/40 text-fuchsia-300 font-bold text-sm transition"
                >
                  <Flame className="w-4 h-4 text-fuchsia-400" />
                  <span>Xem Phần Mới Nhất ({latestPart.partBadge || `#${hub.partCount}`})</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Bảng Mục Lục Nhanh (Quick Jump Chips) khi bộ phim có nhiều mùa */}
      {hub.items.length >= 4 && (
        <section className="bg-[#0a0514]/70 border border-purple-900/40 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-cyan-300">
            <BookOpen className="w-4 h-4" />
            <span>Chọn Nhanh Phần / Mùa Theo Thứ Tự:</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {hub.items.map((item, idx) => (
              <Link
                key={item.slug}
                href={`/watch/${item.slug}`}
                className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-cyan-600/25 border border-slate-800 hover:border-cyan-400 text-xs font-semibold text-slate-200 hover:text-cyan-200 transition"
              >
                {item.partBadge || `Phần ${idx + 1}`}
                {item.duration ? ` (${item.duration})` : ''}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Lưới Toàn Bộ Các Phần Đã Sắp Xếp Chuẩn */}
      <section className="space-y-4">
        <h2 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
          <Layers className="w-5 h-5 text-fuchsia-400" />
          <span>Danh Sách Đầy Đủ Các Phần Của {hub.title}</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
          {hub.items.map((item, idx) => (
            <Link
              key={item.slug}
              href={`/watch/${item.slug}`}
              className="group flex flex-col justify-between bg-slate-900/65 rounded-2xl border border-purple-900/35 hover:border-cyan-500/50 overflow-hidden shadow-lg transition duration-300 hover:-translate-y-1 hover:shadow-[0_0_25px_rgba(6,182,212,0.2)]"
            >
              <div>
                <div className="relative aspect-video w-full overflow-hidden bg-slate-800">
                  <img
                    src={getSafeThumbnail(item.thumbnail, item.id || item.title)}
                    alt={item.cleanTitle}
                    loading={idx < 6 ? 'eager' : 'lazy'}
                    decoding="async"
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                  <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded bg-black/80 text-[11px] font-mono font-bold text-cyan-300 border border-cyan-500/40">
                    #{idx + 1}
                  </span>
                  {item.partBadge && (
                    <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded bg-fuchsia-600/95 text-[11px] font-bold text-white shadow-sm">
                      {item.partBadge}
                    </span>
                  )}
                  {item.duration && (
                    <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/85 text-[11px] font-mono font-bold text-amber-300 border border-amber-500/40 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-amber-400" />
                      {item.duration}
                    </span>
                  )}
                </div>

                <div className="p-4 pb-2 space-y-1.5">
                  <h3 className="font-bold text-base text-white group-hover:text-cyan-300 line-clamp-2 min-h-[2.75rem] leading-snug transition">
                    {item.cleanTitle}
                  </h3>
                  <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>

              <div className="px-4 pb-3.5 pt-2 flex items-center justify-between gap-2 text-xs text-slate-400 border-t border-slate-800/60 mt-1">
                <span className="truncate font-medium text-slate-300">{item.channelName}</span>
                <span className="flex items-center gap-1 flex-shrink-0">
                  <Eye className="w-3 h-3 text-cyan-400" />
                  {item.totalViews.toLocaleString()}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Các Hệ Liệt Cùng Thể Loại */}
      {siblingHubs.length > 0 && (
        <section className="pt-6 border-t border-purple-900/40 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-cyan-400" />
              <span>Hệ Liệt Dài Kỳ Cùng Thể Loại Đang Hot</span>
            </h2>
            <Link href="/bo-phim" className="text-xs sm:text-sm text-cyan-400 hover:underline font-semibold">
              Xem tất cả hệ liệt &rarr;
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {siblingHubs.map((sh) => (
              <Link
                key={sh.hubSlug}
                href={`/bo-phim/${sh.hubSlug}`}
                className="group rounded-xl overflow-hidden bg-[#0a0514]/80 border border-purple-900/40 hover:border-cyan-500/50 transition flex flex-col"
              >
                <div className="aspect-video w-full overflow-hidden bg-slate-900 relative">
                  <img
                    src={getSafeThumbnail(sh.thumbnail, sh.hubSlug)}
                    alt={sh.title}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                  <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-cyan-600/90 text-[10px] font-bold text-white">
                    {sh.partCount} Phần
                  </span>
                </div>
                <div className="p-2.5 flex-1 flex flex-col justify-between">
                  <h3 className="text-xs font-bold text-slate-200 group-hover:text-cyan-300 line-clamp-2">
                    Trọn Bộ {sh.title}
                  </h3>
                  <span className="text-[11px] text-amber-300/90 mt-1">{sh.totalDurationLabel}</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
