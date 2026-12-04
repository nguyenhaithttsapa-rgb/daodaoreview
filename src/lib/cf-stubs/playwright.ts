export const chromium = {
  launch: async () => {
    throw new Error('Playwright crawler is disabled on Cloudflare Workers. Run crawler scripts locally.');
  },
};
