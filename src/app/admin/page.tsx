'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { Series } from '@/types/video';
import { parseVideoUrl } from '@/lib/parser';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import { PlusCircle, Link as LinkIcon, Film, CheckCircle2, AlertCircle, PlaySquare, Layers, Search, Bot, Trash2, ShieldCheck, Sparkles, Video, Upload, Image as ImageIcon, Eye, Play, ExternalLink, RefreshCw, Pause, Stethoscope, Lightbulb, BellRing } from 'lucide-react';

const FB_BOOKMARKLET_CODE =
  "javascript:(function(){try{var u=location.href;var main=document.querySelector('[role=\"main\"]')||document.body;var btns=main.querySelectorAll('div[role=\"button\"]');for(var i=0;i<btns.length;i++){var bt=(btns[i].innerText||'').trim();if(bt==='Xem thêm'||bt==='See more'){try{btns[i].click();}catch(e){}}}var dirs=main.querySelectorAll('div[dir=\"auto\"],span[dir=\"auto\"]');var lines=[];for(var j=0;j<dirs.length;j++){var t=(dirs[j].innerText||'').replace(/\\s+/g,' ').trim();if(t.length>=6&&t.length<=600&&!/^(Thích|Bình luận|Chia sẻ|Theo dõi|Đăng nhập|Xem thêm|Phát lại|Gửi|Reels)$/i.test(t)&&lines.indexOf(t)===-1){lines.push(t);if(lines.length>=6)break;}}var ch='';var hEls=main.querySelectorAll('h2 a,h3 a,a[role=\"link\"] span');for(var k=0;k<hEls.length;k++){var ct=(hEls[k].innerText||'').trim();if(ct.length>=2&&ct.length<=50&&!/^(Reels|Video|Theo dõi|Follow)$/i.test(ct)){ch=ct;break;}}var cap=lines.join(' | ').slice(0,900)||document.title||'';window.open('https://daodaoreview.com/admin?autoUrl='+encodeURIComponent(u)+'&autoText='+encodeURIComponent(cap)+'&autoChannel='+encodeURIComponent(ch),'_blank');}catch(err){alert('Lỗi đọc trang: '+err.message);}})();";

