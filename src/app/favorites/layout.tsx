import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Tủ Phim Yêu Thích Cá Nhân | Đao Đao',
  description: 'Danh sách các bộ phim hoạt hình 3D và phim ngắn trọn bộ bạn đã lưu trên thiết bị.',
  robots: {
    index: false,
    follow: true,
  },
};

export default function FavoritesLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
