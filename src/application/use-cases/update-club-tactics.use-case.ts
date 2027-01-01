import type {
  ClubTacticsCommand,
  ClubTacticsResultDto,
  SquadLineupViewDto,
} from "@/application/dtos/game-view.dto";
import type { Club, CustomPitchSlot, SavedTacticPreset, TrainingFocus } from "@/domain/entities/club";
import type { Player } from "@/domain/entities/player";
import { calculateTeamChemistry } from "@/domain/services/chemistry-calculator";
import {
  arrangeStartersForFormation,
  autoPickBestLineup,
  FORMATION_SLOTS,
  resolveSquadLineup,
  TACTICAL_PITCH_ZONES,
} from "@/domain/services/lineup-service";

export type { ClubTacticsCommand, ClubTacticsResultDto };

function findNearestZoneId(x: number, y: number): string {
  let best = TACTICAL_PITCH_ZONES[0]!;
  let bestDist = Infinity;
  for (const z of TACTICAL_PITCH_ZONES) {
    const d = (z.xPercent - x) ** 2 + (z.yPercent - y) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = z;
    }
  }
  return best.zoneId;
}

function buildCustomSlotsFromClub(club: Club): CustomPitchSlot[] {
  if (club.tactics.customSlots && club.tactics.customSlots.length === 11) {
    return club.tactics.customSlots.map((s) => ({ ...s }));
  }
  return FORMATION_SLOTS[club.tactics.formation].map((slot) => ({
    index: slot.index,
    zoneId: findNearestZoneId(slot.xPercent, slot.yPercent),
    roleLabel: slot.roleLabel,
    sector: slot.sector,
    xPercent: slot.xPercent,
    yPercent: slot.yPercent,
    defaultNumber: slot.defaultNumber,
  }));
}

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
  let nextTrainingFocus: TrainingFocus | undefined = club.trainingFocus;
  let toast = "Tática atualizada.";

  if (command.type === "update_tactics") {
    const sameStarterSet =
      command.starterIds.length === club.tactics.starterIds.length &&
      command.starterIds.every((id) => club.tactics.starterIds.includes(id));
    const formationChanged = command.formation !== club.tactics.formation;
    const clearCustom = command.clearCustomSlots === true || formationChanged;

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
      customSlots: clearCustom ? undefined : club.tactics.customSlots,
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
  } else if (command.type === "auto_pick_lineup") {
    const nextFormation = command.formation ?? club.tactics.formation;
    const starterIds = autoPickBestLineup(seniorSquad, nextFormation, currentDate);
    nextTactics = {
      ...club.tactics,
      formation: nextFormation,
      starterIds,
      slotOrdered: starterIds.length === 11,
      customSlots: undefined,
    };
    toast = `Melhor XI escalado automaticamente (${nextFormation}).`;
  } else if (command.type === "move_slot_zone") {
    const zone = TACTICAL_PITCH_ZONES.find((z) => z.zoneId === command.zoneId);
    if (zone && command.slotIndex >= 0 && command.slotIndex < 11) {
      const currentSlots = buildCustomSlotsFromClub(club);
      const occupied = currentSlots.some(
        (s) => s.index !== command.slotIndex && s.zoneId === zone.zoneId,
      );
      if (!occupied && zone.sector !== "GK" && command.slotIndex !== 0) {
        const nextSlots = currentSlots.map((s) =>
          s.index === command.slotIndex
            ? {
                ...s,
                zoneId: zone.zoneId,
                roleLabel: zone.roleLabel,
                sector: zone.sector,
                xPercent: zone.xPercent,
                yPercent: zone.yPercent,
              }
            : s,
        );
        const currentOrdered = resolveSquadLineup(club, seniorSquad).orderedStarterIds;
        nextTactics = {
          ...club.tactics,
          starterIds: currentOrdered,
          slotOrdered: currentOrdered.length === 11,
          customSlots: nextSlots,
        };
        toast = `Posição ajustada para ${zone.label} (Escalação personalizada)!`;
      } else {
        toast = "Zona já ocupada ou exclusiva do goleiro.";
      }
    }
  } else if (command.type === "save_tactic_preset") {
    const label = command.name.trim().slice(0, 28) || `Tática ${((club.tactics.savedTactics?.length ?? 0) + 1)}`;
    const existing = club.tactics.savedTactics ?? [];
    const preset: SavedTacticPreset = {
      id: `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: label,
      formation: club.tactics.formation,
      mentality: club.tactics.mentality,
      markingStyle: club.tactics.markingStyle,
      attackFocus: club.tactics.attackFocus,
      customSlots: club.tactics.customSlots,
    };
    nextTactics = {
      ...club.tactics,
      savedTactics: [...existing.slice(-7), preset],
    };
    toast = `Tática "${label}" salva!`;
  } else if (command.type === "load_tactic_preset") {
    const preset = (club.tactics.savedTactics ?? []).find((p) => p.id === command.presetId);
    if (preset) {
      nextTactics = {
        ...club.tactics,
        formation: preset.formation,
        mentality: preset.mentality,
        markingStyle: preset.markingStyle ?? club.tactics.markingStyle,
        attackFocus: preset.attackFocus ?? club.tactics.attackFocus,
        customSlots: preset.customSlots,
      };
      toast = `Tática "${preset.name}" carregada!`;
    }
  } else if (command.type === "delete_tactic_preset") {
    nextTactics = {
      ...club.tactics,
      savedTactics: (club.tactics.savedTactics ?? []).filter((p) => p.id !== command.presetId),
    };
    toast = "Tática salva removida.";
  } else if (command.type === "toggle_default_lineup") {
    nextTactics = {
      ...club.tactics,
      useDefaultLineup: command.enabled,
    };
    toast = command.enabled
      ? "Escalação padrão ativada."
      : "Escalação padrão desativada.";
  } else if (command.type === "update_training_focus") {
    nextTrainingFocus = command.focus;
    const labels: Record<TrainingFocus, string> = {
      primary: "Habilidades Principais (FIN/DES/PAS/GOL)",
      secondary: "Habilidades Secundárias (RIT/DRI/FIS/PAS)",
      assistant: "Auxiliar Técnico (automático)",
    };
    toast = `Foco de treino: ${labels[command.focus]}.`;
  }

  const nextClub: Club = {
    ...club,
    tactics: nextTactics,
    trainingFocus: nextTrainingFocus,
  };
  const starterSet = new Set(nextClub.tactics.starterIds);
  const starters = seniorSquad.filter((p) => starterSet.has(p.id));
  const chemistry = calculateTeamChemistry(nextClub, starters);
  const resolved = resolveSquadLineup(nextClub, seniorSquad);

  const squadLineup: SquadLineupViewDto = {
    formation: resolved.formation,
    formationLabel: resolved.formationLabel,
    isCustomFormation: resolved.isCustomFormation,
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
    trainingFocus: nextClub.trainingFocus,
    squadLineup,
    chemistry,
    toast,
  };
}