export default function AdminPage() {
  const [seriesList, setSeriesList] = useState<Series[]>([]);
  const [loading, setLoading] = useState(true);
  const [adminSearch, setAdminSearch] = useState('');
  const [selectedDetail, setSelectedDetail] = useState<Series | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Form Thêm Tập Phim
  const [selectedSeriesId, setSelectedSeriesId] = useState('');
  const [episodeUrl, setEpisodeUrl] = useState('');
  const [episodeTitle, setEpisodeTitle] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [previewParse, setPreviewParse] = useState<any>(null);
  const [epStatus, setEpStatus] = useState<string | null>(null);
  const [deleteStatus, setDeleteStatus] = useState<string | null>(null);
  const [epDelStatus, setEpDelStatus] = useState<string | null>(null);

  // Form Thêm Bộ Phim Mới
  const [newSeriesTitle, setNewSeriesTitle] = useState('');
  const [newSeriesDesc, setNewSeriesDesc] = useState('');
  const [newSeriesChannel, setNewSeriesChannel] = useState('');
  const [newSeriesThumbnail, setNewSeriesThumbnail] = useState('');
  const [newSeriesCategories, setNewSeriesCategories] = useState('Tu Tiên, Huyền Huyễn');
  const [seriesStatus, setSeriesStatus] = useState<string | null>(null);

  // Form Cào & Nhập Hàng Loạt Tự Động (Batch Scraper / Importer)
  const [batchRawText, setBatchRawText] = useState('');
  const [batchChannelName, setBatchChannelName] = useState('Đại Đạo Review');
  const [batchStatus, setBatchStatus] = useState<string | null>(null);
  const [batchResult, setBatchResult] = useState<any>(null);

  // Bot Bác Sĩ Quét Link Chết & Tự Động Thay Nguồn YouTube Chất Lượng (Giữ nguyên 100% URL)
  const [doctorLoading, setDoctorLoading] = useState(false);
  const [doctorLooping, setDoctorLooping] = useState(false);
  const doctorLoopRef = useRef(false);
  const [doctorAutoReplace, setDoctorAutoReplace] = useState(true);
  const [doctorDirection, setDoctorDirection] = useState<'oldest' | 'newest'>('oldest');
  const [doctorKeyword, setDoctorKeyword] = useState('');
  const [doctorStatusMsg, setDoctorStatusMsg] = useState<string | null>(null);
  const [doctorTotalCatalog, setDoctorTotalCatalog] = useState(0);
  const [doctorCursor, setDoctorCursor] = useState<any>({
    oldestOffset: 0,
    newestOffset: 0,
    totalScanned: 0,
    totalDeadDetected: 0,
    totalHealedYoutube: 0,
    totalHealedBackup: 0,
    lastScanAt: null,
  });
  const [doctorDeadItems, setDoctorDeadItems] = useState<any[]>([]);
  const [doctorReplacingSlug, setDoctorReplacingSlug] = useState<string | null>(null);
  const [doctorPreviewKey, setDoctorPreviewKey] = useState<string | null>(null);
  const [doctorCustomQueries, setDoctorCustomQueries] = useState<Record<string, string>>({});
  const [doctorSearchingSlug, setDoctorSearchingSlug] = useState<string | null>(null);
  const [doctorExpandedSlug, setDoctorExpandedSlug] = useState<string | null>(null);

  // Tiến độ Độ phủ Bài Phân Tích Chuyên Sâu 550–750 Từ Chuẩn Google AdSense (Mục tiêu >= 35-45%)
  const [adsenseCov, setAdsenseCov] = useState<any>(null);
  const [adsenseWritingBatch, setAdsenseWritingBatch] = useState(false);
  const [adsenseStatusMsg, setAdsenseStatusMsg] = useState<string | null>(null);

  // Hộp thư Khán Giả Yêu Cầu Phim & Báo Tập Mới (lưu trên Cloudflare R2 data/movie-requests.json)
  const [movieRequests, setMovieRequests] = useState<any[]>([]);
  const [movieReqPendingCount, setMovieReqPendingCount] = useState(0);
  const [movieReqLoading, setMovieReqLoading] = useState(false);
  const reelCrawlerSectionRef = useRef<HTMLDivElement | null>(null);

  // Bot Cào Tự Động Facebook Reels Theo Kênh / URL / Hình Ảnh
  const [reelCrawlUrl, setReelCrawlUrl] = useState('');
  const [reelCrawlChannel, setReelCrawlChannel] = useState('');
  const [reelCrawlFilmName, setReelCrawlFilmName] = useState('');
  const [reelCrawlCategory, setReelCrawlCategory] = useState('');
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [reelCrawlLoading, setReelCrawlLoading] = useState(false);
  const [reelCrawlResult, setReelCrawlResult] = useState<any>(null);

  // Danh sách video chờ duyệt & chỉnh sửa trước khi đưa vào web
  const [stagedItems, setStagedItems] = useState<any[]>([]);
  const [blockedItems, setBlockedItems] = useState<any[]>([]);
  const [aiMovieAnalysis, setAiMovieAnalysis] = useState<any | null>(null);
  const [aiHintText, setAiHintText] = useState('');
  const [aiPastedImage, setAiPastedImage] = useState<string | null>(null);
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [ytSearchQuery, setYtSearchQuery] = useState('');
  const [ytMin30Min, setYtMin30Min] = useState(true);
  const [ytSearchLoading, setYtSearchLoading] = useState(false);
  const [ytCandidates, setYtCandidates] = useState<any[]>([]);
  const [ytSearchStatus, setYtSearchStatus] = useState<string | null>(null);
  const [previewEmbedId, setPreviewEmbedId] = useState<string | null>(null);
  const [stagedPreviewIdx, setStagedPreviewIdx] = useState<number | null>(null);
  const [articleEditIdx, setArticleEditIdx] = useState<number | null>(null);
  const [articleWritingId, setArticleWritingId] = useState<string | null>(null);
  const [section1Scanning, setSection1Scanning] = useState(false);
  const [section1DragOver, setSection1DragOver] = useState(false);
  const [section1Status, setSection1Status] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);
  const [approveStatus, setApproveStatus] = useState<string | null>(null);

  // Nén ảnh chụp màn hình giữ độ nét chữ cao (tối đa 1440px JPEG 0.88 ~ 150-280KB) để Vision AI đọc nhanh & không bao giờ vượt giới hạn tải
  function compressScreenshotFile(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Không đọc được file ảnh'));
      reader.onload = (ev) => {
        const rawDataUrl = ev.target?.result as string;
        const img = new window.Image();
        img.onerror = () => resolve(rawDataUrl);
        img.onload = () => {
          const maxDim = 1440;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const scale = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawDataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.88));
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  async function applyScreenshotFile(file: File) {
    if (!file || !file.type.startsWith('image/')) return;
    const compressed = await compressScreenshotFile(file);
    setUploadedImage(compressed);
    setSection1Status('📸 Đã nhận ảnh chụp màn hình! Bấm nút "Quét Ảnh Tìm Phim YouTube & Viết Bài AdSense" ngay bên dưới.');
  }

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    void applyScreenshotFile(file);
  }

  function handleSection1Drop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setSection1DragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) {
      void applyScreenshotFile(file);
    }
  }

  function handleSection1Paste(e: React.ClipboardEvent<HTMLDivElement>) {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          void applyScreenshotFile(file);
          return;
        }
      }
    }
  }

  // Luồng Phần 1 Độc Lập: Đọc ảnh chụp màn hình bằng Vision AI -> Tìm nguồn YouTube tiếng Việt sạch -> Tự động viết bài chuẩn AdSense & đưa xuống bảng Chờ Duyệt
  async function handleScanScreenshotSection1() {
    if (!uploadedImage) {
      setSection1Status('⚠️ Bạn hãy chọn file ảnh, kéo thả ảnh hoặc bấm Ctrl+V dán ảnh chụp màn hình vào khung Phần 1 trước!');
      return;
    }
    setSection1Scanning(true);
    setSection1Status('🤖 Vision AI đang đọc chữ tên phim trên ảnh, tìm nguồn YouTube tiếng Việt sạch & viết bài phân tích chuẩn AdSense...');
    setApproveStatus(null);
    setPreviewEmbedId(null);
    try {
      const res = await fetch('/api/analyze-blocked-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filmNameHint: reelCrawlFilmName.trim(),
          channelHint: reelCrawlChannel.trim(),
          categoryHint: reelCrawlCategory.trim(),
          imageDataUrl: uploadedImage,
          minDurationSec: ytMin30Min ? 1800 : 600,
          autoStageAdSense: true,
        }),
      });
      const data = await res.json();
      if (data.success && data.analysis) {
        const an = data.analysis;
        setAiMovieAnalysis(an);
        if (an.movieTitle) setYtSearchQuery(an.movieTitle);
        setYtCandidates(an.candidates || []);
        setSection1Status(data.message || null);
        if (data.autoStagedItem) {
          setStagedItems((prev) => {
            const filtered = prev.filter((p) => p.url !== data.autoStagedItem.url);
            return [data.autoStagedItem, ...filtered];
          });
        }
      } else {
        setSection1Status('⚠️ ' + (data.error || 'Không thể phân tích ảnh chụp màn hình'));
      }
    } catch (err: any) {
      setSection1Status('⚠️ Lỗi kết nối khi quét ảnh: ' + (err?.message || ''));
    } finally {
      setSection1Scanning(false);
    }
  }

  async function runReelCrawlerBot(overrides?: {
    url?: string;
    captionHint?: string;
    channel?: string;
  }) {
    const activeUrl = (overrides?.url ?? reelCrawlUrl).trim();
    const activeChannel = (overrides?.channel ?? reelCrawlChannel).trim();
    const activeCaptionHint = (overrides?.captionHint ?? '').trim();
    if (!activeUrl && uploadedImage) {
      await handleScanScreenshotSection1();
      return;
    }
    if (!activeUrl) return;

    setReelCrawlLoading(true);
    setReelCrawlResult(null);
    setApproveStatus(null);
    setBlockedItems([]);
    setAiMovieAnalysis(null);
    setAiHintText(activeCaptionHint);
    setAiPastedImage(null);
    setYtCandidates([]);
    setYtSearchStatus(null);
    setPreviewEmbedId(null);
    try {
      const res = await fetch('/api/reel-crawler', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: activeUrl,
          channelName: activeChannel,
          filmName: reelCrawlFilmName.trim(),
          rawCaptionHint: activeCaptionHint || undefined,
          category: reelCrawlCategory.trim(),
          uploadedImage: uploadedImage || undefined,
          maxVideos: 50,
        }),
      });
      const resText = await res.text();
      let data: any;
      try {
        data = JSON.parse(resText);
      } catch (e) {
        throw new Error(res.status === 504 ? 'Máy chủ phản hồi quá thời gian (504 Gateway Timeout). Bạn hãy thử cào từng link lẻ hoặc giảm tải!' : `Máy chủ trả về lỗi (${res.status}): ${resText.slice(0, 150)}`);
      }
      setReelCrawlResult(data);
      if (Array.isArray(data.stagedItems) && data.stagedItems.length > 0) {
        setStagedItems(data.stagedItems);
      }
      if (Array.isArray(data.blockedItems) && data.blockedItems.length > 0) {
        setBlockedItems(data.blockedItems);
        if (data.aiMovieAnalysis) {
          setAiMovieAnalysis(data.aiMovieAnalysis);
        }
        setYtSearchQuery(data.initialYoutubeQuery || reelCrawlFilmName.trim() || '');
        if (Array.isArray(data.suggestedYoutubeCandidates) && data.suggestedYoutubeCandidates.length > 0) {
          setYtCandidates(data.suggestedYoutubeCandidates);
          setYtSearchStatus(`✅ AI đã phân tích & tìm thấy ${data.suggestedYoutubeCandidates.length} nguồn YouTube tiếng Việt sạch cho phép nhúng!`);
        }
      }
    } catch (err: any) {
      setReelCrawlResult({ error: 'Lỗi khi kích hoạt bot: ' + err.message });
    } finally {
      setReelCrawlLoading(false);
    }
  }

  function handlePasteScreenshotForAi(e: React.ClipboardEvent<HTMLTextAreaElement | HTMLDivElement>) {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.type.startsWith('image/')) {
        const file = it.getAsFile();
        if (!file) continue;
        e.preventDefault();
        const reader = new FileReader();
        reader.onload = (ev) => {
          setAiPastedImage(ev.target?.result as string);
        };
        reader.readAsDataURL(file);
        return;
      }
    }
  }

  async function handleRunAiAnalyzeBlockedVideo() {
    const imageToUse = aiPastedImage || uploadedImage || undefined;
    if (!aiHintText.trim() && !ytSearchQuery.trim() && !reelCrawlFilmName.trim() && !imageToUse) {
      setYtSearchStatus('⚠️ Hãy dán dòng caption / tên phim từ tab Facebook hoặc bấm Ctrl+V dán ảnh chụp màn hình video vào ô bên trên để AI phân tích!');
      return;
    }
    setAiAnalyzing(true);
    setYtSearchStatus(null);
    setPreviewEmbedId(null);
    try {
      const res = await fetch('/api/analyze-blocked-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: aiHintText.trim() || ytSearchQuery.trim(),
          filmNameHint: reelCrawlFilmName.trim(),
          channelHint: reelCrawlChannel.trim(),
          imageDataUrl: imageToUse,
          minDurationSec: ytMin30Min ? 1800 : 600,
        }),
      });
      const data = await res.json();
      if (data.success && data.analysis) {
        const an = data.analysis;
        setAiMovieAnalysis(an);
        if (an.movieTitle) {
          setYtSearchQuery(an.movieTitle);
          setBlockedItems((prev) =>
            prev.map((b, idx) =>
              idx === 0
                ? {
                    ...b,
                    detectedQuery: an.movieTitle,
                    description: an.plotSummary || b.description,
                    category: an.category || b.category,
                  }
                : b
            )
          );
        }
        setYtCandidates(an.candidates || []);
        setYtSearchStatus(data.message || null);
      } else {
        setYtSearchStatus('⚠️ ' + (data.error || 'AI không thể phân tích'));
      }
    } catch (err: any) {
      setYtSearchStatus('⚠️ Lỗi kết nối AI: ' + (err?.message || ''));
    } finally {
      setAiAnalyzing(false);
    }
  }

  async function handleSearchYoutubeReplacement(customQuery?: string) {
    const q = (typeof customQuery === 'string' ? customQuery : ytSearchQuery).trim();
    if (q.length < 2) {
      setYtSearchStatus('⚠️ Bạn hãy nhập tên bộ phim (ít nhất 2 ký tự) vào ô tìm kiếm bên trên để tìm nguồn YouTube tiếng Việt sạch!');
      return;
    }
    setYtSearchLoading(true);
    setYtSearchStatus(null);
    setPreviewEmbedId(null);
    try {
      const res = await fetch('/api/youtube-fallback-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          minDurationSec: ytMin30Min ? 1800 : 600,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setYtCandidates(data.candidates || []);
        setYtSearchStatus(data.message || null);
      } else {
        setYtSearchStatus('⚠️ ' + (data.error || 'Không thể tìm kiếm YouTube'));
      }
    } catch (err: any) {
      setYtSearchStatus('⚠️ Lỗi kết nối khi tìm YouTube: ' + (err?.message || ''));
    } finally {
      setYtSearchLoading(false);
    }
  }

  async function generateArticleForStagedItem(targetItem: any) {
    if (!targetItem?.id || !targetItem?.title) return;
    setArticleWritingId(targetItem.id);
    try {
      const res = await fetch('/api/generate-seo-article', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: String(targetItem.id),
          title: targetItem.title,
          description: targetItem.description || '',
          channelName: targetItem.channelName || 'Đao Đao Review',
          duration: targetItem.duration || '45:00',
          totalEpisodes: 1,
          categories: [targetItem.category || 'Tu Tiên', 'Hoạt Hình 3D'],
        }),
      });
      const data = await res.json();
      if (data?.article) {
        setStagedItems((prev) =>
          prev.map((it) =>
            it.id === targetItem.id
              ? {
                  ...it,
                  seoArticle: data.article,
                  articleWordCount: data.wordCount || 550,
                }
              : it
          )
        );
      }
    } catch {
      // Sẽ tự động sinh khi bấm Duyệt nếu lỗi mạng tạm thời
    } finally {
      setArticleWritingId((cur) => (cur === targetItem.id ? null : cur));
    }
  }

  function handleUpdateStagedArticleField(index: number, field: 'headline' | 'metaDescription' | 'leadParagraph', value: string) {
    setStagedItems((prev) => {
      const copy = [...prev];
      const item = copy[index];
      if (!item?.seoArticle) return prev;
      const updatedArt = { ...item.seoArticle };
      if (field === 'headline') {
        updatedArt.headline = value;
      } else if (field === 'metaDescription') {
        updatedArt.metaDescription = value;
      } else if (field === 'leadParagraph' && Array.isArray(updatedArt.blocks) && updatedArt.blocks[0]) {
        const blocksCopy = [...updatedArt.blocks];
        const firstParas = [...(blocksCopy[0].paragraphs || [])];
        firstParas[0] = value;
        blocksCopy[0] = { ...blocksCopy[0], paragraphs: firstParas };
        updatedArt.blocks = blocksCopy;
      }
      copy[index] = { ...item, seoArticle: updatedArt };
      return copy;
    });
  }

  // Nút "Cho phép nhúng thủ công": đưa thẳng video Facebook đang bị cảnh báo xuống Danh Sách Chờ Duyệt để tự xem xét, sửa tên/link và tự ấn Duyệt
  function handleForceAllowBlockedItem(blockedIdx: number) {
    const target = blockedItems[blockedIdx];
    if (!target) return;
    const cat = reelCrawlCategory.trim() || target.category || 'Tu Tiên';
    const manualFilmName = reelCrawlFilmName.trim() || ytSearchQuery.trim();
    const resolvedTitle = manualFilmName
      ? `${manualFilmName} - Review Tóm Tắt - ${cat} - Full Thuyết Minh`
      : target.title;

    const stagedManualObj = {
      ...target,
      title: resolvedTitle,
      category: cat,
      channelName: reelCrawlChannel.trim() || target.channelName || 'Đại Đạo Review',
      poster: uploadedImage || target.poster || '/avatar.jpg',
      manualOverride: true,
    };

    setStagedItems((prev) => [stagedManualObj, ...prev]);
    setBlockedItems((prev) => prev.filter((_, idx) => idx !== blockedIdx));
    if (!stagedManualObj.seoArticle) {
      void generateArticleForStagedItem(stagedManualObj);
    }
  }

  // Nút "Chọn nguồn YouTube tiếng Việt thay thế": đưa nguồn YouTube sạch xuống Danh Sách Chờ Duyệt & tự động viết bài chuẩn AdSense ngay
  function handleStageYoutubeCandidate(cand: any) {
    const refBlocked = blockedItems[0] || null;
    const cat = reelCrawlCategory.trim() || refBlocked?.category || 'Tu Tiên';
    const cleanBaseTitle = (reelCrawlFilmName.trim() || cand.title || ytSearchQuery.trim() || 'Phim Mới')
      .replace(/\(Full[^)]*\)/gi, '')
      .trim();
    const formattedTitle = `${cleanBaseTitle} (Full Trọn Bộ ${cand.duration})`;

    const stagedYtItem = {
      id: `yt_${cand.videoId}`,
      url: cand.originalUrl,
      embedUrl: cand.embedUrl,
      title: formattedTitle,
      description: aiMovieAnalysis?.plotSummary || refBlocked?.description || '',
      category: cat,
      poster: cand.thumbnail || uploadedImage,
      duration: cand.duration || '45:00',
      channelName: reelCrawlChannel.trim() || cand.channelName || 'YouTube Phim Việt',
      channelUrl: refBlocked?.channelUrl || '',
      platform: 'youtube',
      aspectRatio: '16:9',
      replacedFromBlocked: true,
    };

    setStagedItems((prev) => {
      const exists = prev.some((p) => p.url === stagedYtItem.url);
      return exists ? prev : [stagedYtItem, ...prev];
    });
    if (blockedItems.length === 1) {
      setBlockedItems([]);
    }
    void generateArticleForStagedItem(stagedYtItem);
  }

  const handleUpdateStagedItem = (index: number, field: string, value: string) => {
    setStagedItems((prev) => {
      const copy = [...prev];
      const current = copy[index];
      if (field === 'category') {
        const oldCat = current.category || 'Tu Tiên';
        // Tự động cập nhật thể loại mới vào tiêu đề SEO nếu có dạng "... - Review Tóm Tắt - [Cũ] - ..."
        let newTitle = current.title;
        if (newTitle.includes(`Review Tóm Tắt - ${oldCat}`)) {
          newTitle = newTitle.replace(`Review Tóm Tắt - ${oldCat}`, `Review Tóm Tắt - ${value}`);
        }
        copy[index] = { ...current, category: value, title: newTitle };
      } else if (field === 'url') {
        const parsed = parseVideoUrl(value.trim());
        const ytMatch = value.match(/(?:watch\?v=|embed\/|youtu\.be\/)([A-Za-z0-9_-]{11})/);
        copy[index] = {
          ...current,
          url: value,
          embedUrl: parsed.embedUrl,
          platform: parsed.platform,
          aspectRatio: parsed.aspectRatio,
          poster: ytMatch ? `/api/thumbnail/yt_${ytMatch[1]}` : current.poster,
        };
      } else {
        copy[index] = { ...current, [field]: value };
      }
      return copy;
    });
  };

  const handleRemoveStagedItem = (index: number) => {
    setStagedItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleApproveAll = async () => {
    if (stagedItems.length === 0) return;
    setApproving(true);
    setApproveStatus(null);
    try {
      const res = await fetch('/api/approve-reels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: stagedItems,
          channelName: reelCrawlChannel.trim() || 'Đại Đạo Review',
        }),
      });
      const data = await res.json();
      if (data.success) {
        setApproveStatus(data.message);
        setStagedItems([]);
        fetchSeries();
      } else {
        setApproveStatus('Lỗi khi duyệt: ' + (data.error || 'Thất bại'));
      }
    } catch (err: any) {
      setApproveStatus('Lỗi kết nối: ' + err.message);
    } finally {
      setApproving(false);
    }
  };

  async function loadDeadLinkDoctorStatus() {
    try {
      const res = await fetch('/api/cleaner-bot', { cache: 'no-store' });
      const data = await res.json();
      if (data?.success) {
        if (typeof data.totalCatalog === 'number') setDoctorTotalCatalog(data.totalCatalog);
        if (data.cursor) {
          setDoctorCursor(data.cursor);
          if (Array.isArray(data.cursor.recentDeadItems)) {
            setDoctorDeadItems(data.cursor.recentDeadItems);
          }
        }
      }
    } catch {}
  }

  async function runDeadLinkDoctorBatch(opts?: { resetCursor?: boolean; customKeyword?: string }) {
    const activeKw = opts?.customKeyword !== undefined ? opts.customKeyword : doctorKeyword;
    setDoctorLoading(true);
    setDoctorStatusMsg(
      activeKw.trim()
        ? `🩺 Đang kiểm tra trực tiếp tình trạng link nhúng của các phim khớp "${activeKw.trim()}"...`
        : '🩺 Bot đang kiểm tra sống/chết trực tiếp từng iframe Facebook & YouTube và tự tìm bản YouTube tiếng Việt sạch...'
    );
    try {
      const res = await fetch('/api/cleaner-bot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'scan',
          batchSize: 15,
          direction: doctorDirection,
          keyword: activeKw.trim() || undefined,
          autoReplace: doctorAutoReplace,
          resetCursor: Boolean(opts?.resetCursor),
        }),
      });
      const data = await res.json();
      if (data?.success) {
        setDoctorStatusMsg(data.message || 'Đã quét xong lô phim!');
        if (typeof data.totalCatalog === 'number') setDoctorTotalCatalog(data.totalCatalog);
        if (data.cursor) {
          setDoctorCursor(data.cursor);
          if (Array.isArray(data.cursor.recentDeadItems)) {
            setDoctorDeadItems(data.cursor.recentDeadItems);
          }
        }
        if ((data.healedYoutubeCount || 0) > 0 || (data.healedBackupCount || 0) > 0) {
          fetchSeries();
        }
        return data;
      } else {
        setDoctorStatusMsg('⚠️ ' + (data?.error || 'Không thể quét lô này'));
        return null;
      }
    } catch (err: any) {
      setDoctorStatusMsg('⚠️ Lỗi kết nối khi quét link chết: ' + (err?.message || ''));
      return null;
    } finally {
      setDoctorLoading(false);
    }
  }

  async function toggleContinuousDeadLinkScan() {
    if (doctorLoopRef.current) {
      doctorLoopRef.current = false;
      setDoctorLooping(false);
      setDoctorStatusMsg('⏸ Đã tạm dừng quét liên tục. Tiến độ đã được lưu bền vững trên Cloudflare R2.');
      return;
    }

    doctorLoopRef.current = true;
    setDoctorLooping(true);
    while (doctorLoopRef.current) {
      const data = await runDeadLinkDoctorBatch({ customKeyword: '' });
      if (!data || !doctorLoopRef.current) break;
      await new Promise((r) => setTimeout(r, 700));
    }
    doctorLoopRef.current = false;
    setDoctorLooping(false);
  }

  async function handleDoctorSearchYoutubeForDeadItem(item: any, minDurationSec = 1800) {
    const q = (doctorCustomQueries[item.slug] ?? item.title ?? '').trim();
    if (!q) return;
    setDoctorSearchingSlug(item.slug);
    setDoctorExpandedSlug(item.slug);
    try {
      const res = await fetch('/api/cleaner-bot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'search_youtube',
          query: q,
          minDurationSec,
        }),
      });
      const data = await res.json();
      if (data?.success && Array.isArray(data.candidates)) {
        setDoctorDeadItems((prev) =>
          prev.map((it) => (it.slug === item.slug ? { ...it, candidates: data.candidates } : it))
        );
        if (data.candidates.length === 0) {
          setDoctorStatusMsg(
            `⚠️ Chưa thấy video YouTube nhúng được khớp với "${q}" (${minDurationSec >= 1800 ? '>= 30 phút' : '>= 10 phút'}). Bạn có thể rút gọn tên phim hoặc bấm nút "Tìm cả < 30p"!`
          );
        }
      }
    } catch (err: any) {
      setDoctorStatusMsg('⚠️ Lỗi tìm kiếm YouTube: ' + (err?.message || ''));
    } finally {
      setDoctorSearchingSlug(null);
    }
  }

  async function handleDoctorApplyYoutubeCandidate(item: any, candidate: any) {
    setDoctorReplacingSlug(item.slug);
    try {
      const res = await fetch('/api/cleaner-bot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'replace',
          seriesId: item.seriesId,
          slug: item.slug,
          candidate,
        }),
      });
      const data = await res.json();
      if (data?.success) {
        setDoctorStatusMsg(data.message);
        if (data.cursor) {
          setDoctorCursor(data.cursor);
        }
        setDoctorDeadItems((prev) =>
          prev.map((it) =>
            it.slug === item.slug
              ? { ...it, status: 'healed_youtube', replacedYoutube: candidate }
              : it
          )
        );
        fetchSeries();
      } else {
        setDoctorStatusMsg('⚠️ ' + (data?.error || 'Không thể thay nguồn YouTube'));
      }
    } catch (err: any) {
      setDoctorStatusMsg('⚠️ Lỗi kết nối khi thay nguồn: ' + (err?.message || ''));
    } finally {
      setDoctorReplacingSlug(null);
    }
  }

  async function loadAdSenseCoverageStatus() {
    try {
      const res = await fetch('/api/adsense-coverage', { cache: 'no-store' });
      const data = await res.json();
      if (data?.success) {
        setAdsenseCov(data);
      }
    } catch {}
  }

  async function handleRunAdSenseBatchNow() {
    setAdsenseWritingBatch(true);
    setAdsenseStatusMsg('✍️ AI đang khám sống video và biên tập 3 bài phê bình chuyên sâu 550–750 từ (8 khung điện ảnh, giữ nguyên 100% URL)...');
    try {
      const res = await fetch('/api/adsense-coverage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count: 3 }),
      });
      const data = await res.json();
      if (data?.success) {
        setAdsenseStatusMsg(data.message);
        setAdsenseCov((prev: any) => ({
          ...(prev || {}),
          ...data,
        }));
      } else {
        setAdsenseStatusMsg('⚠️ ' + (data?.error || 'Không thể chạy lô viết bài AdSense'));
      }
    } catch (err: any) {
      setAdsenseStatusMsg('⚠️ Lỗi kết nối: ' + (err?.message || ''));
    } finally {
      setAdsenseWritingBatch(false);
    }
  }

  async function loadMovieRequests() {
    setMovieReqLoading(true);
    try {
      const res = await fetch('/api/movie-requests', { cache: 'no-store' });
      const data = await res.json();
      if (data?.ok && Array.isArray(data.items)) {
        setMovieRequests(data.items);
        setMovieReqPendingCount(typeof data.pendingCount === 'number' ? data.pendingCount : 0);
      }
    } catch {
    } finally {
      setMovieReqLoading(false);
    }
  }

  async function handleToggleMovieRequestStatus(id: string, nextStatus: 'pending' | 'done') {
    try {
      const res = await fetch('/api/movie-requests', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status: nextStatus }),
      });
      const data = await res.json();
      if (data?.ok && Array.isArray(data.items)) {
        setMovieRequests(data.items);
        setMovieReqPendingCount(data.pendingCount || 0);
      }
    } catch {}
  }

  async function handleDeleteMovieRequest(id?: string, clearDone?: boolean) {
    try {
      const qs = clearDone ? '?clearDone=1' : `?id=${encodeURIComponent(id || '')}`;
      const res = await fetch(`/api/movie-requests${qs}`, { method: 'DELETE' });
      const data = await res.json();
      if (data?.ok && Array.isArray(data.items)) {
        setMovieRequests(data.items);
        setMovieReqPendingCount(data.pendingCount || 0);
      }
    } catch {}
  }

  function handleSendRequestToCrawler(reqItem: any) {
    const cleanMovie = String(reqItem?.movieName || '').trim();
    const refUrl = String(reqItem?.referenceUrl || '').trim();
    setReelCrawlFilmName(cleanMovie);
    setYtSearchQuery(cleanMovie);
    setAiMovieAnalysis({
      movieTitle: cleanMovie,
      category: 'Đô Thị',
      plotSummary: reqItem?.note ? `Ghi chú khán giả: ${reqItem.note}` : '',
    });
    if (refUrl) {
      setReelCrawlUrl(refUrl);
    }
    reelCrawlerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (cleanMovie.length >= 2) {
      void handleSearchYoutubeReplacement(cleanMovie);
    }
  }

  useEffect(() => {
    fetchSeries();
    void loadDeadLinkDoctorStatus();
    void loadAdSenseCoverageStatus();
    void loadMovieRequests();
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const autoUrl = (sp.get('autoUrl') || '').trim();
      const autoText = (sp.get('autoText') || '').trim();
      const autoChannel = (sp.get('autoChannel') || '').trim();
      if (autoUrl) {
        setReelCrawlUrl(autoUrl);
        if (autoChannel) setReelCrawlChannel(autoChannel);
        if (autoText) setAiHintText(autoText);
        window.history.replaceState({}, '', '/admin');
        setTimeout(() => {
          void runReelCrawlerBot({
            url: autoUrl,
            captionHint: autoText,
            channel: autoChannel,
          });
        }, 150);
      }
    }
  }, []);

  const filteredAdminSeries = useMemo(() => {
    const q = adminSearch.trim().toLowerCase();
    if (!q) return seriesList;
    return seriesList.filter(
      (s) =>
        s.title?.toLowerCase().includes(q) ||
        s.channelName?.toLowerCase().includes(q) ||
        s.slug?.toLowerCase().includes(q) ||
        s.id?.toLowerCase().includes(q)
    );
  }, [seriesList, adminSearch]);

  const selectedCompactSeries = useMemo(
    () => seriesList.find((s) => s.id === selectedSeriesId) || null,
    [seriesList, selectedSeriesId]
  );

  useEffect(() => {
    if (!selectedCompactSeries?.slug) {
      setSelectedDetail(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    fetch(`/api/series?slug=${encodeURIComponent(selectedCompactSeries.slug)}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) {
          setSelectedDetail(data || selectedCompactSeries);
          setDetailLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSelectedDetail(selectedCompactSeries);
          setDetailLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCompactSeries]);

  async function fetchSeries() {
    try {
      const res = await fetch('/api/series?compact=1&admin=1', { cache: 'no-store' });
      const data = await res.json();
      if (Array.isArray(data)) {
        setSeriesList(data);
        if (data.length > 0 && !selectedSeriesId) {
          setSelectedSeriesId(data[0].id);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  // Tự động phân tích khi dán link đơn
  function handleUrlChange(url: string) {
    setEpisodeUrl(url);
    if (url.trim()) {
      const parsed = parseVideoUrl(url);
      setPreviewParse(parsed);
    } else {
      setPreviewParse(null);
    }
  }

  // Xử lý Cào & Nhập Hàng Loạt
  async function handleBatchImport(e: React.FormEvent) {
    e.preventDefault();
    if (!batchRawText.trim()) return;

    try {
      setBatchStatus('Đang tự động bóc tách link và phân loại tập...');
      setBatchResult(null);

      const res = await fetch('/api/batch-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: batchRawText,
          channelName: batchChannelName,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setBatchStatus(`Thành công! Đã bóc tách ${data.scrapedCount} video. Tạo mới ${data.createdSeriesCount} bộ phim, thêm ${data.addedEpisodesCount} tập.`);
        setBatchResult(data);
        setBatchRawText('');
        fetchSeries();
      } else {
        setBatchStatus('Lỗi: ' + (data.error || 'Không thể cào dữ liệu'));
      }
    } catch (error) {
      setBatchStatus('Lỗi kết nối máy chủ');
    }
  }


  const handleRenameSeries = async () => {
    if (!selectedSeriesId) return;
    const current = seriesList.find(s => s.id === selectedSeriesId);
    if (!current) return;

    const newTitle = prompt('Nhập tên mới theo chuẩn SEO cho bộ phim này:\n(Ví dụ: Tên Phim - Review Tóm Tắt - Thể Loại - Full Thuyết Minh)', current.title);
    if (!newTitle || !newTitle.trim() || newTitle.trim() === current.title) return;

    try {
      setDeleteStatus('Đang đổi tên...');
      const res = await fetch('/api/series', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selectedSeriesId, title: newTitle.trim() })
      });
      if (res.ok) {
        setDeleteStatus('Đã đổi tên thành công!');
        fetchSeries();
      } else {
        const err = await res.json();
        setDeleteStatus('Lỗi khi đổi tên: ' + (err.error || 'Thất bại'));
      }
    } catch (err: any) {
      setDeleteStatus('Lỗi kết nối: ' + err.message);
    }
  };

  const handleDeleteSeries = async () => {
    if (!selectedSeriesId) return;
    if (!confirm('Bạn có chắc chắn muốn xóa nguyên bộ phim này không?')) return;
    setDeleteStatus('Đang xóa...');
    try {
      const res = await fetch('/api/delete-series', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seriesId: selectedSeriesId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setDeleteStatus('Đã xóa thành công khỏi Cloudflare R2!');
        const remaining = seriesList.filter((s) => s.id !== selectedSeriesId);
        setSeriesList(remaining);
        setSelectedSeriesId(remaining[0]?.id || '');
        setSelectedDetail(null);
      } else {
        setDeleteStatus('Lỗi khi xóa: ' + (data.error || `HTTP ${res.status}`));
      }
    } catch (err: any) {
      setDeleteStatus('Lỗi kết nối: ' + (err?.message || ''));
    }
  };

  const handleDeleteEpisode = async (epId: string) => {
    if (!selectedSeriesId) return;
    if (!confirm('Bạn có chắc chắn muốn xóa tập này?')) return;
    setEpDelStatus('Đang xóa tập...');
    try {
      const res = await fetch('/api/delete-episode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seriesId: selectedSeriesId, episodeId: epId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setEpDelStatus('Xóa tập thành công!');
        const filterEps = (eps: any[]) => (eps || []).filter((e) => e.id !== epId);
        setSeriesList((prev) =>
          prev.map((s) => (s.id === selectedSeriesId ? { ...s, episodes: filterEps(s.episodes) } : s))
        );
        setSelectedDetail((prev) =>
          prev && prev.id === selectedSeriesId
            ? { ...prev, episodes: filterEps(prev.episodes), totalEpisodes: filterEps(prev.episodes).length }
            : prev
        );
      } else {
        setEpDelStatus('Lỗi khi xóa tập: ' + (data.error || `HTTP ${res.status}`));
      }
    } catch (err: any) {
      setEpDelStatus('Lỗi kết nối: ' + (err?.message || ''));
    }
  };

  async function handleAddEpisode(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSeriesId || !episodeUrl) return;

    try {
      setEpStatus('Đang lưu...');
      const res = await fetch('/api/episodes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seriesId: selectedSeriesId,
          originalUrl: episodeUrl,
          title: episodeTitle,
          partNumber: partNumber ? parseInt(partNumber, 10) : undefined,
        }),
      });

      if (res.ok) {
        setEpStatus('Thêm tập thành công!');
        setEpisodeUrl('');
        setEpisodeTitle('');
        setPartNumber('');
        setPreviewParse(null);
        fetchSeries();
      } else {
        const err = await res.json();
        setEpStatus('Lỗi: ' + (err.error || 'Không thể thêm tập'));
      }
    } catch (error) {
      setEpStatus('Lỗi kết nối máy chủ');
    }
  }

  async function handleCreateSeries(e: React.FormEvent) {
    e.preventDefault();
    if (!newSeriesTitle) return;

    try {
      setSeriesStatus('Đang tạo bộ phim...');
      const res = await fetch('/api/series', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newSeriesTitle,
          description: newSeriesDesc,
          channelName: newSeriesChannel,
          thumbnail: newSeriesThumbnail,
          categories: newSeriesCategories.split(',').map((c) => c.trim()),
        }),
      });

      if (res.ok) {
        const created = await res.json();
        setSeriesStatus('Tạo bộ phim thành công!');
        setNewSeriesTitle('');
        setNewSeriesDesc('');
        setNewSeriesChannel('');
        setNewSeriesThumbnail('');
        fetchSeries();
        setSelectedSeriesId(created.id);
      } else {
        const err = await res.json();
        setSeriesStatus('Lỗi: ' + (err.error || 'Không thể tạo'));
      }
    } catch (error) {
      setSeriesStatus('Lỗi kết nối');
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            Bảng Quản Trị Nhúng Video (CMS)
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Quản lý kho phim trực tiếp trên Cloudflare R2: tìm kiếm, sửa tên, xóa phim/tập, nhập hàng loạt và dọn dẹp dữ liệu.
          </p>
        </div>
        <div className="px-4 py-2 rounded-2xl bg-cyan-950/60 border border-cyan-500/40 text-cyan-300 text-xs font-bold">
          {loading ? '⏳ Đang tải kho phim...' : `🎬 ${seriesList.length.toLocaleString()} bộ phim (Cloudflare R2)`}
        </div>
      </div>

      {/* HỘP THƯ KHÁN GIẢ YÊU CẦU PHIM MỚI & BÁO TẬP MỚI (CLOUDFLARE R2) */}
      <div className="bg-gradient-to-r from-fuchsia-950/45 via-slate-900 to-cyan-950/40 border-2 border-cyan-500/45 rounded-3xl p-5 sm:p-7 shadow-2xl space-y-4">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div className="flex items-start gap-3">
            <div className="p-3 rounded-2xl bg-gradient-to-br from-cyan-500 to-purple-600 text-white shadow-lg shrink-0">
              <Lightbulb className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center flex-wrap gap-2">
                <h2 className="text-base sm:text-xl font-bold text-white">
                  Hộp Thư Khán Giả Yêu Cầu Phim &amp; Báo Tập Mới
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                    movieReqPendingCount > 0
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {movieReqPendingCount} chờ xử lý / {movieRequests.length} tổng
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1">
                Khán giả bấm nút <strong>&ldquo;Yêu Cầu Phim&rdquo;</strong> trên thanh điều hướng hoặc <strong>&ldquo;Báo tập mới&rdquo;</strong> dưới khung xem phim sẽ gửi thẳng về đây. Bấm 1 chạm để đẩy tên phim xuống Bot tìm nguồn YouTube tiếng Việt sạch!
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {movieRequests.some((x) => x.status === 'done') && (
              <button
                type="button"
                onClick={() => void handleDeleteMovieRequest(undefined, true)}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 transition cursor-pointer"
              >
                🧹 Dọn mục đã xong
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadMovieRequests()}
              disabled={movieReqLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/40 text-xs font-bold text-cyan-200 transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${movieReqLoading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {movieRequests.length === 0 ? (
          <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 text-xs text-slate-400 text-center">
            Hiện chưa có yêu cầu phim mới nào từ khán giả. Khi khán giả gửi yêu cầu, danh sách sẽ hiển thị ngay tại đây.
          </div>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {movieRequests.map((reqItem) => {
              const isDone = reqItem.status === 'done';
              return (
                <div
                  key={reqItem.id}
                  className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                    isDone
                      ? 'bg-slate-950/50 border-slate-800/80 opacity-65'
                      : 'bg-slate-950/90 border-cyan-500/35'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                          reqItem.requestType === 'report_episode'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                        }`}
                      >
                        {reqItem.requestType === 'report_episode' ? '🔔 Báo tập mới / Nguồn' : '💡 Yêu cầu phim mới'}
                      </span>
                      <strong className="text-sm text-white break-words">{reqItem.movieName}</strong>
                      {reqItem.country && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-300">
                          {reqItem.country}
                        </span>
                      )}
                      <span className="text-[11px] text-slate-500">
                        {new Date(reqItem.createdAt).toLocaleString('vi-VN')}
                      </span>
                    </div>

                    {reqItem.note && (
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Ghi chú: {reqItem.note}
                      </p>
                    )}

                    <div className="flex items-center flex-wrap gap-3 text-[11px]">
                      {reqItem.referenceUrl && (
                        <a
                          href={reqItem.referenceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-fuchsia-300 hover:underline inline-flex items-center gap-1 truncate max-w-xs"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Link khán giả đính kèm</span>
                        </a>
                      )}
                      {reqItem.sourceSlug && (
                        <a
                          href={`/watch/${reqItem.sourceSlug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-cyan-400 hover:underline inline-flex items-center gap-1"
                        >
                          <BellRing className="w-3 h-3" />
                          <span>Từ trang: /watch/{reqItem.sourceSlug}</span>
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSendRequestToCrawler(reqItem)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 text-white text-xs font-bold shadow transition cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>Tìm Nguồn YouTube</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void handleToggleMovieRequestStatus(reqItem.id, isDone ? 'pending' : 'done')
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        isDone
                          ? 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                          : 'bg-emerald-600/20 border-emerald-500/45 text-emerald-300 hover:bg-emerald-600/35'
                      }`}
                    >
                      {isDone ? '↩ Mở lại' : '✅ Đã xử lý'}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDeleteMovieRequest(reqItem.id)}
                      className="p-1.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/35 text-rose-300 transition cursor-pointer"
                      title="Xóa yêu cầu này"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECTION TIẾN ĐỘ ĐỘ PHỦ BÀI PHÂN TÍCH CHUYÊN SÂU 550–750 TỪ CHUẨN GOOGLE ADSENSE */}
      <div className="bg-gradient-to-r from-indigo-950/50 via-slate-900 to-amber-950/35 border-2 border-amber-500/45 rounded-3xl p-5 sm:p-7 shadow-2xl space-y-4">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div className="flex items-start gap-3">
            <div className="p-3 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-slate-950 shadow-lg shadow-amber-950/50 shrink-0">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center flex-wrap gap-2">
                <h2 className="text-base sm:text-xl font-bold text-white">
                  Tiến Độ Phủ Bài Phân Tích Chuyên Sâu 550–750 Từ (Chuẩn Xét Duyệt Google AdSense)
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] bg-amber-400 text-slate-950 font-extrabold uppercase tracking-wide">
                  4-Tier Drip-Feed • 8 Khung Phê Bình AI
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Daemon 24/7 tự động viết nhỏ giọt ~110–135 bài AI độc bản/ngày theo <strong>4 tầng ưu tiên</strong> (Trang chủ &amp; Hệ liệt ➔ Traffic &amp; YouTube ➔ Marathon &ge; 2h ➔ Phân bổ 64 Shard Sitemap), <strong>khám sống video trước khi viết và giữ nguyên 100% URL `/watch/...`</strong>.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={adsenseWritingBatch}
            onClick={() => void handleRunAdSenseBatchNow()}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl font-extrabold text-xs sm:text-sm bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-xl shadow-amber-950/50 transition transform hover:-translate-y-0.5 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Sparkles className={`w-4 h-4 ${adsenseWritingBatch ? 'animate-spin' : ''}`} />
            <span>
              {adsenseWritingBatch ? 'Đang viết 3 bài AI độc bản...' : '✍️ Viết Ngay 3 Bài VIP (AI Độc Bản)'}
            </span>
          </button>
        </div>

        {(() => {
          const total = adsenseCov?.totalCatalog || seriesList.length || 4899;
          const covered = adsenseCov?.coveredCount || 535;
          const pct = adsenseCov?.coveragePct || Number(((covered / total) * 100).toFixed(1));
          const targetPct = adsenseCov?.targetPct || 45;
          const targetCount = adsenseCov?.targetCount || Math.ceil((total * targetPct) / 100);
          const remaining = Math.max(0, targetCount - covered);
          const barWidth = Math.min(100, Math.max(3, pct));
          return (
            <div className="bg-slate-950/75 border border-amber-500/30 rounded-2xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-200 font-semibold">
                  Độ phủ bài chuyên sâu hiện tại:{' '}
                  <strong className="text-amber-300 text-sm">
                    {covered.toLocaleString()} / {total.toLocaleString()} bộ ({pct}%)
                  </strong>
                </span>
                <span className="text-cyan-300 font-bold">
                  🎯 Ngưỡng Vàng AdSense: ≥ 35% – {targetPct}% ({targetCount.toLocaleString()} bộ • còn thiếu{' '}
                  {remaining.toLocaleString()} bài)
                </span>
              </div>

              <div className="relative w-full h-3 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 via-orange-400 to-emerald-400 transition-all duration-500"
                  style={{ width: `${barWidth}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-emerald-300/80"
                  style={{ left: '35%' }}
                  title="Ngưỡng an toàn 35%"
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-cyan-300"
                  style={{ left: '45%' }}
                  title="Ngưỡng mục tiêu 45%"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-300">
                <span>
                  Hôm nay đã xuất bản:{' '}
                  <strong className="text-white">
                    {adsenseCov?.dailyWrittenCount || 0} / {adsenseCov?.dailyCap || 135} bài
                  </strong>{' '}
                  {adsenseCov?.quotaPausedToday && (
                    <span className="text-amber-300 font-semibold">
                      (⏸ Đang chờ reset 10.000 Neurons miễn phí lúc 07:00 sáng để giữ 100% bài AI thật)
                    </span>
                  )}
                </span>
                {adsenseCov?.tierBreakdown && (
                  <div className="flex flex-wrap gap-3 text-slate-400">
                    <span>
                      Tầng 1 VIP còn: <strong className="text-amber-300">{adsenseCov.tierBreakdown.tier1Remaining}</strong>
                    </span>
                    <span>
                      Tầng 2 Traffic/YT còn: <strong className="text-cyan-300">{adsenseCov.tierBreakdown.tier2Remaining}</strong>
                    </span>
                    <span>
                      Tầng 3 Marathon ≥2h còn: <strong className="text-emerald-300">{adsenseCov.tierBreakdown.tier3Remaining}</strong>
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {adsenseStatusMsg && (
          <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-500/40 text-xs text-amber-200 font-semibold">
            {adsenseStatusMsg}
          </div>
        )}

        {Array.isArray(adsenseCov?.recentGenerated) && adsenseCov.recentGenerated.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <p className="text-[11px] font-bold text-slate-300">
              Các bài phân tích 550–750 từ vừa xuất bản gần nhất (giữ nguyên 100% URL gốc):
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {adsenseCov.recentGenerated.slice(0, 4).map((g: any) => (
                <a
                  key={g.slug}
                  href={`/watch/${g.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/80 hover:bg-slate-900 border border-slate-800 text-xs transition"
                >
                  <span className="text-slate-200 font-semibold truncate">{g.headline || g.title}</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold shrink-0">
                    Tầng {g.tier || 1} • {g.wordCount} từ ↗
                  </span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* SECTION BOT BÁC SĨ TÌM LINK CHẾT & TỰ ĐỘNG THAY NGUỒN YOUTUBE CHẤT LƯỢNG (GIỮ NGUYÊN 100% URL) */}
      <div className="bg-gradient-to-r from-emerald-950/45 via-slate-900 to-cyan-950/45 border-2 border-emerald-500/50 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div className="flex items-start gap-3">
            <div className="p-3 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-950/50 shrink-0">
              <Stethoscope className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center flex-wrap gap-2">
                <h2 className="text-lg sm:text-xl font-bold text-white">
                  Bot Tự Động Tìm Link Chết &amp; Thay Nguồn YouTube Chất Lượng
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] bg-emerald-500 text-black font-extrabold uppercase tracking-wide">
                  Dead-Link Doctor &amp; YouTube Healer
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Kiểm tra sống/chết trực tiếp từng iframe Facebook &amp; YouTube trên toàn web. Khi phát hiện link bị xóa hoặc chặn nhúng, Bot tự động tìm <strong>nguồn YouTube tiếng Việt sạch (&ge; 30 phút, 100% nhúng được)</strong> thay thế ngay tại chỗ và <strong>giữ nguyên 100% đường dẫn URL `/watch/...` đã index Google</strong>.
              </p>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => void runDeadLinkDoctorBatch({ customKeyword: '' })}
              disabled={doctorLoading || doctorLooping}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl font-bold text-xs sm:text-sm bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-xl shadow-emerald-950/50 transition transform hover:-translate-y-0.5 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${doctorLoading && !doctorLooping ? 'animate-spin' : ''}`} />
              <span>{doctorLoading && !doctorLooping ? 'Đang khám 15 phim...' : '🩺 Quét & Sửa Ngay 1 Lô (15 phim)'}</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleContinuousDeadLinkScan()}
              className={`inline-flex items-center gap-2 px-5 py-3 rounded-2xl font-extrabold text-xs sm:text-sm shadow-xl transition transform hover:-translate-y-0.5 whitespace-nowrap cursor-pointer ${
                doctorLooping
                  ? 'bg-gradient-to-r from-amber-500 to-rose-600 hover:from-amber-400 hover:to-rose-500 text-white shadow-rose-950/50'
                  : 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white shadow-cyan-950/50'
              }`}
            >
              {doctorLooping ? (
                <>
                  <Pause className="w-4 h-4" />
                  <span>⏸ Dừng Quét Liên Tục</span>
                </>
              ) : (
                <>
                  <Bot className="w-4 h-4" />
                  <span>🔄 Quét Liên Tục Toàn Web</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* THANH ĐIỀU KHIỂN & KIỂM TRA NHANH TỪNG BỘ PHIM */}
        <div className="bg-slate-950/70 border border-emerald-500/30 rounded-2xl p-4 space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
            <div className="lg:col-span-6 flex gap-2">
              <input
                type="text"
                value={doctorKeyword}
                onChange={(e) => setDoctorKeyword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (doctorKeyword.trim()) void runDeadLinkDoctorBatch({ customKeyword: doctorKeyword });
                  }
                }}
                placeholder="🔍 Kiểm tra riêng tên phim, tên kênh hoặc dán link /watch/... vào đây"
                className="flex-1 bg-slate-900 border border-slate-700 focus:border-emerald-400 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={doctorLoading || !doctorKeyword.trim()}
                onClick={() => void runDeadLinkDoctorBatch({ customKeyword: doctorKeyword })}
                className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Khám Phim Này
              </button>
            </div>

            <div className="lg:col-span-3">
              <select
                value={doctorDirection}
                onChange={(e) => setDoctorDirection(e.target.value as 'oldest' | 'newest')}
                className="w-full bg-slate-900 border border-slate-700 focus:border-emerald-400 rounded-xl px-3 py-2.5 text-xs text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="oldest">Ưu tiên quét từ phim cũ lên (dễ chết link)</option>
                <option value="newest">Ưu tiên quét từ phim mới đăng xuống</option>
              </select>
            </div>

            <div className="lg:col-span-3 flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-emerald-300 font-semibold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={doctorAutoReplace}
                  onChange={(e) => setDoctorAutoReplace(e.target.checked)}
                  className="rounded border-emerald-500 text-emerald-500 focus:ring-emerald-500"
                />
                <span>⚡ Tự thay khi khớp 100%</span>
              </label>

              <button
                type="button"
                disabled={doctorLoading || doctorLooping}
                onClick={() => void runDeadLinkDoctorBatch({ resetCursor: true, customKeyword: '' })}
                className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-300 font-semibold whitespace-nowrap cursor-pointer disabled:opacity-40"
                title="Đặt con trỏ quét về lại vị trí đầu tiên"
              >
                ↺ Quét lại từ đầu
              </button>
            </div>
          </div>

          {/* THANH TIẾN ĐỘ & CHỈ SỐ TỔNG HỢP TRÊN CLOUDFLARE R2 */}
          {(() => {
            const totalCat = doctorTotalCatalog || seriesList.length || 1;
            const curOffset =
              doctorDirection === 'oldest' ? doctorCursor?.oldestOffset || 0 : doctorCursor?.newestOffset || 0;
            const pct = Math.min(100, Math.round((curOffset / totalCat) * 100));
            const manualPendingCount = doctorDeadItems.filter((x) => x.status === 'needs_manual_pick').length;
            return (
              <div className="space-y-2 pt-1">
                <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400 transition-all duration-500"
                    style={{ width: `${Math.max(2, pct)}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-300">
                  <span>
                    Vị trí con trỏ R2:{' '}
                    <strong className="text-cyan-300">
                      {curOffset.toLocaleString()} / {totalCat.toLocaleString()} bộ ({pct}%)
                    </strong>
                  </span>
                  <div className="flex flex-wrap gap-3 sm:gap-4">
                    <span>
                      • Đã khám tổng cộng:{' '}
                      <strong className="text-white">{(doctorCursor?.totalScanned || 0).toLocaleString()}</strong>
                    </span>
                    <span>
                      • Phát hiện link chết:{' '}
                      <strong className="text-amber-300">{doctorCursor?.totalDeadDetected || 0}</strong>
                    </span>
                    <span>
                      • Đã tự thay YouTube:{' '}
                      <strong className="text-emerald-400">{doctorCursor?.totalHealedYoutube || 0}</strong>
                    </span>
                    <span>
                      • Cứu bằng tập dự phòng:{' '}
                      <strong className="text-cyan-300">{doctorCursor?.totalHealedBackup || 0}</strong>
                    </span>
                    <span>
                      • Chờ chọn tay:{' '}
                      <strong className="text-rose-300">{manualPendingCount}</strong>
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        {doctorStatusMsg && (
          <div className="p-3.5 rounded-2xl bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-200 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{doctorStatusMsg}</span>
          </div>
        )}

        {/* DANH SÁCH LINK CHẾT ĐÃ PHÁT HIỆN / ĐÃ TỰ THAY YOUTUBE / CHỜ CHỌN TAY */}
        {doctorDeadItems.length > 0 && (
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-xs sm:text-sm font-extrabold text-white flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-400" />
                <span>
                  Nhật Ký Link Chết &amp; Nguồn YouTube Thay Thế ({doctorDeadItems.length} bộ gần nhất)
                </span>
              </h3>
              <span className="text-[11px] text-slate-400">
                Mọi thao tác thay nguồn đều giữ nguyên 100% URL `/watch/...` không mất thứ hạng SEO
              </span>
            </div>

            <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
              {doctorDeadItems.map((item) => {
                const isExpanded =
                  doctorExpandedSlug === item.slug || item.status === 'needs_manual_pick';
                const customQ = doctorCustomQueries[item.slug] ?? item.title;
                return (
                  <div
                    key={item.slug}
                    className={`rounded-2xl border p-4 space-y-3 transition ${
                      item.status === 'needs_manual_pick'
                        ? 'bg-rose-950/30 border-rose-500/50'
                        : 'bg-slate-950/75 border-emerald-500/35'
                    }`}
                  >
                    <div className="flex items-start justify-between flex-wrap gap-3">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <img
                          src={getSafeThumbnail(item.thumbnail, item.seriesId || item.title)}
                          alt={item.title}
                          className="w-20 h-14 object-cover rounded-xl border border-slate-700 shrink-0 bg-slate-900"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center flex-wrap gap-2">
                            {item.status === 'healed_youtube' && (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 text-[10px] font-extrabold">
                                ✅ Đã thay nguồn YouTube chất lượng
                              </span>
                            )}
                            {item.status === 'healed_backup' && (
                              <span className="px-2 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-500/50 text-cyan-300 text-[10px] font-extrabold">
                                🛟 Đã chuyển sang tập dự phòng còn sống
                              </span>
                            )}
                            {item.status === 'needs_manual_pick' && (
                              <span className="px-2 py-0.5 rounded-md bg-rose-500/25 border border-rose-500/50 text-rose-200 text-[10px] font-extrabold">
                                ⚠️ Cần chọn nguồn YouTube thay thế
                              </span>
                            )}
                            <a
                              href={`/watch/${item.slug}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200 font-mono underline"
                            >
                              <span>/watch/{item.slug}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>

                          <h4 className="text-sm font-bold text-white leading-snug">{item.title}</h4>
                          <p className="text-[11px] text-rose-300/90 truncate">
                            Link chết ({item.deadReason}):{' '}
                            <span className="font-mono text-slate-400">{item.deadUrl || 'Trống'}</span>
                          </p>

                          {item.replacedYoutube && (
                            <p className="text-[11px] text-emerald-300">
                              Nguồn YouTube mới:{' '}
                              <strong>{item.replacedYoutube.title}</strong> ({item.replacedYoutube.duration} •{' '}
                              {item.replacedYoutube.channelName})
                            </p>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setDoctorExpandedSlug(
                            doctorExpandedSlug === item.slug ? null : item.slug
                          )
                        }
                        className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-cyan-300 font-bold cursor-pointer whitespace-nowrap"
                      >
                        {isExpanded ? 'Thu gọn' : '🔍 Đổi / Tìm nguồn YouTube khác'}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="pt-2 border-t border-slate-800/90 space-y-3">
                        <div className="flex flex-wrap gap-2">
                          <input
                            type="text"
                            value={customQ}
                            onChange={(e) =>
                              setDoctorCustomQueries((prev) => ({
                                ...prev,
                                [item.slug]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleDoctorSearchYoutubeForDeadItem(item, 1800);
                              }
                            }}
                            placeholder="Nhập tên gốc bộ phim để tìm nguồn YouTube tiếng Việt sạch..."
                            className="flex-1 min-w-[220px] bg-slate-900 border border-slate-700 focus:border-cyan-400 rounded-xl px-3 py-2 text-xs text-white"
                          />
                          <button
                            type="button"
                            disabled={doctorSearchingSlug === item.slug}
                            onClick={() => void handleDoctorSearchYoutubeForDeadItem(item, 1800)}
                            className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            {doctorSearchingSlug === item.slug
                              ? '⏳ Đang tìm...'
                              : '🔍 Tìm YouTube (≥ 30 phút)'}
                          </button>
                          <button
                            type="button"
                            disabled={doctorSearchingSlug === item.slug}
                            onClick={() => void handleDoctorSearchYoutubeForDeadItem(item, 600)}
                            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Tìm cả ≥ 10 phút
                          </button>
                        </div>

                        {Array.isArray(item.candidates) && item.candidates.length > 0 ? (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {item.candidates.map((cand: any, cIdx: number) => {
                              const pKey = `${item.slug}::${cand.videoId}`;
                              const isPrev = doctorPreviewKey === pKey;
                              const isActiveReplaced =
                                item.replacedYoutube?.videoId === cand.videoId;
                              return (
                                <div
                                  key={cand.videoId}
                                  className={`rounded-xl border p-3 space-y-2 ${
                                    isActiveReplaced
                                      ? 'bg-emerald-950/50 border-emerald-500/60'
                                      : 'bg-slate-900/90 border-slate-800'
                                  }`}
                                >
                                  <div className="flex gap-2.5">
                                    <div className="relative w-28 aspect-video rounded-lg overflow-hidden border border-slate-700 shrink-0 bg-black">
                                      <img
                                        src={`https://i.ytimg.com/vi/${cand.videoId}/hqdefault.jpg`}
                                        alt={cand.title}
                                        className="w-full h-full object-cover"
                                      />
                                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/85 text-[10px] font-bold text-cyan-300">
                                        {cand.duration}
                                      </span>
                                    </div>
                                    <div className="min-w-0 flex-1 space-y-1">
                                      <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                                        #{cIdx + 1} • 100% Nhúng được
                                      </span>
                                      <h5 className="text-xs font-bold text-white line-clamp-2 leading-snug">
                                        {cand.title}
                                      </h5>
                                      <p className="text-[11px] text-slate-400 truncate">
                                        Kênh: <strong className="text-slate-200">{cand.channelName}</strong>
                                      </p>
                                    </div>
                                  </div>

                                  {isPrev && (
                                    <div className="aspect-video w-full rounded-lg overflow-hidden border border-cyan-500/40 bg-black">
                                      <iframe
                                        src={cand.embedUrl}
                                        title={cand.title}
                                        className="w-full h-full"
                                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                                        allowFullScreen
                                      />
                                    </div>
                                  )}

                                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800">
                                    <button
                                      type="button"
                                      onClick={() => setDoctorPreviewKey(isPrev ? null : pKey)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-cyan-300 text-[11px] font-bold cursor-pointer"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>{isPrev ? 'Ẩn khung phát' : '▶ Xem thử'}</span>
                                    </button>

                                    <button
                                      type="button"
                                      disabled={
                                        doctorReplacingSlug === item.slug || isActiveReplaced
                                      }
                                      onClick={() =>
                                        void handleDoctorApplyYoutubeCandidate(item, cand)
                                      }
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white text-[11px] font-extrabold cursor-pointer"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>
                                        {isActiveReplaced
                                          ? 'Đang dùng nguồn này'
                                          : doctorReplacingSlug === item.slug
                                          ? 'Đang thay...'
                                          : '⚡ Thay Nguồn Này (Giữ URL)'}
                                      </span>
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-[11px] text-slate-400">
                            Chưa có gợi ý sẵn — hãy bấm nút <strong>&quot;🔍 Tìm YouTube (≥ 30 phút)&quot;</strong> hoặc rút gọn tên phim ở ô trên để tìm nguồn thay thế.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* SECTION BOT CÀO REELS THEO HÌNH ẢNH & POSTER (REEL POSTER CRAWLER BOT) */}
      <div
        ref={reelCrawlerSectionRef}
        className="bg-gradient-to-r from-fuchsia-950/40 via-slate-900 to-purple-950/40 border-2 border-fuchsia-500/50 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-gradient-to-br from-fuchsia-600 to-purple-600 text-white shadow-lg shadow-fuchsia-950/50">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold text-white">
                  Bot Cào Reels Theo Poster Hình Ảnh Tự Động
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] bg-fuchsia-500 text-black font-extrabold uppercase tracking-wide">
                  Reel Poster & Auto-Sort Bot
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Chỉ cần dán link mục Reels Fanpage hoặc tải ảnh màn hình. Bot tự động cuộn trang bắt ảnh poster chất lượng cao, <strong>tự động rà soát những video cùng một bộ phim để gom lại và sắp xếp số thứ tự Tập 1 ➔ Tập N chuẩn xác 100%</strong>!
              </p>
            </div>
          </div>

          <a
            ref={(el) => {
              if (el) el.setAttribute('href', FB_BOOKMARKLET_CODE);
            }}
            onClick={(e) => {
              e.preventDefault();
              alert('👉 CÀI 1 LẦN DÙNG MÃI MÃI:\nBạn hãy nhấn giữ chuột KÉO nút vàng này THẢ lên Thanh Dấu Trang (Bookmarks Bar) của Chrome!\n\nKhi đang mở xem bất kỳ Reel nào trên Facebook (kể cả Nhóm kín / Riêng tư không cho máy chủ đọc link), bạn chỉ cần bấm 1 click vào nút này trên thanh dấu trang — Chrome sẽ tự động đọc tên phim ngay trên tab Facebook và mở Admin tự tìm bản YouTube tiếng Việt cho bạn!');
            }}
            draggable
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-extrabold shadow-lg shadow-amber-950/50 cursor-grab active:cursor-grabbing whitespace-nowrap"
            title="Kéo thả nút này lên Thanh Dấu Trang Chrome"
          >
            <span>⚡ Cào Phim FB ➔ DaoDaoReview (Kéo lên Thanh Dấu Trang)</span>
          </a>
        </div>

        {/* PHẦN 1 TỐI ƯU: CÀO & TÌM PHIM BẰNG HÌNH ẢNH CHỤP MÀN HÌNH -> TÌM NGUỒN YOUTUBE + BÀI PHÂN TÍCH CHUẨN ADSENSE */}
        <div
          tabIndex={0}
          onPaste={handleSection1Paste}
          onDragOver={(e) => {
            e.preventDefault();
            setSection1DragOver(true);
          }}
          onDragLeave={() => setSection1DragOver(false)}
          onDrop={handleSection1Drop}
          className={`bg-slate-950/75 border-2 rounded-2xl p-4 sm:p-5 space-y-4 transition focus:outline-none ${
            section1DragOver
              ? 'border-cyan-400 bg-cyan-950/30 shadow-[0_0_25px_rgba(34,211,238,0.25)]'
              : 'border-fuchsia-500/40 hover:border-fuchsia-400/70'
          }`}
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 text-white font-extrabold text-sm sm:text-base">
              <ImageIcon className="w-5 h-5 text-cyan-400" />
              <span>
                1. Cào Tìm Phim Bằng Hình Ảnh Chụp Màn Hình (Tự Tìm Nguồn YouTube + Viết Bài Chuẩn AdSense)
              </span>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/40 text-[11px] text-cyan-300 font-bold">
              Hỗ trợ bấm Ctrl + V dán ảnh trực tiếp • Kéo thả • Chọn file
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
            <div className="md:col-span-7 flex">
              <label className="w-full flex flex-col items-center justify-center border-2 border-dashed border-fuchsia-500/40 hover:border-cyan-400 rounded-2xl p-5 bg-slate-900/60 hover:bg-slate-900 cursor-pointer transition group text-center">
                <Upload className="w-8 h-8 text-cyan-400 mb-2 group-hover:scale-110 transition transform" />
                <span className="text-xs sm:text-sm font-bold text-white">
                  Bấm chọn ảnh, Kéo thả file, hoặc Click vào khung này rồi bấm <span className="text-cyan-300">Ctrl + V</span> để dán ảnh chụp màn hình
                </span>
                <span className="text-[11px] text-slate-400 mt-1.5">
                  Chụp màn hình tab Facebook / TikTok / Reels (`Win + Shift + S`) ➔ Vision AI tự đọc tên phim, lọc sạch rác, tìm bản YouTube tiếng Việt sạch &amp; viết bài phân tích chuẩn Google AdSense (không cần dán link ở mục 2!)
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="md:col-span-5 flex flex-col justify-between p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 min-h-[150px] space-y-3">
              {uploadedImage ? (
                <>
                  <div className="relative aspect-video w-full rounded-xl overflow-hidden border border-cyan-500/50 shadow-lg bg-black">
                    <img src={uploadedImage} alt="Ảnh chụp màn hình phim" className="w-full h-full object-contain" />
                  </div>
                  <div className="flex items-center justify-between text-[11px] px-1">
                    <span className="text-emerald-400 font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Ảnh đã sẵn sàng quét AI
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadedImage(null);
                        setSection1Status(null);
                      }}
                      className="text-rose-400 hover:underline font-bold cursor-pointer"
                    >
                      Xóa ảnh
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center text-slate-400 text-xs space-y-1.5 py-4">
                  <ImageIcon className="w-7 h-7 mx-auto text-cyan-400/50" />
                  <span className="font-semibold text-slate-300">Chưa có ảnh chụp màn hình</span>
                  <span className="text-[11px] text-slate-500">Bấm Win+Shift+S chụp video rồi Ctrl+V dán vào đây</span>
                </div>
              )}

              <div className="space-y-2 pt-1 border-t border-slate-800">
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={ytMin30Min}
                    onChange={(e) => setYtMin30Min(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-950 text-cyan-500 focus:ring-cyan-500"
                  />
                  <span>Ưu tiên phim dài &ge; 30 phút (100% nhúng được)</span>
                </label>

                <button
                  type="button"
                  onClick={handleScanScreenshotSection1}
                  disabled={section1Scanning || !uploadedImage}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-extrabold text-xs sm:text-sm bg-gradient-to-r from-cyan-500 via-blue-600 to-fuchsia-600 hover:from-cyan-400 hover:to-fuchsia-500 text-white shadow-xl shadow-cyan-950/50 transition disabled:opacity-40 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>
                    {section1Scanning
                      ? '🤖 Đang đọc ảnh, tìm YouTube & viết bài AdSense...'
                      : '📸 Quét Ảnh ➔ Tìm Nguồn YouTube + Viết Bài AdSense'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {section1Status && (
            <div className="p-3.5 rounded-xl bg-cyan-950/50 border border-cyan-500/40 text-xs text-cyan-200 font-semibold flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
              <span>{section1Status}</span>
            </div>
          )}

          {/* HIỂN THỊ KẾT QUẢ ĐỌC ẢNH VISION AI & DANH SÁCH NGUỒN YOUTUBE NGAY TRONG PHẦN 1 (KHI QUÉT ẢNH ĐỘC LẬP) */}
          {blockedItems.length === 0 && (aiMovieAnalysis?.movieTitle || ytCandidates.length > 0) && (
            <div className="bg-slate-900/85 border border-cyan-500/40 rounded-2xl p-4 space-y-4">
              {aiMovieAnalysis?.movieTitle && (
                <div className="bg-slate-950/90 border border-emerald-500/40 rounded-xl p-3.5 space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-extrabold">
                      ✅ Vision AI Đọc Từ Ảnh Chụp
                    </span>
                    <strong className="text-sm text-white">{aiMovieAnalysis.movieTitle}</strong>
                    {aiMovieAnalysis.episodeOrSeasonBadge && (
                      <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[10px] font-bold">
                        {aiMovieAnalysis.episodeOrSeasonBadge}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-purple-500/20 text-fuchsia-300 text-[10px] font-bold">
                      {aiMovieAnalysis.category}
                    </span>
                    {aiMovieAnalysis.detectedChannel && (
                      <span className="text-[11px] text-slate-400">
                        • Kênh gốc trong ảnh: <strong className="text-slate-200">{aiMovieAnalysis.detectedChannel}</strong>
                      </span>
                    )}
                  </div>
                  {aiMovieAnalysis.plotSummary && (
                    <p className="text-xs text-slate-200 leading-relaxed">
                      <strong className="text-cyan-300">Phân tích cốt truyện: </strong>
                      {aiMovieAnalysis.plotSummary}
                    </p>
                  )}
                </div>
              )}

              {/* Ô tinh chỉnh tên phim tìm kiếm YouTube nếu muốn tìm thêm phần khác */}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={ytSearchQuery}
                  onChange={(e) => setYtSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSearchYoutubeReplacement();
                    }
                  }}
                  placeholder="Tinh chỉnh tên phim để tìm thêm tập/phần khác trên YouTube..."
                  className="flex-1 bg-slate-950 border border-cyan-500/40 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  onClick={() => handleSearchYoutubeReplacement()}
                  disabled={ytSearchLoading}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-extrabold transition disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{ytSearchLoading ? 'Đang tìm...' : '🔍 Tìm Thêm Tập Khác'}</span>
                </button>
              </div>

              {ytCandidates.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-cyan-300">
                    🎬 Các nguồn YouTube tiếng Việt sạch tìm thấy từ ảnh ({ytCandidates.length} video — Nguồn #1 đã được viết sẵn bài AdSense đưa xuống bảng Chờ Duyệt bên dưới):
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {ytCandidates.map((cand, cIdx) => {
                      const isPreviewOpen = previewEmbedId === cand.videoId;
                      return (
                        <div
                          key={cand.videoId}
                          className="bg-slate-950 border border-cyan-500/30 hover:border-cyan-400/70 rounded-2xl p-3 space-y-2.5 transition"
                        >
                          <div className="flex gap-3 items-start">
                            <div className="w-28 aspect-video rounded-xl overflow-hidden bg-slate-900 border border-slate-800 shrink-0 relative">
                              <img
                                src={`https://i.ytimg.com/vi/${cand.videoId}/hqdefault.jpg`}
                                alt={cand.title}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute bottom-1 right-1 bg-black/85 px-1.5 py-0.5 rounded text-[10px] font-extrabold text-emerald-300">
                                {cand.duration}
                              </span>
                            </div>
                            <div className="flex-1 min-w-0 space-y-1">
                              <span className="inline-block px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                                #{cIdx + 1} • YouTube Việt • 100% Nhúng được
                              </span>
                              <h4 className="text-xs font-bold text-white line-clamp-2 leading-snug">
                                {cand.title}
                              </h4>
                              <p className="text-[11px] text-slate-400 truncate">
                                Kênh: <strong className="text-slate-200">{cand.channelName}</strong>
                              </p>
                            </div>
                          </div>

                          {isPreviewOpen && (
                            <div className="aspect-video w-full rounded-xl overflow-hidden border border-cyan-500/40 bg-black">
                              <iframe
                                src={cand.embedUrl}
                                title={cand.title}
                                className="w-full h-full"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                                allowFullScreen
                              />
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                            <button
                              type="button"
                              onClick={() => setPreviewEmbedId(isPreviewOpen ? null : cand.videoId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 text-xs font-bold cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{isPreviewOpen ? 'Ẩn khung phát' : '▶ Xem thử'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStageYoutubeCandidate(cand)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-extrabold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Đưa Xuống Chờ Duyệt + Viết Bài AdSense</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* THÔNG TIN LINK FANPAGE & TÊN KÊNH TƯƠNG ỨNG */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-white font-bold text-sm">
            <LinkIcon className="w-4 h-4 text-fuchsia-400" />
            <span>2. Link Fanpage & Nguồn tương ứng với hình ảnh</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
            <div className="md:col-span-8">
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                Link Reel Lẻ hoặc Link Mục Reels của Fanpage
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={reelCrawlUrl}
                  onChange={(e) => setReelCrawlUrl(e.target.value)}
                  placeholder="VD: https://www.facebook.com/share/v/1DZH7KEVZ4/ hoặc /reel/27278... hoặc link Page"
                  className="w-full bg-slate-950 border border-fuchsia-500/40 rounded-2xl px-4 py-3 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-fuchsia-400 focus:ring-1 focus:ring-fuchsia-400 font-medium"
                />
              </div>
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                Tên Kênh / Nguồn hiển thị
              </label>
              <input
                type="text"
                value={reelCrawlChannel}
                onChange={(e) => setReelCrawlChannel(e.target.value)}
                placeholder=""
                className="w-full bg-slate-950 border border-fuchsia-500/40 rounded-2xl px-4 py-3 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-fuchsia-400 focus:ring-1 focus:ring-fuchsia-400 font-medium"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
            <div className="md:col-span-8">
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                Tên Phim muốn đặt (Tùy chọn - Để trống Bot sẽ tự đặt theo nội dung)
              </label>
              <input
                type="text"
                value={reelCrawlFilmName}
                onChange={(e) => setReelCrawlFilmName(e.target.value)}
                placeholder=""
                className="w-full bg-slate-950 border border-fuchsia-500/40 rounded-2xl px-4 py-3 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-fuchsia-400 focus:ring-1 focus:ring-fuchsia-400 font-medium"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                Thể Loại Phim
              </label>
              <select
                value={reelCrawlCategory}
                onChange={(e) => setReelCrawlCategory(e.target.value)}
                className="w-full bg-slate-950 border border-fuchsia-500/40 rounded-2xl px-4 py-3 text-sm text-slate-200 focus:outline-none focus:border-fuchsia-400 focus:ring-1 focus:ring-fuchsia-400 font-medium cursor-pointer"
              >
                <option value="">-- Mặc định (Tự động) --</option>
                <option value="Tu Tiên">Tu Tiên</option>
                <option value="Huyền Huyễn">Huyền Huyễn</option>
                <option value="Đô Thị">Đô Thị</option>
                <option value="Kịch Tính">Kịch Tính</option>
                <option value="Hành Động">Hành Động</option>
                <option value="Trọng Sinh">Trọng Sinh</option>
                <option value="Nghịch Thiên">Nghịch Thiên</option>
                <option value="Cổ Trang">Cổ Trang</option>
                <option value="Khoa Huyễn 3D">Khoa Huyễn 3D</option>
                <option value="Phim Ngắn">Phim Ngắn</option>
              </select>
            </div>
          </div>

          <div className="bg-purple-950/40 border border-purple-500/30 rounded-xl p-3 text-xs text-purple-300 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>
              <strong>Cấu trúc SEO tự động:</strong> Tên video khi cào sẽ tự động đổi thành: <code className="text-cyan-300 bg-black/40 px-1.5 py-0.5 rounded font-mono">[Tên Phim] - Review Tóm Tắt - [Thể loại] - Full Thuyết Minh</code>
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between flex-wrap gap-4 pt-2 border-t border-slate-800/80">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Video className="w-4 h-4 text-fuchsia-400" />
            <span>Bot tự động nhận diện danh sách video từ hình ảnh & link, tự bắt poster HD, nạp trực tiếp ra web.</span>
          </div>

          <button
            type="button"
            onClick={() => runReelCrawlerBot()}
            disabled={reelCrawlLoading}
            className="inline-flex items-center gap-2 px-8 py-3 rounded-2xl font-bold text-sm bg-gradient-to-r from-fuchsia-600 via-purple-600 to-indigo-600 hover:from-fuchsia-500 hover:to-indigo-500 text-white shadow-xl shadow-fuchsia-950/50 transition transform hover:-translate-y-0.5 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {reelCrawlLoading ? (
              <span>🤖 Bot đang mở trình duyệt cuộn trang cào Reels & Ảnh... Vui lòng đợi...</span>
            ) : (
              <>
                <Bot className="w-5 h-5" />
                <span>🚀 Kích Hoạt Bot Cào Reels Ngay</span>
              </>
            )}
          </button>
        </div>

        {reelCrawlResult && (
          <div className={`p-4 rounded-2xl border text-xs font-semibold space-y-3 ${
            reelCrawlResult.success 
              ? 'bg-fuchsia-950/60 border-fuchsia-500/50 text-fuchsia-300' 
              : 'bg-amber-950/50 border-amber-500/50 text-amber-200'
          }`}>
            <div className="flex items-center gap-2">
              {reelCrawlResult.success ? (
                <CheckCircle2 className="w-4 h-4 text-fuchsia-400 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              )}
              <span>{reelCrawlResult.message || reelCrawlResult.error}</span>
            </div>
          </div>
        )}

        {/* BẢNG CỨU NGUỒN KHI FACEBOOK KHÔNG CHO NHÚNG: TÌM NGUỒN YOUTUBE TIẾNG VIỆT SẠCH HOẶC CHO PHÉP NHÚNG THỦ CÔNG */}
        {blockedItems.length > 0 && (
          <div className="bg-slate-950/90 border-2 border-amber-500/60 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between flex-wrap gap-3 border-b border-slate-800 pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-5 h-5 text-amber-400 shrink-0" />
                  <h3 className="text-base sm:text-lg font-extrabold text-white">
                    Xử Lý Video Bị Facebook Chặn Nhúng ({blockedItems.length} video)
                  </h3>
                </div>
                <p className="text-xs text-slate-300">
                  Bạn có thể <strong>1) Tìm & chọn nguồn chuẩn tiếng Việt sạch trên YouTube để thay thế</strong>, hoặc <strong>2) Bấm nút Cho Phép Nhúng</strong> để đưa xuống bảng chỉnh sửa bên dưới và tự ấn duyệt tay.
                </p>
              </div>
            </div>

            {/* Danh sách link bị chặn + Nút ấn Cho Phép Nhúng thủ công */}
            <div className="space-y-2.5">
              {blockedItems.map((bItem, bIdx) => (
                <div
                  key={`${bItem.id}-${bIdx}`}
                  className="bg-slate-900/90 border border-amber-500/30 rounded-2xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
                        FB Chặn Nhúng / Riêng Tư
                      </span>
                      <a
                        href={bItem.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-cyan-400 hover:underline truncate inline-flex items-center gap-1 font-mono"
                      >
                        <span>{bItem.url}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    </div>
                    <p className="text-xs text-slate-300 truncate">
                      {bItem.detectedQuery
                        ? `Tiêu đề nhận diện: "${bItem.detectedQuery}"`
                        : 'Facebook đã ẩn tiêu đề công khai của video này — bạn hãy gõ tên phim vào ô tìm YouTube bên dưới hoặc bấm Cho Phép Nhúng để tự đặt tên.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleForceAllowBlockedItem(bIdx)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white text-xs font-extrabold shadow-lg shadow-amber-950/50 transition cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>🔓 Cho Phép Nhúng (Xem Xét & Sửa Tay)</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* KHUNG AI PHÂN TÍCH TÊN PHIM, NỘI DUNG CỐT TRUYỆN & ĐỌC ẢNH CHỤP KHI FACEBOOK ẨN DỮ LIỆU */}
            <div
              onPaste={handlePasteScreenshotForAi}
              className="bg-gradient-to-br from-purple-950/50 via-slate-900/90 to-cyan-950/40 border border-fuchsia-500/40 rounded-2xl p-4 space-y-3.5"
            >
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-fuchsia-300">
                  <Bot className="w-4 h-4 text-fuchsia-400" />
                  <span>🤖 AI Phân Tích Tên Phim, Nội Dung Cốt Truyện &amp; Tự Động Tìm Trên YouTube</span>
                </div>
                <a
                  ref={(el) => {
                    if (el) el.setAttribute('href', FB_BOOKMARKLET_CODE);
                  }}
                  onClick={(e) => {
                    e.preventDefault();
                    alert('👉 Bạn hãy KÉO giữ chuột vào nút này rồi THẢ lên Thanh Dấu Trang (Bookmarks Bar) của Chrome!\n\nSau đó, khi đang xem bất kỳ Reel nào trên tab Facebook (kể cả Nhóm kín / Riêng tư), chỉ cần bấm 1 click vào nút trên thanh dấu trang: Chrome sẽ tự đọc tên phim ngay trên màn hình Facebook và mở Admin tự tìm YouTube cho bạn!');
                  }}
                  draggable
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/60 text-amber-200 text-[11px] font-extrabold shadow cursor-grab active:cursor-grabbing"
                  title="Kéo thả nút này lên thanh dấu trang Chrome để cào 1-click mọi Reels nhóm kín trực tiếp từ tab Facebook"
                >
                  <span>⚡ Kéo Lên Thanh Dấu Trang: Cào Reels FB 1-Click</span>
                </a>
              </div>

              {aiMovieAnalysis?.movieTitle && (
                <div className="bg-slate-950/85 border border-emerald-500/40 rounded-xl p-3.5 space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-extrabold">
                      ✅ Tên Phim AI Nhận Diện
                    </span>
                    <strong className="text-sm text-white">{aiMovieAnalysis.movieTitle}</strong>
                    {aiMovieAnalysis.episodeOrSeasonBadge && (
                      <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[10px] font-bold">
                        {aiMovieAnalysis.episodeOrSeasonBadge}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-purple-500/20 text-fuchsia-300 text-[10px] font-bold">
                      {aiMovieAnalysis.category}
                    </span>
                  </div>
                  {aiMovieAnalysis.plotSummary && (
                    <p className="text-xs text-slate-200 leading-relaxed">
                      <strong className="text-cyan-300">Tóm tắt nội dung: </strong>
                      {aiMovieAnalysis.plotSummary}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                <div className="md:col-span-8 space-y-2">
                  <textarea
                    rows={2}
                    value={aiHintText}
                    onChange={(e) => setAiHintText(e.target.value)}
                    onPaste={handlePasteScreenshotForAi}
                    placeholder="Nếu link Facebook thuộc nhóm kín / ẩn tiêu đề: hãy copy dòng caption / phụ đề từ tab Facebook dán vào đây, HOẶC bấm Ctrl+V để dán thẳng ảnh chụp màn hình video..."
                    className="w-full bg-slate-950 border border-fuchsia-500/40 rounded-xl p-2.5 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-fuchsia-400 resize-y"
                  />
                  {aiPastedImage && (
                    <div className="flex items-center gap-3 bg-slate-950/80 border border-fuchsia-500/40 rounded-xl p-2">
                      <img src={aiPastedImage} alt="Ảnh chụp dán Ctrl+V" className="w-20 h-12 object-cover rounded-lg border border-slate-700" />
                      <span className="text-[11px] text-emerald-300 font-bold flex-1">
                        📸 Đã nhận ảnh chụp màn hình (Vision AI sẽ đọc chữ trên ảnh)
                      </span>
                      <button
                        type="button"
                        onClick={() => setAiPastedImage(null)}
                        className="text-[11px] text-rose-400 hover:underline px-2 cursor-pointer"
                      >
                        Xóa ảnh
                      </button>
                    </div>
                  )}
                </div>

                <div className="md:col-span-4">
                  <button
                    type="button"
                    onClick={handleRunAiAnalyzeBlockedVideo}
                    disabled={aiAnalyzing}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-fuchsia-600 via-purple-600 to-cyan-600 hover:from-fuchsia-500 hover:to-cyan-500 text-white text-xs font-extrabold shadow-lg shadow-fuchsia-950/50 transition disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>{aiAnalyzing ? '🤖 AI đang đọc & tìm YouTube...' : '🤖 AI Phân Tích & Tự Tìm YouTube'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Khung Tìm Kiếm Nguồn Chuẩn Tiếng Việt Sạch Trên YouTube Để Thay Thế */}
            <div className="bg-slate-900/70 border border-cyan-500/40 rounded-2xl p-4 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-cyan-300">
                  <Search className="w-4 h-4 text-cyan-400" />
                  <span>Tìm Thêm Nguồn Chuẩn Tiếng Việt Sạch Trên YouTube Để Thay Thế</span>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={ytMin30Min}
                    onChange={(e) => setYtMin30Min(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-950 text-cyan-500 focus:ring-cyan-500"
                  />
                  <span>Chỉ lấy phim dài &ge; 30 phút (Sạch rác/OST, 100% nhúng được)</span>
                </label>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={ytSearchQuery}
                  onChange={(e) => setYtSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSearchYoutubeReplacement();
                    }
                  }}
                  placeholder="Nhập tên bộ phim tiếng Việt cần tìm trên YouTube (VD: Tiên Nghịch Tập 40, Nghịch Giang Hồ Mùa 3...)"
                  className="flex-1 bg-slate-950 border border-cyan-500/40 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400"
                />
                <button
                  type="button"
                  onClick={() => handleSearchYoutubeReplacement()}
                  disabled={ytSearchLoading}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs sm:text-sm font-extrabold shadow-lg shadow-cyan-950/50 transition disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>{ytSearchLoading ? 'Đang tìm & kiểm tra nhúng...' : '🔍 Tìm Nguồn YouTube Tiếng Việt'}</span>
                </button>
              </div>

              {ytSearchStatus && (
                <div className="text-xs text-cyan-200 bg-cyan-950/40 border border-cyan-500/30 rounded-xl px-3.5 py-2.5">
                  {ytSearchStatus}
                </div>
              )}

              {ytCandidates.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
                  {ytCandidates.map((cand) => {
                    const isPreviewOpen = previewEmbedId === cand.videoId;
                    return (
                      <div
                        key={cand.videoId}
                        className="bg-slate-950 border border-cyan-500/30 hover:border-cyan-400/70 rounded-2xl p-3.5 space-y-3 transition shadow-lg"
                      >
                        <div className="flex gap-3 items-start">
                          <div className="w-32 aspect-video rounded-xl overflow-hidden bg-slate-900 border border-slate-800 shrink-0 relative">
                            <img
                              src={`https://i.ytimg.com/vi/${cand.videoId}/hqdefault.jpg`}
                              alt={cand.title}
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute bottom-1 right-1 bg-black/85 px-1.5 py-0.5 rounded text-[10px] font-extrabold text-emerald-300">
                              {cand.duration}
                            </span>
                          </div>

                          <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                                ✅ YouTube Việt • Cho phép nhúng
                              </span>
                            </div>
                            <h4 className="text-xs font-bold text-white line-clamp-2 leading-snug">
                              {cand.title}
                            </h4>
                            <p className="text-[11px] text-slate-400 truncate">
                              Kênh: <strong className="text-slate-200">{cand.channelName}</strong>
                            </p>
                          </div>
                        </div>

                        {isPreviewOpen && (
                          <div className="aspect-video w-full rounded-xl overflow-hidden border border-cyan-500/40 bg-black">
                            <iframe
                              src={cand.embedUrl}
                              title={cand.title}
                              className="w-full h-full"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                              allowFullScreen
                            />
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                          <button
                            type="button"
                            onClick={() => setPreviewEmbedId(isPreviewOpen ? null : cand.videoId)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 text-xs font-bold transition cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{isPreviewOpen ? 'Ẩn khung phát thử' : '▶ Xem thử nhúng'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleStageYoutubeCandidate(cand)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-extrabold shadow-md transition cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Chọn Thay Thế & Chỉnh Sửa</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* BẢNG XEM TRƯỚC, SỬA TÊN VÀ DUYỆT VÀO WEBSITE */}
        {stagedItems.length > 0 && (
          <div className="bg-slate-900/90 border-2 border-fuchsia-500/60 rounded-3xl p-6 shadow-2xl space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-fuchsia-400" />
                  <h3 className="text-xl font-bold text-white">
                    Danh Sách Chờ Duyệt ({stagedItems.length} video)
                  </h3>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Bạn có thể xem và <strong>sửa trực tiếp tiêu đề hoặc đổi thể loại</strong> bên dưới trước khi cho phép xuất bản lên trang chủ!
                </p>
              </div>

              <button
                type="button"
                onClick={handleApproveAll}
                disabled={approving}
                className="inline-flex items-center gap-2 px-8 py-3.5 rounded-2xl font-bold text-sm bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white shadow-xl shadow-emerald-950/50 transition transform hover:-translate-y-0.5 disabled:opacity-50 cursor-pointer"
              >
                {approving ? (
                  <span>Đang đưa vào web...</span>
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    <span>✅ DUYỆT & ĐƯA ({stagedItems.length}) PHIM LÊN WEB NGAY</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {stagedItems.map((item, idx) => (
                <div key={idx} className="bg-slate-950 border border-fuchsia-500/30 rounded-2xl p-3.5 flex gap-3 items-start relative group shadow-lg">
                  {/* Poster Thumbnail */}
                  <div className="w-24 aspect-[9/14] bg-slate-900 rounded-xl overflow-hidden shrink-0 border border-slate-800 relative">
                    {item.poster ? (
                      <img src={item.poster} alt={item.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-500">No Poster</div>
                    )}
                    <span className="absolute top-1 left-1 bg-black/80 px-1.5 py-0.5 rounded text-[10px] font-bold text-fuchsia-300">
                      #{idx + 1}
                    </span>
                  </div>

                  {/* Form Sửa Tên, Link Nguồn, Kênh & Thể loại Trực Tiếp */}
                  <div className="flex-1 space-y-2 min-w-0">
                    <div className="flex items-center justify-between gap-1 flex-wrap">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        item.platform === 'youtube'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : item.manualOverride
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40'
                      }`}>
                        {item.platform === 'youtube'
                          ? 'YouTube Tiếng Việt'
                          : item.manualOverride
                            ? 'FB Nhúng Thủ Công'
                            : 'Facebook Embed'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setStagedPreviewIdx(stagedPreviewIdx === idx ? null : idx)}
                          className="text-amber-300 hover:underline flex items-center gap-0.5 text-[10px] font-bold cursor-pointer"
                        >
                          <Eye className="w-3 h-3" /> {stagedPreviewIdx === idx ? 'Ẩn khung nhúng' : 'Test nhúng'}
                        </button>
                        <a href={item.url} target="_blank" rel="noreferrer" className="text-cyan-400 hover:underline flex items-center gap-0.5 text-[10px]">
                          <Play className="w-2.5 h-2.5" /> Link gốc
                        </a>
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-bold text-slate-400 mb-1">
                        Tiêu đề (Sửa tại đây):
                      </div>
                      <textarea
                        rows={2}
                        value={item.title}
                        onChange={(e) => handleUpdateStagedItem(idx, 'title', e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2 text-xs text-white focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 resize-none font-medium"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        value={item.channelName || ''}
                        onChange={(e) => handleUpdateStagedItem(idx, 'channelName', e.target.value)}
                        placeholder="Tên kênh hiển thị"
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-[11px] text-slate-200 focus:outline-none focus:border-cyan-400"
                      />
                      <input
                        type="text"
                        value={item.url || ''}
                        onChange={(e) => handleUpdateStagedItem(idx, 'url', e.target.value)}
                        placeholder="Link nguồn phát (FB / YouTube)"
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-[11px] text-cyan-300 font-mono focus:outline-none focus:border-cyan-400"
                      />
                    </div>

                    {stagedPreviewIdx === idx && item.embedUrl && (
                      <div className="aspect-video w-full rounded-xl overflow-hidden border border-cyan-500/40 bg-black">
                        <iframe
                          src={item.embedUrl}
                          title={item.title}
                          className="w-full h-full"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                          allowFullScreen
                        />
                      </div>
                    )}

                    {/* KHUNG BÀI VIẾT PHÂN TÍCH CHUẨN GOOGLE ADSENSE TỰ ĐỘNG */}
                    <div className="bg-slate-900/80 border border-emerald-500/30 rounded-xl p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-1.5 flex-wrap">
                        <span className="text-[10px] font-extrabold text-emerald-300 flex items-center gap-1">
                          <Sparkles className="w-3 h-3 text-emerald-400" />
                          {articleWritingId === item.id
                            ? '⏳ AI đang viết bài chuẩn AdSense...'
                            : item.seoArticle
                              ? `📝 Bài AdSense sẵn sàng (${item.articleWordCount || 550} từ)`
                              : '📝 Sẽ tự viết bài AdSense khi Duyệt'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {item.seoArticle && (
                            <button
                              type="button"
                              onClick={() => setArticleEditIdx(articleEditIdx === idx ? null : idx)}
                              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[10px] font-bold cursor-pointer"
                            >
                              {articleEditIdx === idx ? 'Đóng bài' : '✍️ Xem/Sửa bài'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={articleWritingId === item.id}
                            onClick={() => generateArticleForStagedItem(item)}
                            className="px-2 py-0.5 rounded bg-emerald-600/30 hover:bg-emerald-600/50 border border-emerald-500/40 text-emerald-200 text-[10px] font-bold disabled:opacity-50 cursor-pointer"
                          >
                            ✨ {item.seoArticle ? 'AI Viết lại' : 'Viết ngay'}
                          </button>
                        </div>
                      </div>

                      {articleEditIdx === idx && item.seoArticle && (
                        <div className="space-y-1.5 pt-1 border-t border-slate-800">
                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5">
                              Tiêu đề bài phân tích AdSense (H2):
                            </label>
                            <input
                              type="text"
                              value={item.seoArticle.headline || ''}
                              onChange={(e) => handleUpdateStagedArticleField(idx, 'headline', e.target.value)}
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none focus:border-emerald-400"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5">
                              Mô tả chuẩn SEO Google (Meta Description):
                            </label>
                            <textarea
                              rows={2}
                              value={item.seoArticle.metaDescription || ''}
                              onChange={(e) => handleUpdateStagedArticleField(idx, 'metaDescription', e.target.value)}
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg p-1.5 text-[11px] text-slate-200 focus:outline-none focus:border-emerald-400 resize-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5">
                              Đoạn mở đầu bài phân tích (kèm {item.seoArticle.blocks?.length || 3} mục & FAQ bên dưới):
                            </label>
                            <textarea
                              rows={4}
                              value={item.seoArticle.blocks?.[0]?.paragraphs?.[0] || ''}
                              onChange={(e) => handleUpdateStagedArticleField(idx, 'leadParagraph', e.target.value)}
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg p-1.5 text-[11px] text-slate-200 focus:outline-none focus:border-emerald-400 resize-y"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={item.category}
                        onChange={(e) => handleUpdateStagedItem(idx, 'category', e.target.value)}
                        className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-400 cursor-pointer"
                      >
                        <option value="Tu Tiên">Tu Tiên</option>
                        <option value="Huyền Huyễn">Huyền Huyễn</option>
                        <option value="Cổ Trang">Cổ Trang</option>
                        <option value="Đô Thị">Đô Thị</option>
                        <option value="Kịch Tính">Kịch Tính</option>
                        <option value="Hành Động">Hành Động</option>
                        <option value="Trọng Sinh">Trọng Sinh</option>
                        <option value="Nghịch Thiên">Nghịch Thiên</option>
                        <option value="Hài Hước">Hài Hước</option>
                        <option value="Khoa Huyễn 3D">Khoa Huyễn 3D</option>
                        <option value="Phim Ngắn">Phim Ngắn</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => handleRemoveStagedItem(idx)}
                        className="px-2.5 py-1.5 bg-rose-900/30 hover:bg-rose-900/60 border border-rose-500/40 text-rose-400 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer"
                        title="Bỏ qua video này, không đưa vào web"
                      >
                        ❌ Bỏ
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom Action Bar */}
            <div className="pt-4 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={handleApproveAll}
                disabled={approving}
                className="inline-flex items-center gap-2 px-10 py-4 rounded-2xl font-bold text-base bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white shadow-xl shadow-emerald-950/50 transition transform hover:-translate-y-0.5 disabled:opacity-50 cursor-pointer"
              >
                {approving ? (
                  <span>Đang đưa vào web...</span>
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    <span>✅ DUYỆT & ĐƯA ({stagedItems.length}) PHIM LÊN WEB NGAY</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {approveStatus && (
          <div className="p-4 rounded-2xl border border-emerald-500/50 bg-emerald-950/60 text-emerald-300 text-sm font-bold flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <span>{approveStatus}</span>
          </div>
        )}
      </div>





      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Form 1: Thêm Tập Mới Cho Bộ Phim */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
          <div className="flex items-center gap-2 text-cyan-400 font-bold text-lg pb-3 border-b border-slate-800">
            <PlaySquare className="w-5 h-5" />
            <span>Thêm Tập Video (Nhúng Nhanh)</span>
          </div>

          <form onSubmit={handleAddEpisode} className="space-y-4 text-sm">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-300">
                  Tìm &amp; Chọn Bộ Phim / Tác Phẩm
                </label>
                <span className="text-[11px] text-slate-400">
                  Khớp: <strong className="text-cyan-300">{filteredAdminSeries.length.toLocaleString()}</strong> / {seriesList.length.toLocaleString()}
                </span>
              </div>

              <div className="relative">
                <input
                  type="text"
                  value={adminSearch}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAdminSearch(val);
                    const q = val.trim().toLowerCase();
                    if (q) {
                      const first = seriesList.find(
                        (s) =>
                          s.title?.toLowerCase().includes(q) ||
                          s.channelName?.toLowerCase().includes(q) ||
                          s.slug?.toLowerCase().includes(q)
                      );
                      if (first) setSelectedSeriesId(first.id);
                    }
                  }}
                  placeholder="Gõ tên phim, kênh hoặc slug để lọc nhanh..."
                  className="w-full bg-slate-950 border border-cyan-500/40 rounded-xl pl-9 pr-3 py-2 text-slate-200 focus:outline-none focus:border-cyan-400 placeholder-slate-500 text-xs"
                />
                <Search className="w-4 h-4 text-cyan-400 absolute left-3 top-2.5" />
              </div>

              <select
                value={selectedSeriesId}
                onChange={(e) => setSelectedSeriesId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-slate-200 focus:outline-none focus:border-rose-500"
              >
                {filteredAdminSeries.slice(0, 250).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({s.totalEpisodes || s.episodes?.length || 1} tập)
                  </option>
                ))}
              </select>

              {selectedCompactSeries && (
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                  <img
                    src={getSafeThumbnail(selectedCompactSeries.thumbnail, selectedCompactSeries.id)}
                    alt={selectedCompactSeries.title}
                    className="w-16 h-10 object-cover rounded-lg border border-slate-700 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-white truncate">{selectedCompactSeries.title}</p>
                    <p className="text-[11px] text-slate-400 truncate">
                      Kênh: {selectedCompactSeries.channelName} • {selectedDetail?.episodes?.length || selectedCompactSeries.totalEpisodes || 1} tập
                    </p>
                  </div>
                  <a
                    href={`/watch/${selectedCompactSeries.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-950/60 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-900/60 text-[11px] font-bold shrink-0"
                  >
                    <span>Xem</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}

            {deleteStatus && <p className="text-xs text-cyan-400 mt-1">{deleteStatus}</p>}
            <div className="flex gap-2 mt-2">
              <button
                type="button"
                onClick={handleRenameSeries}
                className="flex-1 bg-amber-600/30 hover:bg-amber-600/60 border border-amber-500/50 text-amber-300 font-bold py-2 rounded-xl transition text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                ✏️ ĐỔI TÊN PHIM
              </button>
              <button
                type="button"
                onClick={handleDeleteSeries}
                className="flex-1 bg-rose-900/40 hover:bg-rose-900/80 border border-rose-700/50 text-rose-400 font-bold py-2 rounded-xl transition text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                🗑️ XÓA PHIM
              </button>
            </div>
            
<div className="mt-4 border-t border-slate-700/50 pt-4">
  <label className="block text-xs font-semibold text-slate-300 mb-2">
    Quản lý các tập phim (Xóa từng tập){detailLoading ? ' — Đang tải đủ danh sách tập...' : ''}
  </label>
  {epDelStatus && <p className="text-xs text-rose-500 mb-2">{epDelStatus}</p>}
  <div className="max-h-48 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
    {(selectedDetail?.episodes || selectedCompactSeries?.episodes)?.map((ep) => (
      <div key={ep.id} className="flex justify-between items-center bg-slate-950/50 p-2 rounded-lg border border-slate-800">
        <span className="text-xs text-slate-300 truncate pr-2 flex-1">
          Tập {ep.partNumber}: {ep.title}
        </span>
        <button type="button" onClick={() => handleDeleteEpisode(ep.id)} className="text-xs bg-rose-500/20 text-rose-400 hover:bg-rose-500 hover:text-white px-2 py-1 rounded transition whitespace-nowrap cursor-pointer">Xóa tập</button>
      </div>
    )) || <p className="text-xs text-slate-500 italic">Không có tập nào</p>}
  </div>
</div>

            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Dán Link Video Gốc (Facebook Reel / YouTube / TikTok)
              </label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="https://www.facebook.com/reel/2294631994663679..."
                  value={episodeUrl}
                  onChange={(e) => handleUrlChange(e.target.value)}
                  required
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-slate-200 focus:outline-none focus:border-rose-500 placeholder-slate-500"
                />
                <LinkIcon className="w-4 h-4 text-slate-500 absolute left-3 top-3.5" />
              </div>
            </div>

            {/* Xem trước phân tích link */}
            {previewParse && (
              <div className="p-3 rounded-xl bg-slate-950/80 border border-rose-500/30 text-xs space-y-1 text-slate-300">
                <p className="font-semibold text-cyan-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  Đã nhận diện: Nền tảng {previewParse.platform.toUpperCase()} ({previewParse.aspectRatio === '9:16' ? 'Video Dọc 9:16' : 'Video Ngang 16:9'})
                </p>
                <p className="text-slate-400 truncate text-[11px]">Embed: {previewParse.embedUrl}</p>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-1">
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Tập Số (Part)</label>
                <input
                  type="number"
                  placeholder="Tự động"
                  value={partNumber}
                  onChange={(e) => setPartNumber(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-rose-500"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Tiêu Đề Tập</label>
                <input
                  type="text"
                  placeholder="VD: Tập 6: Không áp chế nổi nữa"
                  value={episodeTitle}
                  onChange={(e) => setEpisodeTitle(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>

            {epStatus && (
              <p className="text-xs font-medium text-purple-400">{epStatus}</p>
            )}

            <button
              type="submit"
              className="w-full bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 text-white font-bold py-2.5 rounded-xl shadow-lg transition"
            >
              Lưu & Nhúng Tập Này
            </button>
          </form>
        </div>

        {/* Form 2: Tạo Bộ Phim Mới */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
          <div className="flex items-center gap-2 text-fuchsia-400 font-bold text-lg pb-3 border-b border-slate-800">
            <Layers className="w-5 h-5" />
            <span>Tạo Bộ Phim / Tác Phẩm Mới</span>
          </div>

          <form onSubmit={handleCreateSeries} className="space-y-4 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Tên Bộ Phim / Truyện</label>
              <input
                type="text"
                placeholder="VD: Tiên Nghịch, Phàm Nhân Tu Tiên..."
                value={newSeriesTitle}
                onChange={(e) => setNewSeriesTitle(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Tóm tắt nội dung</label>
              <textarea
                rows={3}
                placeholder="Nội dung cốt truyện, bối cảnh nhân vật..."
                value={newSeriesDesc}
                onChange={(e) => setNewSeriesDesc(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Kênh Review</label>
                <input
                  type="text"
                  placeholder="VD: Đại Đạo"
                  value={newSeriesChannel}
                  onChange={(e) => setNewSeriesChannel(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Thể loại (cách nhau dấu phẩy)</label>
                <input
                  type="text"
                  value={newSeriesCategories}
                  onChange={(e) => setNewSeriesCategories(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Ảnh Thumbnail (URL)</label>
              <input
                type="text"
                placeholder="https://... (để trống sẽ dùng ảnh mặc định)"
                value={newSeriesThumbnail}
                onChange={(e) => setNewSeriesThumbnail(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-amber-500"
              />
            </div>

            {seriesStatus && (
              <p className="text-xs font-medium text-purple-400">{seriesStatus}</p>
            )}

            <button
              type="submit"
              className="w-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-purple-400 font-bold py-2.5 rounded-xl transition cursor-pointer"
            >
              Tạo Bộ Phim
            </button>
          </form>
        </div>
      </div>

      {/* SECTION NHẬP HÀNG LOẠT LINK PHIM (BATCH IMPORTER) */}
      <div className="bg-slate-900 border border-cyan-500/40 rounded-3xl p-6 sm:p-8 shadow-xl space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-slate-800">
          <div className="p-2.5 rounded-xl bg-cyan-600/20 border border-cyan-500/40 text-cyan-400">
            <PlusCircle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">Nhập Hàng Loạt Link Facebook / YouTube (Batch Importer)</h2>
            <p className="text-xs text-slate-400">
              Dán danh sách link kèm tiêu đề tập (kiểm tra quyền nhúng tự động và lưu thẳng vào Cloudflare R2).
            </p>
          </div>
        </div>

        <form onSubmit={handleBatchImport} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Tên Kênh Hiển Thị</label>
            <input
              type="text"
              value={batchChannelName}
              onChange={(e) => setBatchChannelName(e.target.value)}
              className="w-full max-w-md bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Danh sách Link + Tiêu đề
            </label>
            <textarea
              rows={5}
              value={batchRawText}
              onChange={(e) => setBatchRawText(e.target.value)}
              placeholder={"https://www.facebook.com/watch/?v=...\nTên Phim - Tập 1"}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-slate-200 focus:outline-none focus:border-cyan-400 placeholder-slate-500 text-xs"
            />
          </div>

          {batchStatus && (
            <div className="p-3 rounded-xl bg-cyan-950/50 border border-cyan-500/40 text-cyan-300 text-xs font-medium">
              {batchStatus}
            </div>
          )}

          <button
            type="submit"
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-sm shadow-lg transition cursor-pointer"
          >
            ⚡ Bóc Tách &amp; Nhập Hàng Loạt
          </button>
        </form>
      </div>
    </div>
  );
}
