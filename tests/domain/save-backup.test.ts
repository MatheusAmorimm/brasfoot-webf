import { describe, expect, it } from "vitest";
import type { GameSave } from "@/domain/entities/save";
import { parseSaveBackup, serializeSaveBackup } from "@/domain/services/save-backup";

function makeMinimalSave(): GameSave {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Carreira Backup",
    gameMode: "classic",
    currentDate: "2026-03-10",
    userClubId: null,
    boardConfidence: 75,
    activeCountryCodes: ["BRA"],
    rngState: 123,
    snapshotVersion: 1,
    world: {
      regions: [],
      leagues: [],
      seasons: [],
      clubs: [],
      players: [],
      playerHistory: [],
      contracts: [],
      sponsorships: [],
      loans: [],
      stadiumEvents: [],
      fixtures: [],
      matchLogs: [],
      awards: [],
      news: [],
    },
  };
}

describe("save-backup", () => {
  it("round-trips a valid GameSave backup", () => {
    const original = makeMinimalSave();
    const json = serializeSaveBackup(original);
    const parsed = parseSaveBackup(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.save.id).toBe(original.id);
      expect(parsed.save.name).toBe("Carreira Backup");
      expect(parsed.save.gameMode).toBe("classic");
    }
  });

  it("rejects invalid JSON and malformed envelopes", () => {
    expect(parseSaveBackup("{not-json").ok).toBe(false);
    expect(parseSaveBackup(JSON.stringify({ format: "wrong", version: 1 })).ok).toBe(false);
    expect(
      parseSaveBackup(
        JSON.stringify({
          format: "brasfoot-web-save",
          version: 1,
          exportedAt: "2026-03-10T00:00:00.000Z",
          save: { id: "x" },
        }),
      ).ok,
    ).toBe(false);
  });
});

