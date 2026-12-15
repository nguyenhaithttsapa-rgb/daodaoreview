interface AdBannerProps {
  position?: 'top' | 'sidebar' | 'bottom';
  className?: string;
}

/**
 * Khung vị trí quảng cáo sạch: chỉ hiển thị khi đã cấu hình mã quảng cáo chính thức,
 * tuyệt đối không hiển thị khung quảng cáo giả hoặc nút bấm chết.
 */
export default function AdBanner({ position = 'top', className = '' }: AdBannerProps) {
  void position;
  void className;
  return null;
}
