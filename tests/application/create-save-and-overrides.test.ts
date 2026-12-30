import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createSaveFromCatalog } from "@/application/use-cases/create-save.use-case";
import type { TransferOverride } from "@/domain/entities/save";
import { runSeasonSanityCheck } from "@/domain/services/season-transition-service";
import { loadImportedCatalog } from "@/infrastructure/catalog/catalog-loader";

describe("createSaveFromCatalog & TransferOverrides", () => {
  const catalogPath = path.join(process.cwd(), "data", "generated", "catalog.json");
  const hasCatalog = fs.existsSync(catalogPath);

  it.skipIf(!hasCatalog)("creates a classic save with selected countries only and passes sanity checks", () => {
    const catalog = loadImportedCatalog();
    const palmeiras = catalog.clubs.find(
      (c) => c.countryCode === "BRA" && c.name === "Palmeiras",
    );
    expect(palmeiras).toBeDefined();
    if (!palmeiras) return;

    const save = createSaveFromCatalog(catalog, {
      name: "Teste Clássico",
      gameMode: "classic",
      userClubId: palmeiras.id,
      selectedCountryCodes: ["BRA", "ING"],
      seed: 42,
    });

    expect([...save.activeCountryCodes].sort()).toEqual(["BRA", "ING"]);
    expect(save.world.leagues.some((l) => l.competitionType === "national_cup")).toBe(true);
    expect(save.world.leagues.some((l) => l.competitionType === "state_cup")).toBe(true);
    for (const region of save.world.regions) {
      const check = runSeasonSanityCheck(save.world, region.id);
      expect(check.ok, check.errors.join("; ")).toBe(true);
    }
  });

  it.skipIf(!hasCatalog)("creates a realistic save with all eligible countries under the hood and applies transfer overrides", () => {
    const catalog = loadImportedCatalog();
    const braClub = catalog.clubs.find((c) => c.countryCode === "BRA" && c.name === "Palmeiras");
    const otherClub = catalog.clubs.find((c) => c.countryCode === "ING" && c.reputation >= 80);
    expect(braClub).toBeDefined();
    expect(otherClub).toBeDefined();
    if (!braClub || !otherClub) return;

    const movedPlayer = braClub.players[0];
    expect(movedPlayer).toBeDefined();
    if (!movedPlayer) return;

    const override: TransferOverride = {
      id: "99999999-9999-4999-8999-999999999991",
      playerId: movedPlayer.id,
      playerName: movedPlayer.name,
      fromClubId: braClub.id,
      toClubId: otherClub.id,
      overrideType: "transfer",
      fee: 15_000_000,
      notes: "Transferência real de teste",
      effectiveDate: "2026-12-30",
    };

    const save = createSaveFromCatalog(
      catalog,
      {
        name: "Teste Realista Global",
        gameMode: "realistic",
        userClubId: braClub.id,
        selectedCountryCodes: [],
        seed: 99,
      },
      [override],
    );

    expect(save.activeCountryCodes.length).toBeGreaterThan(35);
    expect(save.world.leagues.some((l) => l.name === "Copa Libertadores")).toBe(true);
    expect(save.world.leagues.some((l) => l.name === "UEFA Champions League")).toBe(true);

    const playerAfter = save.world.players.find((p) => p.id === movedPlayer.id);
    expect(playerAfter?.clubId).toBe(otherClub.id);

    for (const region of save.world.regions) {
      const check = runSeasonSanityCheck(save.world, region.id);
      expect(check.ok, check.errors.join("; ")).toBe(true);
    }
  });
});
