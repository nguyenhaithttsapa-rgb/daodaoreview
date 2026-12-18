import { NextResponse } from 'next/server';
import { getCloudflareEnv } from '@/lib/cfEnv';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Detect MIME type from image magic bytes. */
function detectImageContentType(buffer: Uint8Array): string {
  if (buffer.length >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'image/png';
  }
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'image/webp';
  }
  return 'image/jpeg';
}

/** Extract og:image or twitter:image URL regardless of attribute order. */
function extractOgImageUrl(html: string): string | null {
  const patterns = [
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i,
    /<meta[^>]+(?:name|property)=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["']twitter:image["']/i,
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) {
      return match[1].replace(/&amp;/g, '&');
    }
  }
  return null;
}

/** Serve /avatar.jpg directly via ASSETS (Cloudflare) or local disk with short TTL. */
async function serveFallbackAvatar(req: Request): Promise<Response> {
  const { ASSETS } = getCloudflareEnv();
  if (ASSETS) {
    try {
      const assetRes = await ASSETS.fetch(new Request(new URL('/avatar.jpg', req.url)));
      if (assetRes.ok) {
        return new Response(assetRes.body, {
          status: 200,
          headers: {
            'Content-Type': 'image/jpeg',
            'Cache-Control': 'public, max-age=300',
          },
        });
      }
    } catch {}
  }

  try {
    const avatarPath = path.join(process.cwd(), 'public', 'avatar.jpg');
    if (fs.existsSync(avatarPath)) {
      const buf = fs.readFileSync(avatarPath);
      return new NextResponse(buf, {
        status: 200,
        headers: {
          'Content-Type': 'image/jpeg',
          'Cache-Control': 'public, max-age=300',
        },
      });
    }
  } catch {}

  return new NextResponse('Thumbnail not found', { status: 404 });
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!id) {
      return new NextResponse('Missing ID', { status: 400 });
    }

    const rawId = id.replace(/\.(jpg|jpeg|png|webp)$/i, '').replace(/[^a-zA-Z0-9_-]/g, '');
    const isYoutubeThumb = rawId.startsWith('yt_') || rawId.startsWith('yt-');
    const compactId = isYoutubeThumb ? rawId : rawId.replace(/_/g, '');
    if (!rawId) {
      return new NextResponse('Missing ID', { status: 400 });
    }

    const { R2_BUCKET } = getCloudflareEnv();
    const idCandidates = isYoutubeThumb
      ? [rawId]
      : compactId && compactId !== rawId
        ? [compactId, rawId]
        : [rawId];
    const extensions = ['.jpg', '.png', '.webp', '.jpeg'];

    if (R2_BUCKET) {
      for (const candidateId of idCandidates) {
        for (const ext of extensions) {
          const obj = await R2_BUCKET.get(`thumbnails/${candidateId}${ext}`);
          if (obj && obj.size > 5000) {
            return new Response(obj.body, {
              status: 200,
              headers: {
                'Content-Type': obj.httpMetadata?.contentType || 'image/jpeg',
                'Cache-Control': 'public, max-age=31536000, immutable',
              },
            });
          }
        }
      }
    } else {
      const thumbDir = path.join(process.cwd(), 'public', 'thumbnails');
      for (const candidateId of idCandidates) {
        for (const ext of extensions) {
          const localFile = path.join(thumbDir, `${candidateId}${ext}`);
          if (fs.existsSync(localFile)) {
            const buffer = fs.readFileSync(localFile);
            if (buffer.length > 5000) {
              return new NextResponse(buffer, {
                headers: {
                  'Content-Type': detectImageContentType(buffer),
                  'Cache-Control': 'public, max-age=31536000, immutable',
                },
              });
            }
          }
        }
      }
    }

    // Nếu chưa có file trong R2/đĩa và ID là số Facebook, tự động tải từ Facebook Watch hoặc Reel URL
    if (/^\d{8,25}$/.test(compactId)) {
      const candidateUrls = [
        `https://www.facebook.com/watch/?v=${compactId}`,
        `https://www.facebook.com/reel/${compactId}/`,
      ];

      for (const fbPageUrl of candidateUrls) {
        try {
          const fbRes = await fetch(fbPageUrl, {
            headers: {
              'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
            },
            signal: AbortSignal.timeout(6000),
          });

          if (fbRes.ok) {
            const html = await fbRes.text();
            const imgUrl = extractOgImageUrl(html);
            if (imgUrl) {
              const imgRes = await fetch(imgUrl, {
                headers: {
                  'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
                },
                signal: AbortSignal.timeout(6000),
              });
              if (imgRes.ok) {
                const ab = await imgRes.arrayBuffer();
                const bytes = new Uint8Array(ab);
                if (bytes.length > 5000) {
                  const contentType = detectImageContentType(bytes);
                  if (R2_BUCKET) {
                    await R2_BUCKET.put(`thumbnails/${compactId}.jpg`, bytes, {
                      httpMetadata: {
                        contentType,
                        cacheControl: 'public, max-age=31536000, immutable',
                      },
                    });
                  } else {
                    const thumbDir = path.join(process.cwd(), 'public', 'thumbnails');
                    if (!fs.existsSync(thumbDir)) {
                      fs.mkdirSync(thumbDir, { recursive: true });
                    }
                    fs.writeFileSync(path.join(thumbDir, `${compactId}.jpg`), bytes);
                  }
                  return new Response(bytes, {
                    status: 200,
                    headers: {
                      'Content-Type': contentType,
                      'Cache-Control': 'public, max-age=31536000, immutable',
                    },
                  });
                }
              }
            }
          }
        } catch {
          // Thử URL tiếp theo
        }
      }
    }

    // Nếu chưa có file trong R2/đĩa và ID là YouTube (yt_{11 ký tự}), tự động tải ảnh bìa HD gốc từ YouTube và lưu vĩnh viễn vào R2
    if (isYoutubeThumb) {
      const ytVideoId = rawId.slice(3);
      if (/^[A-Za-z0-9_-]{11}$/.test(ytVideoId)) {
        const ytThumbUrls = [
          `https://i.ytimg.com/vi/${ytVideoId}/maxresdefault.jpg`,
          `https://i.ytimg.com/vi/${ytVideoId}/sddefault.jpg`,
          `https://i.ytimg.com/vi/${ytVideoId}/hqdefault.jpg`,
        ];
        for (const ytUrl of ytThumbUrls) {
          try {
            const ytRes = await fetch(ytUrl, { signal: AbortSignal.timeout(6000) });
            if (!ytRes.ok) continue;
            const bytes = new Uint8Array(await ytRes.arrayBuffer());
            if (bytes.length >= 10240) {
              const contentType = detectImageContentType(bytes);
              if (R2_BUCKET) {
                await R2_BUCKET.put(`thumbnails/${rawId}.jpg`, bytes, {
                  httpMetadata: {
                    contentType,
                    cacheControl: 'public, max-age=31536000, immutable',
                  },
                });
              } else {
                const thumbDir = path.join(process.cwd(), 'public', 'thumbnails');
                if (!fs.existsSync(thumbDir)) fs.mkdirSync(thumbDir, { recursive: true });
                fs.writeFileSync(path.join(thumbDir, `${rawId}.jpg`), bytes);
              }
              return new Response(bytes, {
                status: 200,
                headers: {
                  'Content-Type': contentType,
                  'Cache-Control': 'public, max-age=31536000, immutable',
                },
              });
            }
          } catch {}
        }
      }
    }

    return await serveFallbackAvatar(req);
  } catch {
    return await serveFallbackAvatar(req);
  }
}
