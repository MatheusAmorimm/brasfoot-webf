import fs from "node:fs";
import path from "node:path";
import { importBrasfootCatalog } from "@/infrastructure/parsers/brasfoot-reference-parser";

function copyDirIfExists(src: string, dest: string): number {
  if (!fs.existsSync(src)) return 0;
  fs.mkdirSync(dest, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      count += copyDirIfExists(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
      count += 1;
    }
  }
  return count;
}

function main(): void {
  const root = process.cwd();
  const ref1Dir = path.join(root, "_referencia");
  const ref2Dir = path.join(ref1Dir, "_referencias-2");

  console.log("Importando catálogo Brasfoot (prioridade: _referencias-2)...");
  const catalog = importBrasfootCatalog({ ref2Dir, ref1Dir });

  const outDir = path.join(root, "data", "generated");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "catalog.json");
  fs.writeFileSync(outPath, JSON.stringify(catalog), "utf8");

  const assetDest = path.join(root, "public", "assets", "ref");
  const copiedEscudos = copyDirIfExists(
    path.join(ref2Dir, "teams", "escudos"),
    path.join(assetDest, "escudos"),
  );
  const copiedCamisas = copyDirIfExists(
    path.join(ref2Dir, "teams", "camisas"),
    path.join(assetDest, "camisas"),
  );
  const copiedTrofeus = copyDirIfExists(
    path.join(ref2Dir, "trofeus"),
    path.join(assetDest, "trofeus"),
  );
  const copiedSons = copyDirIfExists(
    path.join(ref2Dir, "sons"),
    path.join(assetDest, "sons"),
  );
  const copiedImg = copyDirIfExists(
    path.join(ref2Dir, "img"),
    path.join(assetDest, "img"),
  );

  console.log("Importação concluída:", catalog.stats);
  console.log(
    `Assets sincronizados (gitignored): escudos=${copiedEscudos}, camisas=${copiedCamisas}, trofeus=${copiedTrofeus}, sons=${copiedSons}, img=${copiedImg}`,
  );
  console.log(`Catálogo salvo em: ${outPath}`);
}

main();

