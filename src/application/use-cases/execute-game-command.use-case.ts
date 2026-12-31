import type {
  GameCommand,
  GameCommandResponseDto,
} from "@/application/dtos/game-view.dto";
import { buildGameView } from "@/application/use-cases/build-game-view.use-case";
import {
  dispatchScoutMission,
  scoutSinglePlayer,
} from "@/application/use-cases/dispatch-scout.use-case";
import {
  createCustomPlayer,
  editPlayer,
} from "@/application/use-cases/edit-player.use-case";
import { expandStadium } from "@/application/use-cases/expand-stadium.use-case";
import {
  exerciseLoanBuyOption,
  renewPlayerContractRealistic,
} from "@/application/use-cases/manage-contract.use-case";
import {
  markAllInboxEmailsRead,
  markInboxEmailRead,
  respondToInboxOffer,
} from "@/application/use-cases/manage-inbox.use-case";
import {
  promoteYouthPlayer,
  recruitYouthProspect,
  upgradeYouthAcademy,
} from "@/application/use-cases/manage-youth-academy.use-case";
import { negotiateTransfer } from "@/application/use-cases/negotiate-transfer.use-case";
import {
  repairStadiumPitch,
  scheduleStadiumEvent,
} from "@/application/use-cases/schedule-stadium-event.use-case";
import { signSponsorship } from "@/application/use-cases/sign-sponsorship.use-case";
import {
  repayBankLoan,
  takeBankLoan,
} from "@/application/use-cases/take-bank-loan.use-case";
import type { GameSave } from "@/domain/entities/save";
import {
  arrangeStartersForFormation,
  autoPickBestLineup,
} from "@/domain/services/lineup-service";
import {
  buildAchievementList,
  evaluateAchievements,
} from "@/domain/services/achievement-service";
import { parseIsoDate } from "@/domain/services/seeded-rng";

function finalizeResult(
  nextSave: GameSave,
  existingUnlockedMap: ReadonlyMap<string, string>,
  toast?: string,
  soundEffect?: "deal_signed",
): GameCommandResponseDto {
  const nextMap = new Map(existingUnlockedMap);
  const newlyUnlocked = evaluateAchievements(
    nextSave,
    new Set(nextMap.keys()),
    nextSave.currentDate,
  );
  for (const a of newlyUnlocked) {
    nextMap.set(a.key, a.unlockedAt ?? nextSave.currentDate);
  }
  return {
    ok: true,
    save: nextSave,
    view: buildGameView(nextSave),
    unlockedAchievements: buildAchievementList(nextMap),
    newlyUnlocked,
    toast: newlyUnlocked.length > 0 ? `Conquista desbloqueada: ${newlyUnlocked[0]?.title}!` : toast,
    soundEffect,
  };
}

function failResult(
  currentSave: GameSave,
  existingUnlockedMap: ReadonlyMap<string, string>,
  error: string,
  counterOffer?: GameCommandResponseDto["counterOffer"],
): GameCommandResponseDto {
  return {
    ok: false,
    save: currentSave,
    view: buildGameView(currentSave),
    unlockedAchievements: buildAchievementList(existingUnlockedMap),
    newlyUnlocked: [],
    error,
    counterOffer,
  };
}

