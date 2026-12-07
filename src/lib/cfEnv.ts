export interface R2ObjectBodyLike {
  body: ReadableStream;
  size: number;
  text(): Promise<string>;
  json<T = unknown>(): Promise<T>;
  arrayBuffer(): Promise<ArrayBuffer>;
  httpMetadata?: { contentType?: string };
}

export interface R2Bucket {
  get(key: string): Promise<R2ObjectBodyLike | null>;
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView | string | ReadableStream,
    options?: { httpMetadata?: { contentType?: string; cacheControl?: string } }
  ): Promise<unknown>;
}

export interface WorkersAiBinding {
  run(model: string, inputs: Record<string, unknown>): Promise<unknown>;
}

export interface CloudflareRuntimeEnv {
  R2_BUCKET?: R2Bucket;
  ASSETS?: { fetch: (req: Request) => Promise<Response> };
  AI?: WorkersAiBinding;
}

/** Local Node.js fallback: returns empty bindings so local disk storage is used. */
export function getCloudflareEnv(): CloudflareRuntimeEnv {
  return {};
}
