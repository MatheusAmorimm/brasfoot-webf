import { describe, expect, it } from "vitest";
import { applyTransferOverrides } from "@/application/use-cases/apply-transfer-override.use-case";
import type { TransferOverride } from "@/domain/entities/save";

describe("Admin Base Overrides (Player Creation)", () => {
  it("injects a new player into the target club when createPlayer override is present", () => {
    const clubId = "11111111-1111-4111-8111-111111111111";
    const newPlayerId = "22222222-2222-4222-8222-222222222222";
    const override: TransferOverride = {
      id: "33333333-3333-4333-8333-333333333333",
      playerId: newPlayerId,
      playerName: "Estêvão Willian",
      fromClubId: null,
      toClubId: clubId,
      overrideType: "attribute_update",
      fee: 0,
      notes: "Adicionado pelo painel admin",
      effectiveDate: "2026-01-15",
      patch: {
        age: 18,
        overall: 80,
        potential: 92,
        createPlayer: {
          primaryPosition: "PD",
          nationalityCode: "BRA",
          preferredFoot: "left",
          playStyles: ["dribbler", "finesse_shot"],
          attributes: {
            kind: "outfield",
            pace: 88,
            shooting: 78,
            passing: 79,
            dribbling: 87,
            defending: 38,
            physical: 64,
          },
          clubName: "Palmeiras",
        },
      },
    };

    const result = applyTransferOverrides([], [override]);
    expect(result).toHaveLength(1);
    const created = result[0]!;
    expect(created.id).toBe(newPlayerId);
    expect(created.name).toBe("Estêvão Willian");
    expect(created.clubId).toBe(clubId);
    expect(created.primaryPosition).toBe("PD");
    expect(created.preferredFoot).toBe("left");
    expect(created.age).toBe(18);
    expect(created.potential).toBe(92);
    expect(created.playStyles).toEqual(["dribbler", "finesse_shot"]);
    expect(created.overall).toBeGreaterThanOrEqual(75);
  });

  it("supports creating a free-agent player when toClubId is null", () => {
    const newPlayerId = "44444444-4444-4444-8444-444444444444";
    const override: TransferOverride = {
      id: "55555555-5555-4555-8555-555555555555",
      playerId: newPlayerId,
      playerName: "Goleiro Sem Clube",
      fromClubId: null,
      toClubId: null,
      overrideType: "attribute_update",
      fee: 0,
      notes: null,
      effectiveDate: "2026-02-01",
      patch: {
        age: 25,
        potential: 80,
        createPlayer: {
          primaryPosition: "GOL",
          nationalityCode: "BRA",
          preferredFoot: "right",
          playStyles: ["penalty_saver"],
          attributes: {
            kind: "goalkeeper",
            diving: 78,
            handling: 76,
            kicking: 70,
            reflexes: 80,
            speed: 50,
            positioning: 77,
          },
          clubName: "Agente Livre",
        },
      },
    };

    const result = applyTransferOverrides([], [override]);
    expect(result).toHaveLength(1);
    expect(result[0]?.clubId).toBeNull();
    expect(result[0]?.primaryPosition).toBe("GOL");
    expect(result[0]?.attributes.kind).toBe("goalkeeper");
  });
});
