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
  console.log(`🛡️ [SUPERVISOR] CÀO TẬP MỚI + BÁC SĨ VIDEO CŨ + PHỦ BÀI ADSENSE 45% (4 TẦNG)`);
  console.log(`================================================================================\n`);

  while (true) {
    console.log(`[SUPERVISOR] 🩺 Đang tuần tra sức khỏe 60 video cũ (scripts/dead_video_doctor.mjs)...`);
    await runScriptOnce('scripts/dead_video_doctor.mjs', ['--batch=60']);

    console.log(`[SUPERVISOR] ✍️ Đang viết nhỏ giọt lô 6 bài phân tích chuyên sâu 550–750 từ (scripts/backfill_adsense_articles.mjs)...`);
    await runScriptOnce('scripts/backfill_adsense_articles.mjs', ['--batch=6', '--target-pct=45']);

    console.log(`[SUPERVISOR] 🚀 Đang chạy tiến trình cào tập mới (scripts/crawl_new_episodes_existing.mjs)...`);
    await runScriptOnce('scripts/crawl_new_episodes_existing.mjs');

    console.log(`[SUPERVISOR] Tự động tiếp tục chu kỳ mới sau 5 giây...\n`);
    await new Promise((r) => setTimeout(r, 5000));
  }
}

loop();
