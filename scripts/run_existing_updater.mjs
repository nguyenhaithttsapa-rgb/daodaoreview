import { spawn } from 'child_process';

process.on('uncaughtException', (err) => {
  console.log(`⚠️ [EXISTING UPDATER UNCAUGHT EXCEPTION]: ${err?.message || err}`);
});

process.on('unhandledRejection', (reason) => {
  console.log(`⚠️ [EXISTING UPDATER UNHANDLED REJECTION]: ${reason?.message || reason}`);
});

function runScriptOnce(scriptPath, args = []) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [scriptPath, ...args], {
      stdio: 'inherit',
      env: process.env,
    });
    child.on('exit', (code, signal) => {
      console.log(`[SUPERVISOR] ${scriptPath} kết thúc (Code: ${code}, Signal: ${signal}).`);
      resolve();
    });
    child.on('error', (err) => {
      console.error(`[SUPERVISOR] Lỗi khởi chạy ${scriptPath}: ${err.message}`);
      resolve();
    });
  });
}

async function loop() {
  console.log(`================================================================================`);
  console.log(`🛡️ [SUPERVISOR QUALITY MODE] SĂN PHIM VIP + BÁC SĨ VIDEO + PHỦ BÀI ADSENSE 65%`);
  console.log(`================================================================================\n`);

  let cycle = 0;
  while (true) {
    cycle++;
    console.log(`[SUPERVISOR #${cycle}] 🎯 [ƯU TIÊN #1] Quét tập mới cho 20 bộ phim VIP có tên thật (scripts/crawl_priority_watchlist.mjs)...`);
    await runScriptOnce('scripts/crawl_priority_watchlist.mjs');

    console.log(`[SUPERVISOR #${cycle}] 🩺 Tuần tra sức khỏe 60 video cũ (scripts/dead_video_doctor.mjs)...`);
    await runScriptOnce('scripts/dead_video_doctor.mjs', ['--batch=60']);

    console.log(`[SUPERVISOR #${cycle}] ✍️ Viết lô 12 bài phân tích chuyên sâu 550–750 từ nâng độ phủ lên 65% (scripts/backfill_adsense_articles.mjs)...`);
    await runScriptOnce('scripts/backfill_adsense_articles.mjs', ['--batch=12', '--target-pct=65']);

    // Giảm 67% tốc độ bơm URL mới từ kênh đại trà (chỉ chạy mỗi 3 chu kỳ 1 lần) để bảo vệ Crawl Budget & tập trung nâng chất lượng bài sâu
    if (cycle % 3 === 0) {
      console.log(`[SUPERVISOR #${cycle}] 🚀 Quét chọn lọc tập mới (scripts/crawl_new_episodes_existing.mjs)...`);
      await runScriptOnce('scripts/crawl_new_episodes_existing.mjs');
    } else {
      console.log(`[SUPERVISOR #${cycle}] 🛡️ Bỏ qua cào đại trà ở nhịp này để ưu tiên phủ bài sâu AdSense 65% & bảo vệ Crawl Budget.`);
    }

    console.log(`[SUPERVISOR #${cycle}] Tự động tiếp tục chu kỳ mới sau 10 giây...\n`);
    await new Promise((r) => setTimeout(r, 10000));
  }
}

loop();