export function executeGameCommand(
  save: GameSave,
  command: GameCommand,
  unlockedAchievementsMap: ReadonlyMap<string, string> = new Map(),
): GameCommandResponseDto {
  const userClubId = save.userClubId;

  switch (command.type) {
    case "update_tactics": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const userSquad = save.world.players.filter(
        (p) => p.clubId === userClubId && !p.isYouth,
      );
      const playerById = new Map(userSquad.map((p) => [p.id, p]));

      const clubs = save.world.clubs.map((c) => {
        if (c.id !== userClubId) return c;

        const sameStarterSet =
          command.starterIds.length === c.tactics.starterIds.length &&
          command.starterIds.every((id) => c.tactics.starterIds.includes(id));
        const formationChanged = command.formation !== c.tactics.formation;

        let nextStarterIds: readonly string[] = command.starterIds;
        let slotOrdered = command.starterIds.length === 11;

        if (formationChanged && sameStarterSet) {
          const preferred = command.starterIds
            .map((id) => playerById.get(id))
            .filter((p) => p !== undefined);
          nextStarterIds = arrangeStartersForFormation(
            preferred,
            userSquad,
            command.formation,
          ).map((p) => p.id);
          slotOrdered = nextStarterIds.length === 11;
        }

        return {
          ...c,
          tactics: {
            ...c.tactics,
            formation: command.formation,
            mentality: command.mentality,
            markingStyle: command.markingStyle ?? c.tactics.markingStyle,
            attackFocus: command.attackFocus ?? c.tactics.attackFocus,
            starterIds: nextStarterIds,
            slotOrdered,
          },
        };
      });
      return finalizeResult(
        { ...save, world: { ...save.world, clubs } },
        unlockedAchievementsMap,
        `Tática atualizada (${command.formation}).`,
      );
    }

    case "update_roles": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const clubs = save.world.clubs.map((c) =>
        c.id === userClubId
          ? {
              ...c,
              tactics: {
                ...c.tactics,
                captainId: command.captainId,
                freeKickTakerId: command.freeKickTakerId,
                cornerTakerId: command.cornerTakerId,
              },
            }
          : c,
      );
      return finalizeResult(
        { ...save, world: { ...save.world, clubs } },
        unlockedAchievementsMap,
        "Funções em campo atualizadas!",
      );
    }

    case "auto_pick_lineup": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const userClub = save.world.clubs.find((c) => c.id === userClubId);
      if (!userClub) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const nextFormation = command.formation ?? userClub.tactics.formation;
      const userSquad = save.world.players.filter(
        (p) => p.clubId === userClubId && !p.isYouth,
      );
      const starterIds = autoPickBestLineup(userSquad, nextFormation, save.currentDate);
      const clubs = save.world.clubs.map((c) =>
        c.id === userClubId
          ? {
              ...c,
              tactics: {
                ...c.tactics,
                formation: nextFormation,
                starterIds,
                slotOrdered: starterIds.length === 11,
              },
            }
          : c,
      );
      return finalizeResult(
        { ...save, world: { ...save.world, clubs } },
        unlockedAchievementsMap,
        `Melhor XI escalado automaticamente (${nextFormation}).`,
      );
    }

    case "renew_contract_classic": {
      const nextYear = parseIsoDate(save.currentDate).year + 3;
      const players = save.world.players.map((p) =>
        p.id === command.playerId
          ? { ...p, contractEndDate: `${nextYear}-12-31`, morale: Math.min(100, p.morale + 10) }
          : p,
      );
      return finalizeResult(
        { ...save, world: { ...save.world, players } },
        unlockedAchievementsMap,
        "Contrato renovado por 3 temporadas!",
      );
    }

    case "renew_contract_realistic": {
      const res = renewPlayerContractRealistic(save, command.input);
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Renovação recusada.");
      return finalizeResult(res.save, unlockedAchievementsMap, "Contrato renovado com novas cláusulas!");
    }

    case "exercise_loan_option": {
      const res = exerciseLoanBuyOption(save, command.contractId);
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Não foi possível exercer a opção de compra.");
      return finalizeResult(
        res.save,
        unlockedAchievementsMap,
        "Opção de compra exercida! Jogador contratado em definitivo.",
        "deal_signed",
      );
    }

    case "negotiate_transfer": {
      const res = negotiateTransfer(save, command.input);
      if (!res.ok) {
        return failResult(
          save,
          unlockedAchievementsMap,
          res.error ?? "Transferência recusada.",
          res.counterOffer,
        );
      }
      return finalizeResult(
        res.save,
        unlockedAchievementsMap,
        command.input.contractType === "loan"
          ? "Empréstimo registrado com sucesso!"
          : "Contratação concluída!",
        "deal_signed",
      );
    }

    case "sell_player": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const player = save.world.players.find((p) => p.id === command.playerId);
      const buyer = save.world.clubs.find((c) => c.id !== userClubId);
      if (!player || !buyer) {
        return failResult(save, unlockedAchievementsMap, "Jogador ou comprador indisponível.");
      }
      const fee = Math.round(player.marketValue * 0.9);
      const res = negotiateTransfer(save, {
        playerId: player.id,
        toClubId: buyer.id,
        contractType: "permanent",
        fee,
      });
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Não foi possível vender o jogador.");
      return finalizeResult(
        res.save,
        unlockedAchievementsMap,
        `${player.name} vendido para ${buyer.name}!`,
        "deal_signed",
      );
    }

    case "take_loan": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const res = takeBankLoan(save, userClubId, command.offer);
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Empréstimo recusado.");
      return finalizeResult(res.save, unlockedAchievementsMap, `Empréstimo aprovado (${command.offer.bankName})!`);
    }

    case "repay_loan": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const res = repayBankLoan(save, userClubId, command.loanId);
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Não foi possível quitar o empréstimo.");
      return finalizeResult(res.save, unlockedAchievementsMap, "Empréstimo quitado com sucesso!");
    }

    case "sign_sponsor": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const res = signSponsorship(save, userClubId, command.offer);
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Não foi possível assinar o patrocínio.");
      return finalizeResult(
        res.save,
        unlockedAchievementsMap,
        `Contrato assinado com ${command.offer.sponsorName}!`,
        "deal_signed",
      );
    }

    case "schedule_event": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const res = scheduleStadiumEvent(save, { ...command.input, clubId: userClubId });
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Não foi possível agendar o evento.");
      return finalizeResult(res.save, unlockedAchievementsMap, `Evento "${command.input.eventName}" agendado!`);
    }

    case "repair_pitch": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const res = repairStadiumPitch(save, userClubId);
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Não foi possível reformar o gramado.");
      return finalizeResult(res.save, unlockedAchievementsMap, "Gramado reformado (+25%)!");
    }

    case "expand_stadium": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const res = expandStadium(save, userClubId);
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Não foi possível expandir o estádio.");
      return finalizeResult(
        res.save,
        unlockedAchievementsMap,
        res.leveledUp
          ? "Obra concluída! Novo nível de estádio e eventos desbloqueados!"
          : "Capacidade do estádio ampliada com sucesso!",
      );
    }

    case "dispatch_scout": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const res = dispatchScoutMission(save, { ...command.input, clubId: userClubId });
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Não foi possível enviar o olheiro.");
      return finalizeResult(res.save, unlockedAchievementsMap, "Olheiro enviado em missão!");
    }

    case "quick_scout_player": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const res = scoutSinglePlayer(save, userClubId, command.playerId);
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Falha no relatório rápido.");
      return finalizeResult(res.save, unlockedAchievementsMap, "Atributos exatos revelados!");
    }

    case "upgrade_youth": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const res = upgradeYouthAcademy(save, userClubId);
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Não foi possível investir na base.");
      return finalizeResult(res.save, unlockedAchievementsMap, "Estrutura da base aprimorada (+5)!");
    }

    case "recruit_youth": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const res = recruitYouthProspect(save, userClubId, command.category);
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Não foi possível recrutar jovem.");
      return finalizeResult(
        res.save,
        unlockedAchievementsMap,
        `Novo talento integrado (${res.player?.name ?? "Base"})!`,
      );
    }

    case "promote_youth": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const res = promoteYouthPlayer(save, userClubId, command.playerId);
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Falha ao promover jogador.");
      return finalizeResult(
        res.save,
        unlockedAchievementsMap,
        "Jogador promovido ao elenco profissional!",
      );
    }

    case "edit_player": {
      const res = editPlayer(save, command.input);
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Falha ao editar jogador.");
      return finalizeResult(res.save, unlockedAchievementsMap, `${res.player?.name ?? "Jogador"} atualizado!`);
    }

    case "create_custom_player": {
      const res = createCustomPlayer(save, command.input);
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Falha ao criar jogador.");
      return finalizeResult(res.save, unlockedAchievementsMap, `${res.player?.name ?? "Jogador"} criado no elenco!`);
    }

    case "mark_email_read": {
      const nextSave = markInboxEmailRead(save, command.emailId);
      return finalizeResult(nextSave, unlockedAchievementsMap);
    }

    case "mark_all_emails_read": {
      const nextSave = markAllInboxEmailsRead(save);
      return finalizeResult(nextSave, unlockedAchievementsMap);
    }

    case "respond_inbox_offer": {
      const res = respondToInboxOffer(save, command.emailId, command.decision);
      if (!res.ok) return failResult(res.save, unlockedAchievementsMap, res.error ?? "Não foi possível responder à proposta.");
      return finalizeResult(res.save, unlockedAchievementsMap, res.toast, res.soundEffect);
    }
  }
}

