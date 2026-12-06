export const chromium = {
  launch: async () => {
    throw new Error(
      'Bot cào trình duyệt Playwright không chạy trực tiếp trên Cloudflare Worker. Hãy dùng form "Nhập Hàng Loạt Link Phim" bên dưới hoặc chạy bot cào trên máy Windows (scripts/run_existing_updater.mjs).'
    );
  },
};
