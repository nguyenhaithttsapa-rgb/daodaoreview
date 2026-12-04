import { env } from 'cloudflare:workers';
import type { CloudflareRuntimeEnv, R2Bucket, R2ObjectBodyLike } from './cfEnv';

export type { CloudflareRuntimeEnv, R2Bucket, R2ObjectBodyLike };

/** Returns live Cloudflare Workers bindings (R2_BUCKET, ASSETS). */
export function getCloudflareEnv(): CloudflareRuntimeEnv {
  return (env || {}) as CloudflareRuntimeEnv;
}
