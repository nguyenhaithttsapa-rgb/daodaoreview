import { bindings, defineConfig, defineWorker } from "cf/config";
import { createWorkersCacheConfig } from "@vinext/cloudflare/cache/config";

const cache = await createWorkersCacheConfig();

export default defineConfig({
  accountId: "48777b1a8744f7681cd7e137985d181e",
  worker: defineWorker({
    ...cache,
    name: "daodaoreview-web",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-04",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ...cache.env,
      ASSETS: bindings.assets(),
      R2_BUCKET: bindings.r2({ name: "daodaoreview" }),
      AI: bindings.ai(),
    },
  }),
});
