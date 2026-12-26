import { Metadata } from 'next';
import Link from 'next/link';
import { ChevronRight, Shield } from 'lucide-react';

export const metadata: Metadata = {
  title: 'DMCA Copyright Policy | Dao Dao Review',
  description:
    'Digital Millennium Copyright Act (DMCA) compliance policy and 24-hour embed removal procedure for DaoDaoReview.com.',
  alternates: {
    canonical: 'https://daodaoreview.com/en/dmca',
    languages: {
      'en': 'https://daodaoreview.com/en/dmca',
      'vi-VN': 'https://daodaoreview.com/dmca',
      'x-default': 'https://daodaoreview.com/dmca',
    },
  },
};

export default function EnDmcaPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <nav className="flex items-center gap-2 text-sm text-slate-400">
        <Link href="/en" className="hover:text-white transition">English Home</Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-cyan-400 font-semibold">DMCA Copyright</span>
      </nav>

      <article className="bg-[#0a0514]/85 border border-purple-900/50 rounded-3xl p-6 sm:p-8 space-y-6 text-slate-300 leading-relaxed shadow-xl">
        <header className="space-y-2 border-b border-purple-900/40 pb-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-fuchsia-500/15 border border-fuchsia-500/35 text-fuchsia-300 text-xs font-bold">
            <Shield className="w-4 h-4" />
            <span>17 U.S.C. § 512 Safe Harbor Compliance</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            DMCA Copyright &amp; Takedown Policy
          </h1>
        </header>

        <p>
          <strong>DaoDaoReview.com</strong> respects the intellectual property rights of studios, authors, and video creators worldwide and complies fully with the Digital Millennium Copyright Act (17 U.S.C. § 512).
        </p>

        <section className="space-y-2">
          <h2 className="text-xl font-bold text-white">1. No Video Hosting Policy</h2>
          <p>
            DaoDaoReview.com does <strong>not</strong> host, store, or distribute video files on its servers. Every video player displayed on our pages utilizes the standard public iframe embed mechanism provided by YouTube or Facebook, where copyright holders retain direct control over availability, monetization, and embed permissions.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-xl font-bold text-white">2. How to Submit an Embed Removal Request</h2>
          <p>
            If you are a copyright owner (or authorized representative) and wish to have an embedded link or accompanying review entry removed from DaoDaoReview.com, please send a notice containing:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-base">
            <li>Identification of the copyrighted work claimed to be infringed.</li>
            <li>The exact URL(s) on <code>https://daodaoreview.com/...</code> you wish removed.</li>
            <li>Your contact name, organization, email address, and a good-faith statement of authorization.</li>
          </ul>
        </section>

        <section className="p-5 rounded-2xl bg-slate-900/80 border border-cyan-500/30 space-y-1.5">
          <h2 className="text-base font-bold text-cyan-300">Designated DMCA Contact</h2>
          <p className="text-sm">
            Email: <strong className="text-white">dmca@daodaoreview.com</strong>
          </p>
          <p className="text-xs text-slate-400">
            Verified removal requests are processed and delisted within <strong>24 hours</strong>.
          </p>
        </section>
      </article>
    </div>
  );
}
