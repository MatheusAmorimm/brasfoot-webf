import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const errors = [];

function walkFiles(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === ".git") {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

function rel(file) {
  return path.relative(ROOT, file).replace(/\\/g, "/");
}

// 1. Scan source files for dangerous sinks, leaked secrets, or unsafe auth checks
const srcFiles = walkFiles(path.join(ROOT, "src"), [".ts", ".tsx", ".js", ".mjs"]);
const forbiddenSrcPatterns = [
  { re: /dangerouslySetInnerHTML/, label: "dangerouslySetInnerHTML detected" },
  { re: /\beval\s*\(/, label: "eval() detected" },
  { re: /\bnew\s+Function\s*\(/, label: "new Function() detected" },
  { re: /\.innerHTML\s*=/, label: "innerHTML assignment detected" },
  { re: /service_role\s*[:=]/i, label: "Hardcoded service_role key detected" },
  { re: /sb_secret_[A-Za-z0-9_-]{10,}/, label: "Hardcoded secret key detected" },
  { re: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/, label: "Private key material detected" },
  { re: /user_metadata\s*\./, label: "user_metadata used in source code" },
];

for (const file of srcFiles) {
  const content = fs.readFileSync(file, "utf8");
  for (const rule of forbiddenSrcPatterns) {
    if (rule.re.test(content)) {
      errors.push(`[SRC] ${rel(file)}: ${rule.label}`);
    }
  }
}

// 2. Validate SQL migrations against Supabase RLS security rules
const migrationsDir = path.join(ROOT, "supabase", "migrations");
const sqlFiles = walkFiles(migrationsDir, [".sql"]);
const createdTables = new Set();
const rlsEnabledTables = new Set();

for (const file of sqlFiles) {
  const content = fs.readFileSync(file, "utf8");
  const stripped = content.replace(/--.*$/gm, "");

  if (/\bauth\.role\s*\(/i.test(stripped)) {
    errors.push(`[SQL] ${rel(file)}: deprecated auth.role() found`);
  }
  if (/\bsecurity\s+definer\b/i.test(stripped)) {
    const definerCount = (stripped.match(/\bsecurity\s+definer\b/gi) ?? []).length;
    const lockedSearchPathCount = (stripped.match(/\bset\s+search_path\s*=\s*''/gi) ?? []).length;
    if (lockedSearchPathCount < definerCount) {
      errors.push(
        `[SQL] ${rel(file)}: SECURITY DEFINER without matching SET search_path = '' (${lockedSearchPathCount}/${definerCount})`,
      );
    }
    if (!/\brevoke\b[\s\S]{0,120}\bfrom\s+public\b/i.test(stripped)) {
      errors.push(
        `[SQL] ${rel(file)}: SECURITY DEFINER migration must explicitly revoke privileges from PUBLIC`,
      );
    }
  }
  if (/\buser_metadata\b/i.test(stripped)) {
    errors.push(`[SQL] ${rel(file)}: user_metadata referenced in SQL policy/migration`);
  }

  for (const m of stripped.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:(?:public|private)\.)?(\w+)/gi)) {
    createdTables.add(m[1].toLowerCase());
  }
  for (const m of stripped.matchAll(/alter\s+table\s+(?:(?:public|private)\.)?(\w+)\s+enable\s+row\s+level\s+security/gi)) {
    rlsEnabledTables.add(m[1].toLowerCase());
  }
  // Handle dynamic loop `owned_tables text[] := array[...]`
  const arrayMatch = stripped.match(/owned_tables\s+text\[\]\s*:=\s*array\[([\s\S]*?)\]/i);
  if (arrayMatch) {
    for (const item of arrayMatch[1].matchAll(/'(\w+)'/g)) {
      rlsEnabledTables.add(item[1].toLowerCase());
    }
  }
}

for (const table of createdTables) {
  if (!rlsEnabledTables.has(table)) {
    errors.push(`[SQL] Table public.${table} does not have RLS enabled in migrations`);
  }
}

// 3. Enforce Clean Architecture layer boundaries (backend vs frontend separation)
const domainFiles = walkFiles(path.join(ROOT, "src", "domain"), [".ts", ".tsx"]);
const forbiddenDomainImports = [
  /from\s+["']react["']/,
  /from\s+["']next(\/|["'])/,
  /from\s+["']zustand["']/,
  /from\s+["']@supabase\//,
  /from\s+["']@\/application\//,
  /from\s+["']@\/infrastructure\//,
  /from\s+["']@\/presentation\//,
];
for (const file of domainFiles) {
  const content = fs.readFileSync(file, "utf8");
  for (const re of forbiddenDomainImports) {
    if (re.test(content)) {
      errors.push(`[ARCH] ${rel(file)}: domain layer must not import outer layer (${re})`);
    }
  }
}

const presentationFiles = walkFiles(path.join(ROOT, "src", "presentation"), [".ts", ".tsx"]);
const forbiddenPresentationImports = [
  /from\s+["']@\/domain\/services\//,
  /from\s+["']@\/application\/use-cases\//,
  /from\s+["']@\/infrastructure\/catalog\//,
  /from\s+["']@\/infrastructure\/supabase\/client["']/,
  /from\s+["']@\/infrastructure\/repositories\/supabase-/,
  /from\s+["']@supabase\/supabase-js["']/,
];
for (const file of presentationFiles) {
  const content = fs.readFileSync(file, "utf8");
  for (const re of forbiddenPresentationImports) {
    if (re.test(content)) {
      errors.push(`[ARCH] ${rel(file)}: presentation layer must not run backend logic (${re})`);
    }
  }
}

// 4. Ensure .env files (except .env.example) are ignored and not committed
const gitignore = fs.existsSync(path.join(ROOT, ".gitignore"))
  ? fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8")
  : "";
if (!gitignore.includes(".env*.local") || !gitignore.includes(".env")) {
  errors.push("[CONFIG] .gitignore is missing .env protection rules");
}

if (errors.length > 0) {
  console.error("Security audit FAILED:");
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(
  `Security audit PASSED (${srcFiles.length} source files, ${sqlFiles.length} migrations, ${createdTables.size} tables verified).`,
);

