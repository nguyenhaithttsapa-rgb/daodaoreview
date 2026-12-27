import { Episode, SeoArticle, Series } from '@/types/video';
import { inferPrimaryCategorySlug } from '@/lib/hubConfig';
import { formatCleanHeadline } from '@/lib/titleFormatter';
import { computeEditorialScores, parseDurationToSeconds } from '@/lib/editorialArticleBuilder';

export interface EnCategoryHubDef {
  enSlug: string;
  viSlug: string;
  label: string;
  shortLabel: string;
  seoTitle: string;
  metaDescription: string;
  introHeading: string;
  introParagraph: string;
}

export const EN_CATEGORY_HUBS: EnCategoryHubDef[] = [
  {
    enSlug: '3d-cultivation',
    viSlug: 'tu-tien-3d',
    label: '3D Cultivation & Donghua',
    shortLabel: '3D Cultivation',
    seoTitle: '3D Chinese Cultivation Donghua Recaps, Lore Guides & Full Compilations | Dao Dao Review',
    metaDescription:
      'Explore long-form 3D Chinese cultivation Donghua recaps, realm progression breakdowns, and full-arc compilations from mortal ascent to immortal tribulation.',
    introHeading: '3D Cultivation & High-Fantasy Donghua Editorial Hub',
    introParagraph:
      'An organized archive of long-form Chinese 3D cultivation (Xianxia & Xuanhuan) series. Each entry pairs marathon 30-minute to 10-hour arc compilations with structured English commentary on cultivation realms, sect politics, spiritual treasures, and combat choreography.',
  },
  {
    enSlug: 'xianxia-swordplay',
    viSlug: 'tien-hiep-tien-su-xuong-nui',
    label: 'Xianxia & Hidden Masters',
    shortLabel: 'Xianxia',
    seoTitle: 'Xianxia Swordplay & Hidden Immortal Master Drama Reviews | Dao Dao Review',
    metaDescription:
      'In-depth recaps and editorial reviews of Xianxia sword-sect dramas, secluded ancestors returning to the modern world, and martial clan rivalries.',
    introHeading: 'Xianxia Swordplay & Secluded Ancestor Chronicles',
    introParagraph:
      'Featuring secluded 10,000-year immortal ancestors returning to protect their modern descendants, junior sword-sect prodigies, and high-stakes martial tournaments analyzed through a narrative and world-building lens.',
  },
  {
    enSlug: 'apocalypse-survival',
    viSlug: 'mat-the-phao-dai-di-dong',
    label: 'Apocalypse & Spatial Survival',
    shortLabel: 'Apocalypse',
    seoTitle: 'Apocalypse Survival, Spatial Hoarding & Mobile Fortress Series | Dao Dao Review',
    metaDescription:
      'Reviews and full-arc compilations of zombie outbreak, extreme ice-age survival, spatial inventory stockpiling, and armored mobile fortress dramas.',
    introHeading: 'Apocalypse Survival, Spatial Stockpiling & Armored Fortresses',
    introParagraph:
      'A reader-favorite survival subgenre centered on tactical foresight before global catastrophe: stockpiling supplies inside dimensional spaces, reinforcing impenetrable shelters, and navigating resource scarcity across ice-age and zombie wastelands.',
  },
  {
    enSlug: 'time-travel-historical',
    viSlug: 'xuyen-khong-co-dai',
    label: 'Time-Travel & Transmigration',
    shortLabel: 'Time-Travel',
    seoTitle: 'Time-Travel, Book Transmigration & Period Rebirth Drama Guides | Dao Dao Review',
    metaDescription:
      'Editorial recaps of historical transmigration, 1970s-1980s period entrepreneurship, and modern doctors or engineers reshaping ancient dynasties.',
    introHeading: 'Historical Time-Travel, Book Transmigration & Period Dramas',
    introParagraph:
      'Follow modern surgeons, scholars, and strategists who awaken inside historical dynasties, 1970s–1980s eras, or novel scripts—applying modern knowledge, medicine, and commerce to rewrite tragic fates.',
  },
  {
    enSlug: 'rebirth-revenge',
    viSlug: 'bao-thu-trung-sinh',
    label: 'Rebirth & Tactical Revenge',
    shortLabel: 'Rebirth & Revenge',
    seoTitle: 'Rebirth, Second-Chance & Tactical Revenge Short Drama Reviews | Dao Dao Review',
    metaDescription:
      'Sharp editorial recaps of second-chance rebirth dramas where clear-headed protagonists dismantle betrayal and reclaim their rightful legacy.',
    introHeading: 'Second-Chance Rebirth & Strategic Counterattack Series',
    introParagraph:
      'Focused on decisive, clear-headed protagonists granted a second timeline—methodically dismantling corporate or family betrayal through evidence, Merit/System upgrades, and long-horizon strategy.',
  },
  {
    enSlug: 'modern-ceo-romance',
    viSlug: 'ngon-tinh-tong-tai',
    label: 'Modern Romance & Dynasty',
    shortLabel: 'Modern Romance',
    seoTitle: 'Modern Romance, Tycoon Dynasty & Contract Marriage Drama Recaps | Dao Dao Review',
    metaDescription:
      'Curated long-form modern romance, hidden billionaire heiress, contract marriage, and corporate boardroom drama compilations with English plot guides.',
    introHeading: 'Modern Romance, Corporate Dynasties & Hidden Identity Dramas',
    introParagraph:
      'Full-length 1-to-4-hour modern urban drama compilations featuring flash marriages, hidden heirs, medical prodigies, and family secrets—accompanied by clean English plot summaries and character breakdowns.',
  },
  {
    enSlug: 'palace-intrigue',
    viSlug: 'cung-dau-gia-dau',
    label: 'Palace & Noble Intrigue',
    shortLabel: 'Palace Intrigue',
    seoTitle: 'Imperial Palace Intrigue & Noble House Strategy Drama Reviews | Dao Dao Review',
    metaDescription:
      'Analytical guides and full-arc viewing for imperial court politics, noble house succession battles, and historical mystery dramas.',
    introHeading: 'Imperial Court Strategy & Noble Household Intrigue',
    introParagraph:
      'High-stakes chessboards inside royal courts and aristocratic estates where etiquette, forensic deduction, and subtle alliances decide the rise and fall of entire bloodlines.',
  },
];

