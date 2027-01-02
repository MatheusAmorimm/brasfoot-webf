import zlib from "node:zlib";
import { isGzipJsonEnvelope } from "@/infrastructure/http/json-response";

export const DEFAULT_MAX_DECOMPRESSED_BYTES = 64 * 1024 * 1024;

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

  const parsed: unknown = await req.json();
  if (isGzipJsonEnvelope(parsed)) {
    const compressedBuf = Buffer.from(parsed.data, "base64");
    const decompressed = zlib.gunzipSync(compressedBuf, {
      maxOutputLength: maxDecompressedBytes,
    });
    return JSON.parse(decompressed.toString("utf8"));
  }
  return parsed;
}
