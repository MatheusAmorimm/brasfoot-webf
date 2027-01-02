import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const BUCKET_NAME = "game-assets";
const MUSIC_PREFIX = "music";
const CACHE_CONTROL = "31536000";
const CONCURRENCY = 6;
const ALLOWED_EXTS = new Set([".mp3", ".ogg", ".wav", ".m4a"]);

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function getContentType(filePath) {
  switch (path.extname(filePath).toLowerCase()) {
    case ".mp3":
      return "audio/mpeg";
    case ".ogg":
      return "audio/ogg";
    case ".wav":
      return "audio/wav";
    case ".m4a":
      return "audio/mp4";
    case ".json":
      return "application/json";
    default:
      return "application/octet-stream";
  }
}

function formatTrackTitle(filename) {
  const withoutExt = filename.replace(/\.[^.]+$/, "");
  const cleaned = withoutExt
    .replace(/^\d+[\s._-]+/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || withoutExt;
}

function sanitizeMusicKey(filename, usedKeys) {
  const ext = path.extname(filename).toLowerCase();
  const base = filename
    .slice(0, -ext.length)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .toLowerCase();

  const stem = base || "track";
  let candidate = `${stem}${ext}`;
  let suffix = 2;
  while (usedKeys.has(candidate)) {
    candidate = `${stem}-${suffix}${ext}`;
    suffix += 1;
  }
  usedKeys.add(candidate);
  return candidate;
}

function buildTracksAndManifest() {
  const musicDir = path.join(process.cwd(), "public", "assets", "music");
  if (!fs.existsSync(musicDir)) {
    throw new Error(`Pasta não encontrada: ${musicDir}`);
  }

  const files = fs
    .readdirSync(musicDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && ALLOWED_EXTS.has(path.extname(entry.name).toLowerCase()))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  const usedKeys = new Set();
  const items = files.map((filename) => {
    const storageKey = sanitizeMusicKey(filename, usedKeys);
    const title = formatTrackTitle(filename);
    const localPath = path.join(musicDir, filename);
    return {
      localPath,
      filename,
      storageKey,
      remotePath: `${MUSIC_PREFIX}/${storageKey}`,
      title,
      contentType: getContentType(localPath),
    };
  });

  const manifest = {
    version: 1,
    bucketPrefix: MUSIC_PREFIX,
    tracks: items.map((item) => ({
      id: item.storageKey,
      title: item.title,
      storageKey: item.storageKey,
    })),
  };

  const manifestDir = path.join(process.cwd(), "data");
  fs.mkdirSync(manifestDir, { recursive: true });
  const manifestPath = path.join(manifestDir, "soundtrack-manifest.json");
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  return { items, manifest, manifestPath };
}

async function ensurePublicBucket(supabase) {
  const { data: buckets, error: listErr } = await supabase.storage.listBuckets();
  if (listErr) {
    throw new Error(`Falha ao listar buckets: ${listErr.message}`);
  }
  const existing = buckets.find((b) => b.name === BUCKET_NAME);
  if (!existing) {
    const { error: createErr } = await supabase.storage.createBucket(BUCKET_NAME, {
      public: true,
    });
    if (createErr) {
      throw new Error(`Falha ao criar bucket '${BUCKET_NAME}': ${createErr.message}`);
    }
    console.log(`Bucket público '${BUCKET_NAME}' criado com sucesso.`);
  } else if (!existing.public) {
    const { error: updateErr } = await supabase.storage.updateBucket(BUCKET_NAME, {
      public: true,
    });
    if (updateErr) {
      throw new Error(`Falha ao tornar bucket '${BUCKET_NAME}' público: ${updateErr.message}`);
    }
  }
}

async function uploadTracks(supabase, items, skipExisting) {
  let existingKeys = new Set();
  if (skipExisting) {
    const { data } = await supabase.storage.from(BUCKET_NAME).list(MUSIC_PREFIX, { limit: 1000 });
    if (Array.isArray(data)) {
      existingKeys = new Set(data.map((entry) => entry.name));
    }
  }

  let cursor = 0;
  let uploaded = 0;
  let skipped = 0;
  let failed = 0;
  const failures = [];
  const total = items.length;

  async function worker() {
    while (cursor < total) {
      const idx = cursor;
      cursor += 1;
      const item = items[idx];
      if (!item) continue;

      if (skipExisting && existingKeys.has(item.storageKey)) {
        skipped += 1;
        continue;
      }

      try {
        const buffer = fs.readFileSync(item.localPath);
        const { error } = await supabase.storage
          .from(BUCKET_NAME)
          .upload(item.remotePath, buffer, {
            contentType: item.contentType,
            cacheControl: CACHE_CONTROL,
            upsert: true,
          });
        if (error) {
          failed += 1;
          failures.push(`${item.remotePath}: ${error.message}`);
        } else {
          uploaded += 1;
        }
      } catch (err) {
        failed += 1;
        failures.push(`${item.remotePath}: ${err instanceof Error ? err.message : String(err)}`);
      }

      const done = uploaded + skipped + failed;
      if (done === total || done % 10 === 0) {
        console.log(`Progresso: ${done}/${total} | OK: ${uploaded} | Puladas: ${skipped} | Falhas: ${failed}`);
      }
    }
  }

  const workers = Array.from({ length: Math.min(CONCURRENCY, Math.max(1, total)) }, () =>
    worker(),
  );
  await Promise.all(workers);

  return { uploaded, skipped, failed, failures };
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const manifestOnly = args.has("--manifest-only");
  const skipExisting = args.has("--skip-existing");

  const { items, manifestPath } = buildTracksAndManifest();
  console.log(`Manifesto gerado: ${manifestPath} (${items.length} faixas)`);

  if (manifestOnly) {
    return;
  }

  loadEnvLocal();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceKey) {
    console.error(
      [
        "Faltam variáveis de ambiente para enviar ao bucket Supabase:",
        "  $env:NEXT_PUBLIC_SUPABASE_URL='https://SEU-PROJETO.supabase.co'",
        "  $env:SUPABASE_SERVICE_ROLE_KEY='SUA_SERVICE_ROLE_KEY'",
        "  yarn storage:upload-music",
      ].join("\n"),
    );
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  await ensurePublicBucket(supabase);
  const result = await uploadTracks(supabase, items, skipExisting);

  const manifestBuf = fs.readFileSync(manifestPath);
  const { error: manErr } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(`${MUSIC_PREFIX}/manifest.json`, manifestBuf, {
      contentType: "application/json",
      cacheControl: "3600",
      upsert: true,
    });
  if (manErr) {
    console.error(`Falha ao subir manifest.json: ${manErr.message}`);
  } else {
    console.log("Manifesto enviado para game-assets/music/manifest.json");
  }

  console.log(
    `Concluído: ${result.uploaded} enviadas, ${result.skipped} puladas, ${result.failed} falhas.`,
  );
  if (result.failures.length > 0) {
    console.error("Primeiras falhas:");
    for (const f of result.failures.slice(0, 10)) {
      console.error(`  - ${f}`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Erro fatal:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});