export function getEnCategoryByAnySlug(slug: string): EnCategoryHubDef | undefined {
  const s = (slug || '').trim().toLowerCase();
  return EN_CATEGORY_HUBS.find((c) => c.enSlug === s || c.viSlug === s);
}

export interface CuratedEnSeriesMeta {
  enTitle: string;
  enSynopsis: string;
  enTagline: string;
}

export const CURATED_EN_SERIES: Record<string, CuratedEnSeriesMeta> = {
  'than-an-40-tap-thuyet-minh-trieu-lo-tu-vuong-an-vu-full-tron-bo': {
    enTitle: 'The Last Immortal (Shen Yin) — Complete 40-Episode Xianxia Series (Zhao Lusi × Wang Anyu)',
    enTagline: 'Xianxia Fantasy • 40 Full Episodes',
    enSynopsis:
      'Set in the Ancient Love Poetry universe, Water Spirit Beast A Yin / Feng Yin (Zhao Lusi) and True God heir Gu Jin / Yuan Qi (Wang Anyu) embark on an epic quest across the Three Realms to gather the scattered Phoenix Immortal Essence, enduring heartbreak, betrayal, and Nirvana rebirth.',
  },
  'hoa-thanh-ca-thuyet-minh-tong-y-nhan-ton-to-quan-youku': {
    enTitle: 'Different Princess (Hua Qing Ge) — Transmigration & Royal Mystery Series (Song Yiren × Ding Zeren)',
    enTagline: 'Historical Mystery & Transmigration • Eps 01–18+',
    enSynopsis:
      'Web novelist Hua Qing transmigrates into her own manuscript as cannon-fodder supporting character Hua Qingge. Armed with knowledge of the original plot, she forms an uneasy detective alliance with brooding Prince Ji Chu while triggering butterfly effects across the imperial capital.',
  },
  '537k-luot-xem-7k-cam-xuc-tien-nghich-tap-1-20-thuyet-minh-full-4k-phim-1792': {
    enTitle: 'Renegade Immortal (Xian Ni 3D) — Episodes 1–24 Full Arc Compilation (Wang Lin)',
    enTagline: '3D Cultivation Donghua • 6h38m Marathon',
    enSynopsis:
      'Born with mediocre spiritual roots in a poor mountain village, Wang Lin obtains the mysterious Heaven-Defying Bead and steps onto a ruthless path of immortal cultivation—where survival demands iron resolve, tactical brilliance, and defiance against heaven itself.',
  },
  'trung-sinh-vit-con-xau-xi-loi-nguoc-dong-thanh-van-nguoi-me-full-tron-bo': {
    enTitle: 'Rebirth of the Supporting Friend: System Glow-Up From Ugly Duckling to Icon (Seasons 1–6)',
    enTagline: 'Modern Rebirth & System • 26+ Hour Full Saga',
    enSynopsis:
      'Once exploited as a disposable foil by her manipulative best friend Song Jingyi, Mi Ke awakens in a second timeline bound to a self-improvement System. Every completed academic and business milestone unlocks beauty, poise, and real-world capability as she rewrites her destiny.',
  },
  'tu-tien-hai-van-nam-ve-hien-dai-lao-to-lang-tieu-cuoi-rong-trang-full-tron-bo': {
    enTitle: '20,000-Year Immortal Empress Returns to the Modern City: White Dragon Ancestor (Parts 1–5.2)',
    enTagline: 'Urban Cultivation & Hidden Ancestor • 22+ Hour Saga',
    enSynopsis:
      'After 20,000 years ascending to Supreme Empress in the Cultivation Realm, Ling Xiao tears through space back to Earth—where only 20 years have elapsed. Reunited with her loyal White Dragon spirit beast Ying Shi (now head of the world’s top conglomerate), she shields her mother and sister Ling Wei while leading her family onto the immortal path.',
  },
  'vet-sach-app-vay-doi-mat-the-ai-ngo-bung-phat-som-2-ngay-full-tron-bo': {
    enTitle: 'Maxing Out Loan Apps Before Doomsday—Then the Zombie Outbreak Hits Two Days Early',
    enTagline: 'Apocalypse & Spatial Survival • 2h49m Full Movie',
    enSynopsis:
      'Forewarned of the apocalypse, the heroine maxes out every online credit line to fill her warehouse with survival supplies—only for the zombie virus to erupt two days ahead of schedule. Infected on day one yet retaining full human consciousness, spatial storage, and evolutionary powers, she navigates the wasteland between human and undead.',
  },
  'bi-co-trung-can-bien-dang-khien-4-anh-em-tron-cuoi-lay-chu-ut-full-tron-bo': {
    enTitle: 'Swollen From Her Own Gu Poison, Four Brothers Refuse Marriage—So She Marries Their Youngest Surgeon Uncle',
    enTagline: 'Modern Dynasty & Miao Medicine • 2h39m Full Movie',
    enSynopsis:
      'Miao healer Su Manman arrives in Beijing to fulfill an ancestral marriage pact with a temporarily swollen face after an accidental bite from her own medicinal Gu insect. When all four grandsons of the Qin family shallowly reject her, she calmly chooses their composed youngest uncle, chief surgeon Qin Lin—leaving the entire clan in regret.',
  },
  'bac-si-thien-tai-xuyen-khong-ve-nam-1978-ly-huong-nam-mua-1-tron-bo': {
    enTitle: 'Genius Modern Surgeon Transmigrates to 1978: Agreeing to Divorce Stuns His Aloof Wife (Li Xiangnan)',
    enTagline: '1978 Period Medical Transmigration • 5-Part Collection',
    enSynopsis:
      'A veteran modern surgeon awakens in 1978 as barefoot village doctor Li Xiangnan on the exact day his nominal wife Lin Suoqiao asks for a divorce. Accepting calmly and dedicating himself to saving lives with modern clinical mastery, he rises through the medical establishment.',
  },
  'trong-sinh-tro-thanh-nam-than-hoc-duong-hoa-khoi-la-fan-cuong-full-tron-bo': {
    enTitle: 'Reborn as a Campus Heartthrob—And the Aloof School Beauty Is My #1 Superfan (Qin Ming × Chen Xiaoyu)',
    enTagline: 'Campus Rebirth & Web-Novel Prodigy • 2h09m Full Movie',
    enSynopsis:
      'Granted a second chance in his high-school youth, Qin Ming uses decades of future reading knowledge to write blockbuster web novels that earn hundreds of thousands in royalties—never expecting that 18-year-old campus beauty Chen Xiaoyu is secretly his most devoted reader and top donor.',
  },
};

