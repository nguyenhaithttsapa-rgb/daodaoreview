export type VideoPlatform = 'facebook' | 'youtube' | 'tiktok' | 'custom';

export interface Episode {
  id: string;
  seriesId: string;
  partNumber: number; // Ví dụ: 1, 2, 3...
  title: string;
  originalUrl: string; // Link gốc người dùng dán vào
  embedUrl: string; // Link embed chuẩn hóa để đưa vào iframe
  platform: VideoPlatform;
  aspectRatio: '9:16' | '16:9'; // Video dọc (Reels/Shorts) hay ngang
  duration?: string;
  viewsCount?: number;
  thumbnail?: string;
  publishedAt: string;
}

export interface Series {
  id: string;
  slug: string;
  title: string; // Tên phim / truyện: ví dụ "Phế Vật Ngũ Hành Linh Căn"
  description: string;
  thumbnail: string;
  channelName: string; // Kênh review: ví dụ "Đại Đạo"
  channelAvatar?: string;
  categories: string[]; // ["Tu Tiên", "Huyền Huyễn", "Trọng Sinh"]
  totalEpisodes: number;
  totalViews?: number;
  featured?: boolean;
  updatedAt: string;
  episodes: Episode[];
  isSameMovie?: boolean;
}

export interface SeoArticleBlock {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  numberedItems?: string[];
  infoTable?: { label: string; value: string }[];
}

export interface SeoArticleFaq {
  question: string;
  answer: string;
}

export interface SeoArticle {
  slug: string;
  headline: string;
  metaDescription: string;
  genreLabel: string;
  angleLabel: string;
  updatedAt: string;
  blocks: SeoArticleBlock[];
  faqs?: SeoArticleFaq[];
}
