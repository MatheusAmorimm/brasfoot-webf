import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createClient } from "@supabase/supabase-js";

const BUCKET_NAME = "game-assets";
const CACHE_CONTROL = "31536000";
const CONCURRENCY = 12;
const REF_DIRS = ["sons", "trofeus", "escudos", "camisas"];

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
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case ".png":
      return "image/png";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".webp":
      return "image/webp";
    case ".svg":
      return "image/svg+xml";
    case ".wav":
      return "audio/wav";
    case ".mp3":
      return "audio/mpeg";
    case ".gz":
      return "application/gzip";
    case ".json":
      return "application/json";
    default:
      return "application/octet-stream";
  }
}

function sanitizeStorageKey(key) {
  return key.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function collectFiles(rootDir, remotePrefix) {
  const results = [];
  if (!fs.existsSync(rootDir)) {
    console.warn(`[aviso] Pasta não encontrada, pulando: ${rootDir}`);
    return results;
  }

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else {
        const rel = path.relative(rootDir, fullPath).replace(/\\/g, "/");
        const rawRemotePath = `${remotePrefix}/${rel}`;
        const remotePath = sanitizeStorageKey(rawRemotePath);
        results.push({
          localPath: fullPath,
          remotePath,
          hadNonAscii: rawRemotePath !== remotePath,
          contentType: getContentType(fullPath),
        });
      }
    }
  }

  walk(rootDir);
  return results;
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
    return;
  }
  if (!existing.public) {
    const { error: updateErr } = await supabase.storage.updateBucket(BUCKET_NAME, {
      public: true,
    });
    if (updateErr) {
      throw new Error(`Falha ao tornar bucket '${BUCKET_NAME}' público: ${updateErr.message}`);
    }
    console.log(`Bucket '${BUCKET_NAME}' atualizado para público.`);
  } else {
    console.log(`Bucket público '${BUCKET_NAME}' já existe.`);
  }
}

function buildCatalogGzip() {
  const jsonPath = path.join(process.cwd(), "data", "generated", "catalog.json");
  const gzPath = path.join(process.cwd(), "data", "generated", "catalog.json.gz");

  if (!fs.existsSync(jsonPath)) {
    if (fs.existsSync(gzPath)) {
      console.log("Usando data/generated/catalog.json.gz existente.");
      return gzPath;
    }
    console.warn("[aviso] data/generated/catalog.json não encontrado. Pulando upload do catálogo.");
    return null;
  }

  const raw = fs.readFileSync(jsonPath);
  const compressed = zlib.gzipSync(raw, { level: 9 });
  fs.writeFileSync(gzPath, compressed);
  const rawMb = (raw.byteLength / (1024 * 1024)).toFixed(2);
  const gzMb = (compressed.byteLength / (1024 * 1024)).toFixed(2);
  console.log(`Catálogo compactado: ${rawMb} MB -> ${gzMb} MB (data/generated/catalog.json.gz)`);
  return gzPath;
}

async function uploadWithConcurrency(supabase, items) {
  let cursor = 0;
  let uploaded = 0;
  let failed = 0;
  const total = items.length;
  const failures = [];

  async function worker() {
    while (cursor < total) {
      const idx = cursor;
      cursor += 1;
      const item = items[idx];
      if (!item) continue;

      try {
        const fileBuffer = fs.readFileSync(item.localPath);
        const { error } = await supabase.storage
          .from(BUCKET_NAME)
          .upload(item.remotePath, fileBuffer, {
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
        const msg = err instanceof Error ? err.message : String(err);
        failures.push(`${item.remotePath}: ${msg}`);
      }

      const done = uploaded + failed;
      if (done === total || done % 200 === 0) {
        const pct = ((done / total) * 100).toFixed(1);
        console.log(`Progresso: ${done}/${total} (${pct}%) | OK: ${uploaded} | Falhas: ${failed}`);
      }
    }
  }

  const workers = Array.from({ length: Math.min(CONCURRENCY, Math.max(1, total)) }, () =>
    worker(),
  );
  await Promise.all(workers);

  return { uploaded, failed, failures };
}

async function main() {
  loadEnvLocal();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceKey) {
    console.error(
      "Erro: defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY antes de executar.\n" +
        "Exemplo PowerShell:\n" +
        '  $env:SUPABASE_SERVICE_ROLE_KEY="sua-chave-service-role"; yarn storage:upload',
    );
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  await ensurePublicBucket(supabase);

  const accentedOnly = process.argv.includes("--accented-only");
  const items = [];
  if (!accentedOnly) {
    const gzPath = buildCatalogGzip();
    if (gzPath) {
      items.push({
        localPath: gzPath,
        remotePath: "catalog.json.gz",
        hadNonAscii: false,
        contentType: "application/gzip",
      });
    }
  }

  const refBaseDir = path.join(process.cwd(), "public", "assets", "ref");
  for (const dirName of REF_DIRS) {
    const allDirItems = collectFiles(path.join(refBaseDir, dirName), dirName);
    const dirItems = accentedOnly
      ? allDirItems.filter((item) => item.hadNonAscii)
      : allDirItems;
    if (!accentedOnly || dirItems.length > 0) {
      console.log(
        `Encontrados ${dirItems.length} arquivo(s)${accentedOnly ? " com acento" : ""} em public/assets/ref/${dirName}`,
      );
    }
    items.push(...dirItems);
  }

  if (items.length === 0) {
    console.log("Nenhum arquivo para enviar.");
    return;
  }

  console.log(`Iniciando upload de ${items.length} arquivo(s) (concorrência ${CONCURRENCY})...`);
  const startedAt = Date.now();
  const { uploaded, failed, failures } = await uploadWithConcurrency(supabase, items);
  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);

  console.log(`\nConcluído em ${elapsedSec}s — Enviados: ${uploaded} | Falhas: ${failed}`);
  if (failed > 0) {
    console.error("Primeiras falhas:");
    for (const f of failures.slice(0, 10)) {
      console.error(`  - ${f}`);
    }
    process.exit(1);
  }

  const publicBase = `${supabaseUrl.replace(/\/+$/, "")}/storage/v1/object/public/${BUCKET_NAME}`;
  console.log(`\nConfigure na Vercel:\n  NEXT_PUBLIC_ASSETS_BASE_URL=${publicBase}`);
}

main().catch((err) => {
  console.error("Falha fatal:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});