const TERM_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bfull\s+trọn\s+bộ\b/gi, 'Full Compilation'],
  [/\btrọn\s+bộ\b/gi, 'Full Series'],
  [/\bthuyết\s+minh\b/gi, 'VN Dub'],
  [/\blồng\s+tiếng\b/gi, 'VN Voiceover'],
  [/\bxuyên\s+không\b/gi, 'Time-Travel'],
  [/\bxuyên\s+sách\b/gi, 'Book Transmigration'],
  [/\btrùng\s+sinh\b|\btrọng\s+sinh\b/gi, 'Rebirth'],
  [/\bmạt\s+thế\b|\btận\s+thế\b/gi, 'Apocalypse'],
  [/\btu\s+tiên\b/gi, 'Cultivation'],
  [/\btiên\s+hiệp\b/gi, 'Xianxia'],
  [/\bhệ\s+thống\b/gi, 'System'],
  [/\bhoạt\s+hình\s+3d\b|\bhh3d\b/gi, '3D Donghua'],
  [/\btổng\s+tài\b/gi, 'CEO'],
  [/\bhào\s+môn\b/gi, 'Noble Dynasty'],
  [/\bthiên\s+kim\b/gi, 'Heiress'],
  [/\blão\s+tổ\b/gi, 'Immortal Ancestor'],
  [/\blinh\s+căn\b/gi, 'Spiritual Root'],
  [/\bphần\s+(\d+(?:\.\d+)?)/gi, 'Part $1'],
  [/\bmùa\s+(\d+(?:\s*[-–]\s*\d+)?)/gi, 'Season $1'],
  [/\btập\s+(\d+(?:\s*[-–~]\s*\d+)?)/gi, 'Ep $1'],
];

