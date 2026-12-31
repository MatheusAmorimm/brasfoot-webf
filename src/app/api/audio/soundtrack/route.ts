import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const ALLOWED_EXTS = new Set([".mp3", ".ogg", ".wav", ".m4a"]);

function formatTrackTitle(filename: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, "");
  const cleaned = withoutExt
    .replace(/^\d+[\s._-]+/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || withoutExt;
}

export async function GET() {
  const musicDir = path.join(process.cwd(), "public", "assets", "music");
  try {
    if (!fs.existsSync(musicDir)) {
      return NextResponse.json({ tracks: [] });
    }
    const files = fs
      .readdirSync(musicDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && ALLOWED_EXTS.has(path.extname(entry.name).toLowerCase()))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b));

    const tracks = files.map((name) => ({
      id: name,
      title: formatTrackTitle(name),
      url: `/assets/music/${encodeURIComponent(name)}`,
    }));

    return NextResponse.json({ tracks }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[api/audio/soundtrack]", err);
    return NextResponse.json({ tracks: [] });
  }
}
