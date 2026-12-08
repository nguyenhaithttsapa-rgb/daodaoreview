export function cleanCaption(raw: string): string {
  if (!raw) return '';
  // Tách các dòng
  const lines = raw.split('\n').map(l => l.trim()).filter(Boolean);
  
  // Lọc bỏ dòng chứa link Shopee / tiếp thị liên kết / mỹ phẩm / mua ngay
  const cleanLines = lines.filter((l) => {
    const low = l.toLowerCase();
    return (
      !low.includes('http') &&
      !low.includes('shopee') &&
      !low.includes('lazada') &&
      !low.includes('mua ngay') &&
      !low.includes('khẩu trang') &&
      !low.includes('giỏ hàng') &&
      !low.includes('bảng phấn mắt') &&
      !low.includes('phấn má hồng') &&
      !low.includes('sữa rửa mặt') &&
      !low.includes('kem đánh răng') &&
      !low.includes('kem chống nắng') &&
      !low.includes('serum hỗ trợ') &&
      !low.includes('gel giữ nếp') &&
      !low.includes('xịt dưỡng căng bóng') &&
      !low.includes('torriden') &&
      !l.includes('Thùng') &&
      !l.includes('chiếc')
    );
  });

  let title = cleanLines.length > 0 ? cleanLines[0] : lines[0] || '';
  
  // Xóa hashtag và ký tự đặc biệt
  title = title
    .replace(/#\w+/g, '')
    .replace(/[🔥⚡💥✨🎉🎬❤️👍👇👉\[\]\(\)]/g, '')
    .replace(/(?:tập|tap|part|ep|hồi)\s*\d+/gi, '')
    .replace(/#\d+/g, '')
    .replace(/\s*-\s*$/, '')
    .replace(/\s*:\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  return title;
}
