import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isValidUuid } from "@/domain/services/seeded-rng";
import {
  parseClubBanFile,
  parseCountryCfgFiles,
  parseStatePropertiesFile,
} from "@/infrastructure/parsers/brasfoot-reference-parser";

describe("Brasfoot Reference Parser", () => {
  const ref1Dir = path.join(process.cwd(), "_referencia");
  const ref2Dir = path.join(ref1Dir, "_referencias-2");
  const hasReferences = fs.existsSync(ref2Dir) && fs.existsSync(path.join(ref2Dir, "teams"));

  it.skipIf(!hasReferences)("parses all 44 national league .cfg files cleanly", () => {
    const leagues = parseCountryCfgFiles(path.join(ref2Dir, "conf_ligas_nacionais"));
    expect(leagues.length).toBeGreaterThanOrEqual(44);
    const countryCodes = new Set(leagues.map((l) => l.countryCode));
    expect(countryCodes.size).toBe(44);
    for (const l of leagues) {
      expect(isValidUuid(l.id)).toBe(true);
    }
  });

  it.skipIf(!hasReferences)("parses brasil-2026.properties state competitions", () => {
    const states = parseStatePropertiesFile(
      path.join(ref1Dir, "conf_estadual", "brasil-2026.properties"),
    );
    expect(states.length).toBeGreaterThan(0);
    expect(states.some((s) => s.stateCode === "SP" && s.name.includes("Paulist"))).toBe(true);
  });

  it.skipIf(!hasReferences)("parses real .ban clubs from _referencias-2 into UUID entities with 1-99 attributes", () => {
    const club = parseClubBanFile(path.join(ref2Dir, "teams", "palmeiras.ban"), "ref2");
    expect(club).not.toBeNull();
    expect(club?.source).toBe("ref2");
    expect(club?.name).toBe("Palmeiras");
    expect(club?.countryCode).toBe("BRA");
    expect(isValidUuid(club?.id ?? "")).toBe(true);
    expect((club?.players.length ?? 0)).toBeGreaterThan(15);
    for (const p of club?.players ?? []) {
      expect(isValidUuid(p.id)).toBe(true);
      expect(p.overall).toBeGreaterThanOrEqual(1);
      expect(p.overall).toBeLessThanOrEqual(99);
    }
  });
});

