import type {
  ClubTacticsCommand,
  ClubTacticsResultDto,
  SquadLineupViewDto,
} from "@/application/dtos/game-view.dto";
import type { Club } from "@/domain/entities/club";
import type { Player } from "@/domain/entities/player";
import { calculateTeamChemistry } from "@/domain/services/chemistry-calculator";
import {
  arrangeStartersForFormation,
  autoPickBestLineup,
  resolveSquadLineup,
} from "@/domain/services/lineup-service";

export type { ClubTacticsCommand, ClubTacticsResultDto };

export function updateClubTactics(params: {
  readonly club: Club;
  readonly squad: readonly Player[];
  readonly currentDate: string;
  readonly command: ClubTacticsCommand;
}): ClubTacticsResultDto {
  const { club, currentDate, command } = params;
  const seniorSquad = params.squad.filter((p) => p.clubId === club.id && !p.isYouth);
  const playerById = new Map(seniorSquad.map((p) => [p.id, p]));

  let nextTactics: Club["tactics"] = club.tactics;
  let toast = "Tática atualizada.";

  if (command.type === "update_tactics") {
    const sameStarterSet =
      command.starterIds.length === club.tactics.starterIds.length &&
      command.starterIds.every((id) => club.tactics.starterIds.includes(id));
    const formationChanged = command.formation !== club.tactics.formation;

    let nextStarterIds: readonly string[] = command.starterIds;
    let slotOrdered = command.starterIds.length === 11;

    if (formationChanged && sameStarterSet) {
      const preferred = command.starterIds
        .map((id) => playerById.get(id))
        .filter((p): p is Player => p !== undefined);
      nextStarterIds = arrangeStartersForFormation(
        preferred,
        seniorSquad,
        command.formation,
      ).map((p) => p.id);
      slotOrdered = nextStarterIds.length === 11;
    }

    nextTactics = {
      ...club.tactics,
      formation: command.formation,
      mentality: command.mentality,
      markingStyle: command.markingStyle ?? club.tactics.markingStyle,
      attackFocus: command.attackFocus ?? club.tactics.attackFocus,
      starterIds: nextStarterIds,
      slotOrdered,
    };
    toast = `Tática atualizada (${command.formation}).`;
  } else if (command.type === "update_roles") {
    nextTactics = {
      ...club.tactics,
      captainId: command.captainId,
      freeKickTakerId: command.freeKickTakerId,
      cornerTakerId: command.cornerTakerId,
    };
    toast = "Funções em campo atualizadas!";
  } else {
    const nextFormation = command.formation ?? club.tactics.formation;
    const starterIds = autoPickBestLineup(seniorSquad, nextFormation, currentDate);
    nextTactics = {
      ...club.tactics,
      formation: nextFormation,
      starterIds,
      slotOrdered: starterIds.length === 11,
    };
    toast = `Melhor XI escalado automaticamente (${nextFormation}).`;
  }

  const nextClub: Club = { ...club, tactics: nextTactics };
  const starterSet = new Set(nextClub.tactics.starterIds);
  const starters = seniorSquad.filter((p) => starterSet.has(p.id));
  const chemistry = calculateTeamChemistry(nextClub, starters);
  const resolved = resolveSquadLineup(nextClub, seniorSquad);

  const squadLineup: SquadLineupViewDto = {
    formation: resolved.formation,
    slots: resolved.slots.map((rs) => ({
      index: rs.slot.index,
      roleLabel: rs.slot.roleLabel,
      sector: rs.slot.sector,
      xPercent: rs.slot.xPercent,
      yPercent: rs.slot.yPercent,
      playerId: rs.playerId,
      shirtNumber: rs.shirtNumber,
      fit: rs.fit,
    })),
    orderedStarterIds: resolved.orderedStarterIds,
    shirtNumbersByPlayerId: resolved.shirtNumbersByPlayerId,
    ratings: resolved.ratings,
    roles: resolved.roles,
  };

  return {
    ok: true,
    tactics: nextClub.tactics,
    squadLineup,
    chemistry,
    toast,
  };
}
