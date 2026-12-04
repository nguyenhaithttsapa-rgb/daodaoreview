import fs from 'fs';
import path from 'path';

const publicDir = path.resolve('public');
const cfPublicDir = path.resolve('public-cf');

if (!fs.existsSync(cfPublicDir)) {
  fs.mkdirSync(cfPublicDir, { recursive: true });
}

for (const entry of fs.readdirSync(publicDir, { withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const src = path.join(publicDir, entry.name);
  const dest = path.join(cfPublicDir, entry.name);
  fs.copyFileSync(src, dest);
}

console.log('✅ Prepared lightweight public-cf/ static assets (excluded public/thumbnails/).');