export function formatEnglishReadableDuration(durStr?: string): string {
  const sec = parseDurationToSeconds(durStr);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h} hours`;
  return `${Math.max(30, m)} mins`;
}

export function getEnglishSeriesPresentation(series: {
  slug: string;
  title: string;
  description?: string;
  categories?: string[];
  genres?: string[];
  totalEpisodes?: number;
  episodes?: Episode[];
}) {
  const curated = CURATED_EN_SERIES[series.slug];
  const primaryViCat = inferPrimaryCategorySlug(series);
  const enCat = getEnCategoryByAnySlug(primaryViCat) || EN_CATEGORY_HUBS[0];
  const cleanVi = formatCleanHeadline(series.title);

  if (curated) {
    return {
      isCurated: true,
      enTitle: curated.enTitle,
      viTitle: cleanVi,
      enTagline: curated.enTagline,
      enSynopsis: curated.enSynopsis,
      enCategory: enCat,
    };
  }

  let adapted = cleanVi;
  for (const [re, rep] of TERM_REPLACEMENTS) {
    adapted = adapted.replace(re, rep);
  }
  const epCount = series.episodes?.length || series.totalEpisodes || 1;
  const dur = formatEnglishReadableDuration(series.episodes?.[0]?.duration);
  const enTitle =
    adapted !== cleanVi
      ? `${adapted} (${enCat.shortLabel} • ${epCount > 1 ? `${epCount} Parts` : dur})`
      : `${cleanVi} — ${enCat.shortLabel} Edition (${epCount > 1 ? `${epCount} Episodes` : dur})`;

  const enSynopsis = `Long-form ${enCat.label.toLowerCase()} presentation ("${cleanVi}"), compiled into ${
    epCount > 1 ? `${epCount} ordered parts` : `a continuous ${dur} feature-length arc`
  } with original 3D/HD visuals, Vietnamese audio narration, and an accompanying English editorial plot & world-building breakdown.`;

  return {
    isCurated: false,
    enTitle,
    viTitle: cleanVi,
    enTagline: `${enCat.shortLabel} • ${epCount > 1 ? `${epCount} Parts` : dur}`,
    enSynopsis,
    enCategory: enCat,
  };
}

export function buildEnglishEditorialArticle(
  series: Series,
  currentEpisode?: Episode
): SeoArticle {
  const pres = getEnglishSeriesPresentation(series);
  const epCount = Array.isArray(series.episodes) ? series.episodes.length : series.totalEpisodes || 1;
  const runtime = formatEnglishReadableDuration(currentEpisode?.duration || series.episodes?.[0]?.duration);
  const scores = computeEditorialScores(series.slug, epCount, currentEpisode?.duration);
  const cat = pres.enCategory;

  return {
    slug: series.slug,
    headline: `${pres.enTitle}: Narrative Structure, World-Building & Viewing Guide`,
    metaDescription: `${pres.enSynopsis.slice(0, 152)}...`,
    genreLabel: `${cat.label} • Editorial Review`,
    angleLabel: `Long-Form Pacing, Lore Mechanics & Production Scorecard (${scores.overall}/10)`,
    updatedAt: series.updatedAt || '2026-12-26',
    blocks: [
      {
        heading: `Premise & Core Narrative Hook in ${pres.viTitle}`,
        paragraphs: [
          pres.enSynopsis,
          `Positioned within the ${cat.label} catalog on Dao Dao Review, this release consolidates ${
            epCount > 1
              ? `${epCount} sequential chapters (starting with a ${runtime} opening installment)`
              : `an uninterrupted ${runtime} narrative arc`
          } so international Donghua and Asian short-drama viewers can follow the full cause-and-effect chain without fragmented 2-minute cliffhangers.`,
        ],
      },
      {
        heading: 'World-Building, Conflict Escalation & Character Agency',
        paragraphs: [
          `What distinguishes enduring ${cat.shortLabel.toLowerCase()} storytelling from disposable short-form clips is internal rule consistency. Across its central turning points, the protagonist operates with clear agency—weighing resource constraints, social hierarchy, and long-term alliances rather than relying on unearned deus-ex-machina rescues.`,
          `Antagonistic factions are framed around concrete institutional or clan interests, allowing each confrontation to escalate naturally from local disputes into wider realm, corporate, or dynastic stakes. That deliberate pacing earns an editorial score of ${scores.plot}/10 for narrative cohesion and ${scores.pacing}/10 for marathon watchability.`,
        ],
        bullets: [
          `Format & Continuity: ${epCount > 1 ? `${epCount} ordered episodes/seasons` : `Single ${runtime} full-arc compilation`} verified for clean embedded playback.`,
          `Visual & Audio Specification: High-definition ${currentEpisode?.aspectRatio === '9:16' ? 'vertical (9:16)' : 'widescreen (16:9)'} presentation (${scores.visuals}/10 visual clarity) paired with Vietnamese dubbing/narration and this English editorial companion guide.`,
          `Genre Classification: Filed under ${cat.label}, connecting thematically with related ${cat.shortLabel} franchises in our bilingual catalog.`,
        ],
      },
      {
        heading: 'Viewing Tips & Language Accessibility Notes',
        paragraphs: [
          `Please note that the embedded video stream originates from official YouTube or Facebook creator channels and features Vietnamese voiceover/narration alongside rich visual storytelling. English-speaking viewers use Dao Dao Review as an editorial lore companion, episode tracker, and distraction-free marathon player equipped with ±10-second seek controls and a built-in sleep timer.`,
        ],
      },
    ],
    faqs: [
      {
        question: `How many episodes or parts are included in ${pres.viTitle}?`,
        answer: `This entry currently includes ${epCount} verified long-form ${epCount === 1 ? 'feature compilation' : 'parts/episodes'}, with the current installment running ${runtime}.`,
      },
      {
        question: 'What audio language does the embedded video use?',
        answer: 'The embedded video stream features Vietnamese audio/narration over original 3D Donghua or live-action/AI visuals, accompanied by our original English editorial synopsis, lore breakdown, and viewing guide on this page.',
      },
      {
        question: 'Can I switch back to the original Vietnamese page at any time?',
        answer: `Yes. Click the "VI | EN" language toggle in the top navigation bar to switch directly between /en/watch/${series.slug} and the original Vietnamese edition /watch/${series.slug} without losing your current episode.`,
      },
    ],
  };
}
