import { Metadata } from 'next';
import Link from 'next/link';
import { ChevronRight, Lock } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Privacy Policy (GDPR, CCPA & Cookie Disclosure) | Dao Dao Review',
  description:
    'Official Privacy Policy of DaoDaoReview.com covering Google AdSense DART cookies, Google Analytics 4, GDPR/CCPA user rights, and local browser storage.',
  alternates: {
    canonical: 'https://daodaoreview.com/en/privacy-policy',
    languages: {
      'en': 'https://daodaoreview.com/en/privacy-policy',
      'vi-VN': 'https://daodaoreview.com/privacy-policy',
      'x-default': 'https://daodaoreview.com/privacy-policy',
    },
  },
};

export default function EnPrivacyPolicyPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <nav className="flex items-center gap-2 text-sm text-slate-400">
        <Link href="/en" className="hover:text-white transition">English Home</Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-cyan-400 font-semibold">Privacy Policy</span>
      </nav>

      <article className="bg-[#0a0514]/85 border border-purple-900/50 rounded-3xl p-6 sm:p-8 space-y-6 text-slate-300 leading-relaxed shadow-xl">
        <header className="space-y-2 border-b border-purple-900/40 pb-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-xs font-bold">
            <Lock className="w-4 h-4" />
            <span>Last Updated: December 26, 2026</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            Privacy Policy &amp; Cookie Disclosure
          </h1>
        </header>

        <p>
          At <strong>DaoDaoReview.com</strong> (&quot;we&quot;, &quot;our&quot;, or &quot;the Site&quot;), safeguarding visitor privacy is a foundational priority. This Privacy Policy explains what technical information is processed when you browse our website, how third-party services such as Google Analytics and Google AdSense operate, and your privacy choices under GDPR and CCPA/CPRA.
        </p>

        <section className="space-y-2">
          <h2 className="text-xl font-bold text-white">1. Information We Process</h2>
          <ul className="list-disc pl-5 space-y-2 text-sm sm:text-base">
            <li>
              <strong>No Mandatory Account Registration:</strong> Visitors can read reviews and watch embedded videos without creating an account or submitting personal identification.
            </li>
            <li>
              <strong>Local Browser Storage (`localStorage`):</strong> Watchlist bookmarks, viewing history, and sleep-timer preferences are stored locally inside your own browser and are never sold or shared with external brokers.
            </li>
            <li>
              <strong>Voluntary Contact Submissions:</strong> When you submit a message via our Contact Form or Movie Request inbox, we receive only the text and optional contact email you voluntarily provide in order to respond to your inquiry.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-xl font-bold text-white">2. Google AdSense &amp; DoubleClick DART Cookies</h2>
          <p>
            Third-party vendors, including <strong>Google</strong>, use cookies (such as the DoubleClick DART cookie) to serve ads based on a user&apos;s prior visits to DaoDaoReview.com or other websites on the internet.
          </p>
          <ul className="list-disc pl-5 space-y-2 text-sm sm:text-base">
            <li>
              Google&apos;s use of advertising cookies enables it and its partners to serve relevant advertisements to users based on their visit to our Site and/or other sites on the Internet.
            </li>
            <li>
              Users may opt out of personalized advertising at any time by visiting{' '}
              <a href="https://myadcenter.google.com/" target="_blank" rel="noopener noreferrer" className="text-cyan-400 underline">
                Google Ads Settings (My Ad Center)
              </a>{' '}
              or by visiting{' '}
              <a href="https://www.aboutads.info/choices/" target="_blank" rel="noopener noreferrer" className="text-cyan-400 underline">
                www.aboutads.info/choices
              </a>.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-xl font-bold text-white">3. Google Analytics 4 &amp; Embedded Third-Party Players</h2>
          <p>
            We use <strong>Google Analytics 4</strong> to measure aggregate traffic, page performance, and content popularity using anonymized telemetry. Additionally, pages containing official embedded video players from <strong>YouTube</strong> (`youtube.com`) or <strong>Facebook</strong> (`facebook.com`) are subject to Google&apos;s and Meta&apos;s respective privacy policies when you interact with playback controls.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-xl font-bold text-white">4. GDPR (EEA/UK) &amp; CCPA/CPRA (California) Rights</h2>
          <p>
            Depending on your jurisdiction, you have the right to request access to, correction of, or deletion of personal data voluntarily submitted to us, as well as the right to restrict cookie tracking through your browser settings or consent preferences. We do not sell personal information to third parties.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-xl font-bold text-white">5. Contact Data Protection Officer</h2>
          <p>
            If you have any questions regarding this Privacy Policy or wish to exercise your data rights, please email us at{' '}
            <strong className="text-white">contact@daodaoreview.com</strong>.
          </p>
        </section>
      </article>
    </div>
  );
}
