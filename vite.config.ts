import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { workersCacheCdnAdapter } from "@vinext/cloudflare/cache/workers-cache-cdn-adapter";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  publicDir: "public-cf",
  resolve: {
    alias: {
      "@/lib/cfEnv": path.resolve(__dirname, "src/lib/cfEnv.cf.ts"),
      playwright: path.resolve(__dirname, "src/lib/cf-stubs/playwright.ts"),
      [path.resolve(__dirname, "scripts/search_and_crawl.mjs")]: path.resolve(
        __dirname,
        "src/lib/cf-stubs/search_and_crawl.ts"
      ),
    },
  },
  plugins: [
    vinext({
      cache: { cdn: workersCacheCdnAdapter() },
    }),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
