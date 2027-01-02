import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createSaveFromCatalog } from "@/application/use-cases/create-save.use-case";
import { repairStadiumPitch, scheduleStadiumEvent } from "@/application/use-cases/schedule-stadium-event.use-case";
import { generateSponsorOffersBySlot, STADIUM_EVENT_PRESETS } from "@/domain/services/realistic-offers-service";
import { runSeasonSanityCheck } from "@/domain/services/season-transition-service";
import { loadImportedCatalog } from "@/infrastructure/catalog/catalog-loader";

describe("Season 2027 Official Rules & Juventus-SP in Paulistão A1", () => {
  const catalogPath = path.join(process.cwd(), "data", "generated", "catalog.json");
  const hasCatalog = fs.existsSync(catalogPath);

  it.skipIf(!hasCatalog)("places Juventus-SP in Paulistão A1 (2027) with Thiago Carvalho, 2027 signings, and accurate Série A 2027", () => {
    const catalog = loadImportedCatalog();
    const juv = catalog.clubs.find((c) => c.assetKey === "juventussp_bra");
    expect(juv).toBeDefined();
    expect(juv?.stateCode).toBe("SP");
    expect(juv?.coachName).toBe("Thiago Carvalho");
    if (!juv) return;

    const save = createSaveFromCatalog(catalog, {
      name: "Carreira Moleque Travesso 2027",
      managerName: "Thiago Carvalho",
      gameMode: "realistic",
      userClubId: juv.id,
      selectedCountryCodes: ["BRA"],
      baseYear: 2027,
      seed: 2027,
    });

    expect(save.currentDate).toBe("2027-01-01");

    const juvInSave = save.world.clubs.find((c) => c.id === juv.id);
    expect(juvInSave).toBeDefined();
    expect(juvInSave?.leagueId).toBeNull();
    expect(juvInSave?.coachName).toBe("Thiago Carvalho");
    expect(juvInSave?.stadiumName).toBe("Estádio Conde Rodolfo Crespi (Arena Javari)");
    expect(juvInSave?.stadiumCapacity).toBe(3800);

    const stateLeague = save.world.leagues.find((l) => l.id === juvInSave?.stateLeagueId);
    expect(stateLeague?.name).toBe("Paulistão A1");
    expect(stateLeague?.clubCount).toBe(16);
    expect(stateLeague?.qualifyCount).toBe(8);

    // 2027 signing present and confirmed departure removed
    const juvPlayers = save.world.players.filter((p) => p.clubId === juv.id && !p.isYouth);
    expect(juvPlayers.some((p) => p.name === "Juan Zuluaga")).toBe(true);
    expect(juvPlayers.some((p) => p.name === "Romário")).toBe(false);

    // 6 initial youth academy prospects (3 Sub-17 + 3 Sub-20)
    const juvYouth = save.world.players.filter((p) => p.clubId === juv.id && p.isYouth);
    expect(juvYouth.length).toBe(6);
    expect(juvYouth.filter((p) => p.age <= 17).length).toBe(3);
    expect(juvYouth.filter((p) => p.age >= 18).length).toBe(3);

    // Ponte Preta & Velo Clube relegated to Paulistão A2
    const spA2 = save.world.leagues.find(
      (l) => l.competitionType === "state_cup" && l.stateCode === "SP" && l.name === "Paulistão A2",
    );
    expect(spA2).toBeDefined();
    const ponte = save.world.clubs.find((c) => c.assetKey === "pontepreta_bra");
    const velo = save.world.clubs.find((c) => c.assetKey === "veloclubesp_bra");
    expect(ponte?.stateLeagueId).toBe(spA2?.id);
    expect(velo?.stateLeagueId).toBe(spA2?.id);

    // Exact BRA.cfg national pyramid
    const braRegion = save.world.regions.find((r) => r.countryCode === "BRA");
    const braDivs = save.world.leagues
      .filter((l) => l.regionId === braRegion?.id && l.competitionType === "league")
      .sort((a, b) => a.division - b.division);
    expect(braDivs.map((d) => d.clubCount)).toEqual([20, 20, 20, 96]);

    // Brasileirão Série A 2027 promoted & relegated clubs verified
    const serieA = braDivs[0]!;
    const serieAClubNames = new Set(
      save.world.clubs.filter((c) => c.leagueId === serieA.id).map((c) => c.assetKey),
    );
    expect(serieAClubNames.has("novorinzontino_sp")).toBe(true);
    const novorizontino = save.world.clubs.find((c) => c.assetKey === "novorinzontino_sp");
    expect(novorizontino?.name).toBe("Fúria Novorizontino");
    expect(serieAClubNames.has("juventude")).toBe(true);
    expect(serieAClubNames.has("vilago")).toBe(true);
    expect(serieAClubNames.has("fortaleza")).toBe(true);
    expect(serieAClubNames.has("botafogorj_bra")).toBe(false);
    expect(serieAClubNames.has("internacional_bra")).toBe(false);
    expect(serieAClubNames.has("remo")).toBe(false);
    expect(serieAClubNames.has("chapecoense_bra")).toBe(false);

    // Exact SP state pyramid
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
      eventDate: "2027-03-22",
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
