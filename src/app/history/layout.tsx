import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Lịch Sử Xem Phim Cá Nhân | Đao Đao',
  description: 'Danh sách các bộ phim và tập phim bạn đã theo dõi gần đây trên thiết bị.',
  robots: {
    index: false,
    follow: true,
  },
};

export default function HistoryLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
