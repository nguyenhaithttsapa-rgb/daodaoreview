import { Metadata } from 'next';
import Link from 'next/link';
import { ChevronRight, FileText } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Terms of Service | Dao Dao Review',
  description:
    'Terms of Service governing access to DaoDaoReview.com’s editorial reviews, lore guides, and third-party embedded video players.',
  alternates: {
    canonical: 'https://daodaoreview.com/en/terms',
    languages: {
      'en': 'https://daodaoreview.com/en/terms',
      'vi-VN': 'https://daodaoreview.com/terms',
      'x-default': 'https://daodaoreview.com/terms',
    },
  },
};

export default function EnTermsPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <nav className="flex items-center gap-2 text-sm text-slate-400">
        <Link href="/en" className="hover:text-white transition">English Home</Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-cyan-400 font-semibold">Terms of Service</span>
      </nav>

      <article className="bg-[#0a0514]/85 border border-purple-900/50 rounded-3xl p-6 sm:p-8 space-y-6 text-slate-300 leading-relaxed shadow-xl">
        <header className="space-y-2 border-b border-purple-900/40 pb-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-xs font-bold">
            <FileText className="w-4 h-4" />
            <span>Effective Date: December 26, 2026</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Terms of Service</h1>
        </header>

        <p>
          By accessing or using <strong>DaoDaoReview.com</strong>, you agree to comply with these Terms of Service. If you do not agree with any provision below, please discontinue use of the Site.
        </p>

        <section className="space-y-2">
          <h2 className="text-xl font-bold text-white">1. Nature of Service &amp; Intellectual Property</h2>
          <p>
            DaoDaoReview.com operates as an editorial review publication and structured index of publicly embeddable videos hosted on third-party platforms (YouTube and Facebook). Original articles, plot analyses, UI design, and site code published by Dao Dao Review are protected by copyright and may not be scraped or republished without written consent.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-xl font-bold text-white">2. Third-Party Embedded Media</h2>
          <p>
            We do not upload, host, transcode, or store audiovisual files on our servers. All embedded streams remain hosted by and subject to the terms of YouTube (`youtube.com`) and Meta/Facebook (`facebook.com`). If an upstream creator disables embedding or removes a video, playback on our directory ceases automatically.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-xl font-bold text-white">3. Acceptable Use</h2>
          <p>
            Automated scraping, DDoS attacks, credential probing, or attempts to bypass edge security protections are strictly prohibited and blocked automatically at the network edge.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-xl font-bold text-white">4. Disclaimer of Warranties</h2>
          <p>
            All editorial reviews, Fictional lore explanations, and directory links are provided &quot;as is&quot; for informational and entertainment purposes without warranties of uninterrupted availability.
          </p>
        </section>
      </article>
    </div>
  );
}
