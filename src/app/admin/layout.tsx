import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Quản Trị Hệ Thống | Đao Đao Review',
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
