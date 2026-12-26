import { Metadata } from 'next';
import Link from 'next/link';
import { ChevronRight, Mail, Shield } from 'lucide-react';
import ContactForm from '@/components/ContactForm';

export const metadata: Metadata = {
  title: 'Contact & Editorial Inquiries | Dao Dao Review',
  description:
    'Contact the DaoDaoReview.com editorial desk for content suggestions, advertising partnerships, or 24-hour DMCA support.',
  alternates: {
    canonical: 'https://daodaoreview.com/en/contact',
    languages: {
      'en': 'https://daodaoreview.com/en/contact',
      'vi-VN': 'https://daodaoreview.com/contact',
      'x-default': 'https://daodaoreview.com/contact',
    },
  },
};

export default function EnContactPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <nav className="flex items-center gap-2 text-sm text-slate-400">
        <Link href="/en" className="hover:text-white transition">English Home</Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-cyan-400 font-semibold">Contact</span>
      </nav>

      <article className="bg-[#0a0514]/85 border border-purple-900/50 rounded-3xl p-6 sm:p-8 space-y-6 text-slate-300 leading-relaxed shadow-xl">
        <header className="space-y-2 border-b border-purple-900/40 pb-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-xs font-bold">
            <Mail className="w-4 h-4" />
            <span>24/7 Editorial Desk</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            Contact &amp; Media Partnerships
          </h1>
        </header>

        <p>
          The <strong>DaoDaoReview.com</strong> editorial team welcomes feedback from international Donghua readers, creator channels, and advertising partners.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-cyan-500/30 space-y-2">
            <div className="flex items-center gap-2 text-cyan-300 font-bold">
              <Mail className="w-4 h-4" />
              <span>General &amp; Advertising</span>
            </div>
            <p className="text-sm text-slate-300">
              Email: <strong className="text-white">contact@daodaoreview.com</strong>
            </p>
            <p className="text-xs text-slate-400">
              Report broken embeds, request English lore guides, or inquire about sponsorship placements.
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900/80 border border-purple-500/30 space-y-2">
            <div className="flex items-center gap-2 text-fuchsia-300 font-bold">
              <Shield className="w-4 h-4" />
              <span>Copyright &amp; DMCA</span>
            </div>
            <p className="text-sm text-slate-300">
              Email: <strong className="text-white">dmca@daodaoreview.com</strong>
            </p>
            <p className="text-xs text-slate-400">
              Embed removal requests under our{' '}
              <Link href="/en/dmca" className="text-cyan-400 underline">
                DMCA Policy
              </Link>{' '}
              are resolved within 24 hours.
            </p>
          </div>
        </div>

        <ContactForm />
      </article>
    </div>
  );
}
