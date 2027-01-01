import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createSaveFromCatalog } from "@/application/use-cases/create-save.use-case";
import { repairStadiumPitch, scheduleStadiumEvent } from "@/application/use-cases/schedule-stadium-event.use-case";
import { generateSponsorOffersBySlot, STADIUM_EVENT_PRESETS } from "@/domain/services/realistic-offers-service";
import { runSeasonSanityCheck } from "@/domain/services/season-transition-service";
import { loadImportedCatalog } from "@/infrastructure/catalog/catalog-loader";

describe("Exact Reference Rules (_referencias-2) & Juventus-SP", () => {
  const catalogPath = path.join(process.cwd(), "data", "generated", "catalog.json");
  const hasCatalog = fs.existsSync(catalogPath);

  it.skipIf(!hasCatalog)("places Juventus-SP in Paulistão A2 with no national division (leagueId: null)", () => {
    const catalog = loadImportedCatalog();
    const juv = catalog.clubs.find((c) => c.assetKey === "juventussp_bra");
    expect(juv).toBeDefined();
    expect(juv?.stateCode).toBe("SP");
    if (!juv) return;

    const save = createSaveFromCatalog(catalog, {
      name: "Carreira Moleque Travesso",
      gameMode: "realistic",
      userClubId: juv.id,
      selectedCountryCodes: ["BRA"],
      baseYear: 2026,
      seed: 2026,
    });

    const juvInSave = save.world.clubs.find((c) => c.id === juv.id);
    expect(juvInSave).toBeDefined();
    expect(juvInSave?.leagueId).toBeNull();

    const stateLeague = save.world.leagues.find((l) => l.id === juvInSave?.stateLeagueId);
    expect(stateLeague?.name).toBe("Paulistão A2");
    expect(stateLeague?.clubCount).toBe(16);

    // Exact BRA.cfg national pyramid
    const braRegion = save.world.regions.find((r) => r.countryCode === "BRA");
    const braDivs = save.world.leagues
      .filter((l) => l.regionId === braRegion?.id && l.competitionType === "league")
      .sort((a, b) => a.division - b.division);
    expect(braDivs.map((d) => d.clubCount)).toEqual([20, 20, 20, 96]);

    // Exact SP state pyramid from brasil-2026.properties
    const spTiers = save.world.leagues
      .filter((l) => l.competitionType === "state_cup" && l.stateCode === "SP")
      .sort((a, b) => (a.tier ?? 1) - (b.tier ?? 1));
    expect(spTiers.map((s) => s.name)).toEqual([
      "Paulistão A1",
      "Paulistão A2",
      "Paulistão A3",
      "Paulistão A4",
    ]);
    expect(spTiers.map((s) => s.clubCount)).toEqual([16, 16, 16, 16]);

    // Sanity check passes on every region
    for (const region of save.world.regions) {
      const check = runSeasonSanityCheck(save.world, region.id);
      expect(check.ok, check.errors.join("; ")).toBe(true);
    }

    // Multiple competing sponsor offers per slot & stadium pitch repair
    const sponsorGroups = generateSponsorOffersBySlot(juvInSave!, save.currentDate);
    expect(sponsorGroups.length).toBe(5);
    expect(sponsorGroups.every((g) => g.offers.length === 3)).toBe(true);

    const preset = STADIUM_EVENT_PRESETS[0]!;
    const evRes = scheduleStadiumEvent(save, {
      clubId: juvInSave!.id,
      eventName: preset.name,
      eventType: preset.eventType,
      eventDate: "2026-03-22",
      revenueMultiplier: preset.revenueMultiplier,
      pitchWear: preset.pitchWear,
    });
    expect(evRes.ok).toBe(true);

    const damaged = {
      ...save,
      world: {
        ...save.world,
        clubs: save.world.clubs.map((c) =>
          c.id === juvInSave!.id ? { ...c, pitchCondition: 55 } : c,
        ),
      },
    };
    const repaired = repairStadiumPitch(damaged, juvInSave!.id);
    expect(repaired.ok).toBe(true);
    expect(
      repaired.save.world.clubs.find((c) => c.id === juvInSave!.id)?.pitchCondition,
    ).toBe(80);
  });
});

