import type { NewsHeadline } from "@/domain/entities/award";
import type { Club } from "@/domain/entities/club";
import type { Region } from "@/domain/entities/competition";
import type { Player } from "@/domain/entities/player";
import type { ScoutedValueRange, ScoutMission } from "@/domain/entities/scouting";
import { clamp, type SeededRng } from "@/domain/services/seeded-rng";

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function isPlayerKnown(
  player: Player,
  userClubId: string | null,
  scoutedIds: ReadonlySet<string>,
): boolean {
  return player.clubId === userClubId || scoutedIds.has(player.id);
}

/**
 * Returns exact value when player is scouted/owned; otherwise returns a deterministic
 * range of width 6-8 containing trueValue without revealing the exact midpoint.
 */
export function getScoutedRange(
  trueValue: number,
  playerId: string,
  known: boolean,
): ScoutedValueRange {
  if (known) {
    return { min: trueValue, max: trueValue, exact: trueValue };
  }
  const hash = stableHash(playerId);
  const width = 6 + (hash % 3); // 6, 7 or 8
  const offset = 1 + ((hash >>> 4) % (width - 1)); // keeps trueValue strictly inside range when possible
  const min = clamp(trueValue - offset, 1, 99 - width);
  const max = clamp(min + width, min, 99);
  return {
    min: Math.min(min, trueValue),
    max: Math.max(max, trueValue),
    exact: null,
  };
}

export function formatScoutedRange(range: ScoutedValueRange): string {
  if (range.exact !== null) return String(range.exact);
  return `${range.min}–${range.max}`;
}

export interface ProcessScoutMissionsResult {
  readonly missions: readonly ScoutMission[];
  readonly scoutedPlayerIds: readonly string[];
  readonly news: readonly NewsHeadline[];
}

export function processDueScoutMissions(
  currentDate: string,
  missions: readonly ScoutMission[],
  existingScoutedIds: readonly string[],
  regions: readonly Region[],
  clubs: readonly Club[],
  players: readonly Player[],
  rng: SeededRng,
): ProcessScoutMissionsResult {
  const scoutedSet = new Set(existingScoutedIds);
  const regionByCode = new Map(regions.map((r) => [r.countryCode, r]));
  const clubById = new Map(clubs.map((c) => [c.id, c]));
  const news: NewsHeadline[] = [];
  const nextMissions: ScoutMission[] = [];

  for (const mission of missions) {
    if (mission.status === "completed" || mission.endDate > currentDate) {
      nextMissions.push(mission);
      continue;
    }

    const region = regionByCode.get(mission.countryCode);
    const candidates = players.filter((p) => {
      if (p.clubId === mission.clubId || scoutedSet.has(p.id)) return false;
      if (mission.targetPosition !== "ALL" && p.primaryPosition !== mission.targetPosition) {
        return false;
      }
      if (!p.clubId || !region) return true;
      const club = clubById.get(p.clubId);
      return club?.regionId === region.id;
    });

    // Prioritize higher potential/overall targets with a touch of randomness
    const ranked = [...candidates]
      .sort((a, b) => b.potential + b.overall - (a.potential + a.overall))
      .slice(0, 30);

    const discovered: string[] = [];
    for (let i = 0; i < Math.min(12, ranked.length); i++) {
      const candidate = ranked[i];
      if (!candidate) continue;
      if (i < 6 || rng.chance(0.65)) {
        discovered.push(candidate.id);
        scoutedSet.add(candidate.id);
      }
    }

    nextMissions.push({
      ...mission,
      status: "completed",
      discoveredPlayerIds: discovered,
    });

    const userClub = clubById.get(mission.clubId);
    news.push({
      id: rng.uuid(),
      publishedDate: currentDate,
      category: "transfer",
      title: `Relatório de olheiros concluído (${region?.name ?? mission.countryCode})`,
      body: `${discovered.length} jogador(es) observado(s) tiveram atributos completos revelados para ${userClub?.name ?? "o clube"}.`,
      relatedClubId: mission.clubId,
    });
  }

  return {
    missions: nextMissions,
    scoutedPlayerIds: [...scoutedSet],
    news,
  };
}

