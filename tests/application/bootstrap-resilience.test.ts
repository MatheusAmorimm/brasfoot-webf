import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { describe, expect, it } from "vitest";
import { extractSaveSummary } from "@/application/dtos/save-summary.dto";
import { buildGameView } from "@/application/use-cases/build-game-view.use-case";
import { createSaveFromCatalog } from "@/application/use-cases/create-save.use-case";
import { runSeasonSanityCheck } from "@/domain/services/season-transition-service";
import { loadImportedCatalog } from "@/infrastructure/catalog/catalog-loader";
import { isGzipJsonEnvelope, jsonGzipResponse } from "@/infrastructure/http/json-response";
import {
  compressWorldState,
  decompressWorldState,
} from "@/infrastructure/repositories/supabase-save.repository";
import {
  decryptWithPassphrase,
  encryptWithPassphrase,
} from "@/infrastructure/security/crypto-e2e";

function rankClubs(
  clubs: ReturnType<typeof loadImportedCatalog>["clubs"],
  countryCode: string,
) {
  return clubs
    .filter((c) => c.countryCode === countryCode)
    .sort(
      (a, b) =>
        (b.rawStrength ?? 0) - (a.rawStrength ?? 0) ||
        (b.tierLevel ?? 0) - (a.tierLevel ?? 0) ||
        a.name.localeCompare(b.name, "pt-BR"),
    );
}

describe("Career bootstrap resilience & payload limits", () => {
  const catalogPath = path.join(process.cwd(), "data", "generated", "catalog.json");
  const hasCatalog = fs.existsSync(catalogPath);

  it.skipIf(!hasCatalog)(
    "allocates previously dropped BRA state clubs and extra-slot clubs with valid divisions and fixtures",
    () => {
      const catalog = loadImportedCatalog();
      const targetNames = ["Vilhena", "União de Palmas", "Taguatinga"];
      const clubsToTest = targetNames.map((name) => {
        const found = catalog.clubs.find(
          (c) => c.countryCode === "BRA" && c.name === name,
        );
        expect(found, `Clube ${name} deveria existir no catálogo`).toBeDefined();
        return found!;
      });

      const ingLowest = rankClubs(catalog.clubs, "ING").at(-1);
      const belLowest = rankClubs(catalog.clubs, "BEL").at(-1);
      expect(ingLowest).toBeDefined();
      expect(belLowest).toBeDefined();
      if (ingLowest) clubsToTest.push(ingLowest);
      if (belLowest) clubsToTest.push(belLowest);

      for (const club of clubsToTest) {
        const save = createSaveFromCatalog(catalog, {
          name: `Teste ${club.name}`,
          managerName: "Treinador QA",
          gameMode: "classic",
          userClubId: club.id,
          selectedCountryCodes: [club.countryCode],
          seed: 2027,
        });

        for (const region of save.world.regions) {
          const check = runSeasonSanityCheck(save.world, region.id);
          expect(check.ok, `${club.name} (${region.name}): ${check.errors.join("; ")}`).toBe(
            true,
          );
        }

        const clubInSave = save.world.clubs.find((c) => c.id === club.id);
        expect(clubInSave, `${club.name} deve existir no save`).toBeDefined();
        expect(
          Boolean(clubInSave?.leagueId || clubInSave?.stateLeagueId),
          `${club.name} deve ter divisão nacional ou estadual`,
        ).toBe(true);

        const scheduledFixtures = save.world.fixtures.filter(
          (f) => f.homeClubId === club.id || f.awayClubId === club.id,
        );
        expect(
          scheduledFixtures.length,
          `${club.name} deve ter partidas agendadas`,
        ).toBeGreaterThan(0);
      }
    },
  );

  it.skipIf(!hasCatalog)(
    "keeps realistic bootstrap jsonGzipResponse strictly below 4.1 MB (Vercel 4.5 MB limit) and round-trips cleanly",
    async () => {
      const catalog = loadImportedCatalog();
      const targetClubs = ["Manchester City", "Real Madrid"].map((name) => {
        const found = catalog.clubs.find((c) => c.name === name);
        expect(found, `Clube ${name} deveria existir no catálogo`).toBeDefined();
        return found!;
      });

      for (const club of targetClubs) {
        const save = createSaveFromCatalog(catalog, {
          name: `Realista ${club.name}`,
          managerName: "Treinador",
          gameMode: "realistic",
          userClubId: club.id,
          selectedCountryCodes: catalog.regions.map((r) => r.countryCode),
          seed: 123456,
        });
        const summary = extractSaveSummary(save);
        const view = buildGameView(save);
        const payload = {
          save,
          persistedToCloud: false,
          cloudSaveFailed: false,
          summary,
          view,
          unlockedAchievements: [],
        };

        const res = jsonGzipResponse(payload);
        const bodyText = await res.text();
        expect(
          bodyText.length,
          `${club.name} realistic bootstrap body = ${bodyText.length} bytes`,
        ).toBeLessThan(4_100_000);

        const envelope: unknown = JSON.parse(bodyText);
        expect(isGzipJsonEnvelope(envelope)).toBe(true);
        if (isGzipJsonEnvelope(envelope)) {
          const decoded = JSON.parse(
            zlib.gunzipSync(Buffer.from(envelope.data, "base64")).toString("utf8"),
          ) as { save: { userClubId: string; world: { players: unknown[] } } };
          expect(decoded.save.userClubId).toBe(club.id);
          expect(decoded.save.world.players.length).toBe(save.world.players.length);
        }
      }
    },
  );

  it.skipIf(!hasCatalog)(
    "compresses realistic world_state below 3.3 MB and round-trips cleanly",
    () => {
      const catalog = loadImportedCatalog();
      const club = catalog.clubs.find((c) => c.name === "Manchester City");
      expect(club).toBeDefined();
      if (!club) return;

      const save = createSaveFromCatalog(catalog, {
        name: "Compressão Realista",
        managerName: "Treinador",
        gameMode: "realistic",
        userClubId: club.id,
        selectedCountryCodes: catalog.regions.map((r) => r.countryCode),
        seed: 777,
      });

      const compressed = compressWorldState(save);
      expect(compressed.__gz).toBe("v1");
      expect(compressed.data.length).toBeLessThan(3_300_000);

      const restored = decompressWorldState(compressed);
      expect(restored).not.toBeNull();
      expect(restored?.clubs.some((c) => c.id === club.id)).toBe(true);
      expect(restored?.players.length).toBe(save.world.players.length);
    },
  );

  it("encrypts and decrypts a 1 MB payload using chunked base64", async () => {
    const chunk = "brasfoot-web-e2e-payload-0123456789abcdef\n";
    const plaintext = chunk.repeat(Math.ceil((1024 * 1024) / chunk.length)).slice(0, 1024 * 1024);
    const passphrase = "StrongPassword!2027";

    const envelope = await encryptWithPassphrase(plaintext, passphrase);
    expect(envelope.__e2e).toBe("aes-256-gcm-v1");

    const decrypted = await decryptWithPassphrase(envelope, passphrase);
    expect(decrypted.length).toBe(plaintext.length);
    expect(decrypted).toBe(plaintext);
  });
});

