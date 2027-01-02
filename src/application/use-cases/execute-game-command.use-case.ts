import type {
  GameCommand,
  GameCommandResponseDto,
} from "@/application/dtos/game-view.dto";
import { answerPressInterview } from "@/application/use-cases/answer-press-interview.use-case";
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
  negotiateTemporaryStadiumLease,
  startStadiumRenovation,
} from "@/application/use-cases/manage-stadium-renovation.use-case";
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
  closeYouthAcademy,
  dismissYouthPlayer,
  investInYouthPlayer,
  promoteYouthPlayer,
  recruitYouthProspect,
  reopenYouthAcademy,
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
import { updateClubTactics } from "@/application/use-cases/update-club-tactics.use-case";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import {
  buildAchievementList,
  evaluateAchievements,
} from "@/domain/services/achievement-service";
import {
  calculateMarketValue,
  calculateMonthlyWage,
  calculateOverall,
} from "@/domain/services/overall-calculator";
import { createSeededRng, parseIsoDate } from "@/domain/services/seeded-rng";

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
    case "update_tactics":
    case "update_bench": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const userClub = save.world.clubs.find((c) => c.id === userClubId);
      if (!userClub) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const userSquad = save.world.players.filter(
        (p) => p.clubId === userClubId && !p.isYouth,
      );
      const res = updateClubTactics({
        club: userClub,
        squad: userSquad,
        currentDate: save.currentDate,
        command,
      });
      const clubs = save.world.clubs.map((c) =>
        c.id === userClubId ? { ...c, tactics: res.tactics } : c,
      );
      return finalizeResult(
        { ...save, world: { ...save.world, clubs } },
        unlockedAchievementsMap,
        res.toast,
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
      const userSquad = save.world.players.filter(
        (p) => p.clubId === userClubId && !p.isYouth,
      );
      const res = updateClubTactics({
        club: userClub,
        squad: userSquad,
        currentDate: save.currentDate,
        command,
      });
      const clubs = save.world.clubs.map((c) =>
        c.id === userClubId ? { ...c, tactics: res.tactics } : c,
      );
      return finalizeResult(
        { ...save, world: { ...save.world, clubs } },
        unlockedAchievementsMap,
        res.toast,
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

    case "start_stadium_renovation": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const res = startStadiumRenovation(save, userClubId, command.input);
      if (!res.ok) {
        return failResult(
          save,
          unlockedAchievementsMap,
          res.error ?? "Não foi possível iniciar a obra do estádio.",
        );
      }
      return finalizeResult(res.save, unlockedAchievementsMap, res.toast);
    }

    case "negotiate_temporary_stadium": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const res = negotiateTemporaryStadiumLease(save, userClubId, command.venueId);
      if (!res.ok) {
        return failResult(
          save,
          unlockedAchievementsMap,
          res.error ?? "Não foi possível fechar contrato com o estádio temporário.",
        );
      }
      return finalizeResult(res.save, unlockedAchievementsMap, res.toast);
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

    case "invest_youth_player": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const res = investInYouthPlayer(save, userClubId, command.playerId, command.level);
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Falha ao ajustar investimento.");
      const label =
        command.level === "elite"
          ? "Projeto Especial ativado!"
          : command.level === "focused"
            ? "Treino Individual ativado!"
            : "Plano alterado para Padrão.";
      return finalizeResult(res.save, unlockedAchievementsMap, label);
    }

    case "dismiss_youth_player": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const res = dismissYouthPlayer(save, userClubId, command.playerId);
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Falha ao dispensar jogador.");
      return finalizeResult(res.save, unlockedAchievementsMap, "Atleta dispensado da base.");
    }

    case "close_youth_academy": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const res = closeYouthAcademy(save, userClubId);
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Falha ao dispensar a base.");
      return finalizeResult(
        res.save,
        unlockedAchievementsMap,
        "Categorias de base desativadas para economia de custos.",
      );
    }

    case "reopen_youth_academy": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const res = reopenYouthAcademy(save, userClubId);
      if (!res.ok) return failResult(save, unlockedAchievementsMap, res.error ?? "Falha ao reativar a base.");
      return finalizeResult(
        res.save,
        unlockedAchievementsMap,
        "Categorias de base reativadas com 4 novos talentos!",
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

    case "set_ticket_price": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const clubs = save.world.clubs.map((c) =>
        c.id === userClubId ? { ...c, ticketPriceTier: command.tier } : c,
      );
      const tierLabels = {
        low: "Baixo (+16% público)",
        normal: "Normal (sugerido)",
        high: "Alto (+28% ingresso)",
        final: "Decisão (+45% ingresso)",
      };
      return finalizeResult(
        { ...save, world: { ...save.world, clubs } },
        unlockedAchievementsMap,
        `Preço dos ingressos definido: ${tierLabels[command.tier]}.`,
      );
    }

    case "schedule_friendly": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const userClub = save.world.clubs.find((c) => c.id === userClubId);
      const opponent = save.world.clubs.find((c) => c.id === command.opponentClubId);
      if (!userClub || !opponent || opponent.id === userClub.id) {
        return failResult(save, unlockedAchievementsMap, "Adversário inválido para amistoso.");
      }
      if (command.matchDate <= save.currentDate) {
        return failResult(save, unlockedAchievementsMap, "Escolha uma data futura para o amistoso.");
      }
      const clash = save.world.fixtures.some(
        (f) =>
          (f.homeClubId === userClubId ||
            f.awayClubId === userClubId ||
            f.homeClubId === opponent.id ||
            f.awayClubId === opponent.id) &&
          Math.abs(
            Date.parse(`${f.matchDate}T00:00:00Z`) -
              Date.parse(`${command.matchDate}T00:00:00Z`),
          ) <
            2 * 86_400_000,
      );
      if (clash) {
        return failResult(
          save,
          unlockedAchievementsMap,
          "Data indisponível: um dos clubes já joga em menos de 48h.",
        );
      }
      const targetLeague =
        save.world.leagues.find((l) => l.id === (userClub.leagueId ?? userClub.stateLeagueId)) ??
        save.world.leagues[0];
      const targetSeason = targetLeague
        ? save.world.seasons.find((s) => s.leagueId === targetLeague.id && s.status === "active")
        : undefined;
      if (!targetLeague || !targetSeason) {
        return failResult(save, unlockedAchievementsMap, "Nenhuma temporada ativa encontrada.");
      }
      const rng = createSeededRng((save.rngState ^ Date.now()) >>> 0);
      const friendlyFix = {
        id: rng.uuid(),
        leagueId: targetLeague.id,
        seasonId: targetSeason.id,
        round: 0,
        stage: "friendly",
        matchDate: command.matchDate,
        homeClubId: userClubId,
        awayClubId: opponent.id,
        homeGoals: null,
        awayGoals: null,
        weather: null,
        status: "scheduled" as const,
      };
      return finalizeResult(
        {
          ...save,
          rngState: rng.state,
          world: {
            ...save.world,
            fixtures: [...save.world.fixtures, friendlyFix].sort((a, b) =>
              a.matchDate.localeCompare(b.matchDate),
            ),
            news: [
              ...save.world.news,
              {
                id: rng.uuid(),
                publishedDate: save.currentDate,
                category: "transfer" as const,
                title: `Amistoso confirmado: ${userClub.name} x ${opponent.name}`,
                body: `Partida marcada para ${command.matchDate.split("-").reverse().join("/")}.`,
                relatedClubId: userClubId,
              },
            ],
          },
        },
        unlockedAchievementsMap,
        `Amistoso agendado contra ${opponent.name}!`,
      );
    }

    case "retire_and_promote": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const veteran = save.world.players.find(
        (p) => p.id === command.playerId && p.clubId === userClubId && !p.isYouth,
      );
      if (!veteran) return failResult(save, unlockedAchievementsMap, "Jogador não encontrado.");
      if (veteran.age < 32) {
        return failResult(
          save,
          unlockedAchievementsMap,
          "Apenas jogadores com 32 anos ou mais podem ser aposentados.",
        );
      }
      const userClub = save.world.clubs.find((c) => c.id === userClubId);
      const rng = createSeededRng((save.rngState ^ 0x9e3779b9) >>> 0);
      const isGk = veteran.primaryPosition === "GOL";
      const baseAttr = rng.int(44, 62);
      const attrs = isGk
        ? {
            kind: "goalkeeper" as const,
            diving: baseAttr + rng.int(-3, 5),
            handling: baseAttr + rng.int(-3, 5),
            kicking: baseAttr + rng.int(-4, 4),
            reflexes: baseAttr + rng.int(-2, 6),
            speed: rng.int(42, 60),
            positioning: baseAttr + rng.int(-3, 5),
          }
        : {
            kind: "outfield" as const,
            pace: baseAttr + rng.int(-2, 8),
            shooting: baseAttr + rng.int(-4, 6),
            passing: baseAttr + rng.int(-4, 6),
            dribbling: baseAttr + rng.int(-3, 7),
            defending: baseAttr + rng.int(-4, 5),
            physical: baseAttr + rng.int(-4, 6),
          };
      const ovr = calculateOverall(veteran.primaryPosition, attrs);
      const age = rng.int(17, 20);
      const potential = Math.min(94, ovr + rng.int(12, 26));
      const newName = command.youthName?.trim() || `${veteran.name.split(" ")[0]} Jr.`;
      const year = parseIsoDate(save.currentDate).year;
      const regen: Player = {
        id: rng.uuid(),
        clubId: userClubId,
        name: newName,
        age,
        nationalityCode: veteran.nationalityCode,
        primaryPosition: veteran.primaryPosition,
        secondaryPositions: veteran.secondaryPositions,
        preferredFoot: veteran.preferredFoot,
        attributes: attrs,
        overall: ovr,
        potential,
        playStyles: rng.chance(0.25) ? ["speedster"] : [],
        marketValue: calculateMarketValue(ovr, age, potential, userClub?.reputation ?? 50),
        wage: calculateMonthlyWage(ovr, userClub?.reputation ?? 50),
        contractEndDate: `${year + 4}-12-31`,
        releaseClauseDomestic: null,
        releaseClauseInternational: null,
        morale: 82,
        stamina: 100,
        injuredUntil: null,
        suspendedMatches: 0,
        isYouth: false,
        isStarter: false,
        seasonsAtClub: 0,
        seasonStats: createEmptySeasonStats(),
        loanFromClubId: null,
      };
      const nextPlayers = save.world.players
        .filter((p) => p.id !== veteran.id)
        .concat(regen);
      const nextClubs = save.world.clubs.map((c) =>
        c.id === userClubId
          ? {
              ...c,
              tactics: {
                ...c.tactics,
                starterIds: c.tactics.starterIds.filter((id) => id !== veteran.id),
                captainId: c.tactics.captainId === veteran.id ? null : c.tactics.captainId,
              },
            }
          : c,
      );
      return finalizeResult(
        {
          ...save,
          rngState: rng.state,
          world: {
            ...save.world,
            clubs: nextClubs,
            players: nextPlayers,
            news: [
              ...save.world.news,
              {
                id: rng.uuid(),
                publishedDate: save.currentDate,
                category: "transfer" as const,
                title: `${veteran.name} se aposenta e promove ${regen.name}!`,
                body: `Promessa de ${age} anos (${regen.primaryPosition}, OVR ${ovr}, POT ${potential}) sobe da base.`,
                relatedClubId: userClubId,
              },
            ],
          },
        },
        unlockedAchievementsMap,
        `${veteran.name} aposentado! ${regen.name} (${age}a, OVR ${ovr}) promovido da base.`,
      );
    }

    case "set_player_transfer_status": {
      if (!userClubId) return failResult(save, unlockedAchievementsMap, "Clube não encontrado.");
      const target = save.world.players.find(
        (p) => p.id === command.playerId && p.clubId === userClubId,
      );
      if (!target) return failResult(save, unlockedAchievementsMap, "Jogador não encontrado.");
      const nextPlayers = save.world.players.map((p) =>
        p.id === target.id ? { ...p, transferListing: command.listing } : p,
      );
      const msg =
        command.listing === "sale"
          ? `${target.name} listado para venda.`
          : command.listing === "loan"
            ? `${target.name} disponível para empréstimo.`
            : `${target.name} retirado da lista de transferências.`;
      return finalizeResult(
        { ...save, world: { ...save.world, players: nextPlayers } },
        unlockedAchievementsMap,
        msg,
      );
    }

    case "answer_press_interview": {
      const res = answerPressInterview(save, command.interviewId, command.optionId);
      if (!res.ok) {
        return failResult(save, unlockedAchievementsMap, res.error);
      }
      return finalizeResult(res.save, unlockedAchievementsMap, res.toast);
    }

    case "move_slot_zone":
    case "save_tactic_preset":
    case "load_tactic_preset":
    case "delete_tactic_preset":
    case "toggle_default_lineup":
    case "update_training_focus": {
      return failResult(
        save,
        unlockedAchievementsMap,
        "Use a rota dedicada de táticas para esta operação.",
      );
    }
  }
}

