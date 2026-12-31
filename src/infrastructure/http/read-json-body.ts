import zlib from "node:zlib";

export const DEFAULT_MAX_DECOMPRESSED_BYTES = 25 * 1024 * 1024;

export async function readJsonBody(
  req: Request,
  maxDecompressedBytes = DEFAULT_MAX_DECOMPRESSED_BYTES,
): Promise<unknown> {
  const encoding = req.headers.get("content-encoding")?.toLowerCase() ?? "";
  if (encoding.includes("gzip")) {
    const rawBuffer = Buffer.from(await req.arrayBuffer());
    const decompressed = zlib.gunzipSync(rawBuffer, {
      maxOutputLength: maxDecompressedBytes,
    });
    return JSON.parse(decompressed.toString("utf8"));
  }
  return req.json();
}

