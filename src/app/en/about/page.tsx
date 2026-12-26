import { Metadata } from 'next';
import Link from 'next/link';
import { Award, BookOpen, ChevronRight, ShieldCheck } from 'lucide-react';

export const metadata: Metadata = {
  title: 'About Us & Editorial Standards | Dao Dao Review (English)',
  description:
    'Learn about Dao Dao Review’s editorial mission, 3D Donghua & Asian short-drama curation standards, quality gatekeeping, and copyright compliance.',
  alternates: {
    canonical: 'https://daodaoreview.com/en/about',
    languages: {
      'en': 'https://daodaoreview.com/en/about',
      'vi-VN': 'https://daodaoreview.com/about',
      'x-default': 'https://daodaoreview.com/about',
    },
  },
};

export default function EnAboutPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <nav className="flex items-center gap-2 text-sm text-slate-400">
        <Link href="/en" className="hover:text-white transition">English Home</Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-cyan-400 font-semibold">About &amp; Editorial Policy</span>
      </nav>

      <article className="bg-[#0a0514]/85 border border-purple-900/50 rounded-3xl p-6 sm:p-8 space-y-6 text-slate-300 leading-relaxed shadow-xl">
        <header className="space-y-2 border-b border-purple-900/40 pb-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-xs font-bold">
            <BookOpen className="w-4 h-4" />
            <span>Independent Editorial Portal</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            About Dao Dao Review &amp; Our Editorial Methodology
          </h1>
        </header>

        <p>
          <strong>DaoDaoReview.com</strong> is a bilingual editorial review, lore archive, and long-form viewing directory dedicated to Chinese 3D cultivation animations (<em>Donghua / Xianxia / Xuanhuan</em>), apocalypse survival sagas, historical transmigration narratives, and modern Asian short-drama compilations.
        </p>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-400" />
            <span>Our Strict 4-Point Quality Gatekeeping Standard</span>
          </h2>
          <ul className="list-disc pl-5 space-y-2 text-sm sm:text-base">
            <li>
              <strong>Long-Form Narrative Completeness (≥ 30 Minutes):</strong> We strictly exclude fragmented 1-to-3-minute teaser clips, music videos, and clickbait snippets. Every entry must deliver at least 30 minutes (and frequently 2 to 20+ hours) of coherent story progression.
            </li>
            <li>
              <strong>Official Embed Verification:</strong> We never host, rip, or re-upload video files. All players use official public embed APIs provided by YouTube and Facebook (`youtube.com/embed` and `facebook.com/plugins/video.php`), ensuring views and creator attribution remain with the original publishing channels.
            </li>
            <li>
              <strong>Original Editorial Commentary &amp; Lore Guides:</strong> Our editorial team accompanies indexed titles with structured plot synopses, cultivation power-system explanations, pacing scorecards, and multi-season viewing order guides in both Vietnamese and English.
            </li>
            <li>
              <strong>Clean Reader Experience:</strong> Zero pop-under malware, zero deceptive download buttons, and zero intrusive overlay spam.
            </li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <span>Bilingual Transparency for International Viewers</span>
          </h2>
          <p>
            Many long-form 3D Donghua and Asian short-drama compilations distributed across Southeast Asia carry Vietnamese voiceover or narration over the original high-definition visuals. Our <strong>English Edition (<code>/en</code>)</strong> bridges the language gap for overseas diaspora viewers and international genre fans by providing clean English synopses, episode trackers, and lore context alongside the embedded player.
          </p>
        </section>

        <footer className="pt-4 border-t border-purple-900/40 text-sm text-slate-400">
          For editorial inquiries, partnership proposals, or copyright questions, please visit our{' '}
          <Link href="/en/contact" className="text-cyan-400 underline">Contact Page</Link> or email{' '}
          <strong className="text-slate-200">contact@daodaoreview.com</strong>.
        </footer>
      </article>
    </div>
  );
}
