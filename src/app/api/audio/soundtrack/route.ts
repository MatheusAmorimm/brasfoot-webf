import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import soundtrackManifest from "../../../../../data/soundtrack-manifest.json";

export const dynamic = "force-dynamic";

const ALLOWED_EXTS = new Set([".mp3", ".ogg", ".wav", ".m4a"]);

interface ManifestTrack {
  readonly id: string;
  readonly title: string;
  readonly storageKey: string;
}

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
    if (fs.existsSync(musicDir)) {
      const files = fs
        .readdirSync(musicDir, { withFileTypes: true })
        .filter(
          (entry) => entry.isFile() && ALLOWED_EXTS.has(path.extname(entry.name).toLowerCase()),
        )
        .map((entry) => entry.name)
        .sort((a, b) => a.localeCompare(b));

      if (files.length > 0) {
        const tracks = files.map((name) => ({
          id: name,
          title: formatTrackTitle(name),
          url: `/assets/music/${encodeURIComponent(name)}`,
        }));
        return NextResponse.json({ tracks }, { headers: { "Cache-Control": "no-store" } });
      }
    }

    const assetsBase = process.env.NEXT_PUBLIC_ASSETS_BASE_URL?.trim().replace(/\/+$/, "") || "";
    const manifestTracks = (soundtrackManifest.tracks ?? []) as readonly ManifestTrack[];
    const prefix = soundtrackManifest.bucketPrefix || "music";

    if (assetsBase && manifestTracks.length > 0) {
      const tracks = manifestTracks.map((t) => ({
        id: t.id,
        title: t.title,
        url: `${assetsBase}/${prefix}/${encodeURIComponent(t.storageKey)}`,
      }));
      return NextResponse.json({ tracks }, { headers: { "Cache-Control": "no-store" } });
    }

    return NextResponse.json({ tracks: [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[api/audio/soundtrack]", err);
    return NextResponse.json({ tracks: [] });
  }
}
