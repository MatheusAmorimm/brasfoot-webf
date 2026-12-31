import zlib from "node:zlib";
import { NextResponse } from "next/server";

const GZIP_RESPONSE_THRESHOLD_BYTES = 64 * 1024;

export function jsonGzipResponse(data: unknown, status = 200): Response {
  const json = JSON.stringify(data);
  const buf = Buffer.from(json, "utf8");

  if (buf.byteLength > GZIP_RESPONSE_THRESHOLD_BYTES) {
    const compressed = zlib.gzipSync(buf, { level: 6 });
    return new Response(compressed, {
      status,
      headers: {
        "Content-Type": "application/json",
        "Content-Encoding": "gzip",
        "Cache-Control": "no-store, max-age=0",
      },
    });
  }

  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

