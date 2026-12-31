import zlib from "node:zlib";
import { NextResponse } from "next/server";

export const GZIP_ENVELOPE_MARKER = "v1";
const GZIP_RESPONSE_THRESHOLD_BYTES = 256 * 1024;

export interface GzipJsonEnvelope {
  readonly __gz: "v1";
  readonly data: string;
}

export function isGzipJsonEnvelope(raw: unknown): raw is GzipJsonEnvelope {
  if (!raw || typeof raw !== "object") return false;
  const candidate = raw as Record<string, unknown>;
  return candidate.__gz === GZIP_ENVELOPE_MARKER && typeof candidate.data === "string";
}

/**
 * Returns plain `application/json` responses, wrapping large payloads (> 256 KB)
 * in a base64-gzip envelope `{ __gz: "v1", data }` instead of setting manual
 * `Content-Encoding: gzip` headers that can collide with Vercel/CDN compression.
 */
export function jsonGzipResponse(data: unknown, status = 200): Response {
  const json = JSON.stringify(data);
  const buf = Buffer.from(json, "utf8");

  if (buf.byteLength > GZIP_RESPONSE_THRESHOLD_BYTES) {
    const compressed = zlib.gzipSync(buf, { level: 4 });
    const envelope: GzipJsonEnvelope = {
      __gz: GZIP_ENVELOPE_MARKER,
      data: compressed.toString("base64"),
    };
    return NextResponse.json(envelope, {
      status,
      headers: {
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
