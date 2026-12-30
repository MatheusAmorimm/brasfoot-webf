import type { GameSave } from "@/domain/entities/save";
import { clamp, createSeededRng, parseIsoDate } from "@/domain/services/seeded-rng";

export interface ContractActionResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly save: GameSave;
}

/**
 * Exercises an active loan's optional `buyOptionFee`, turning the player into
 * a permanent squad member immediately.
 */
export function exerciseLoanBuyOption(
  gameSave: GameSave,
  contractId: string,
): ContractActionResult {
  const rng = createSeededRng(gameSave.rngState);
  const contract = gameSave.world.contracts.find((c) => c.id === contractId);
  if (!contract || contract.contractType !== "loan" || contract.status !== "active") {
    return { ok: false, error: "Empréstimo ativo não encontrado.", save: gameSave };
  }
  const optionFee = contract.buyOptionFee;
  if (optionFee === null || optionFee <= 0) {
    return { ok: false, error: "Este empréstimo não possui opção de compra.", save: gameSave };
  }

  const buyer = gameSave.world.clubs.find((c) => c.id === contract.toClubId);
  const player = gameSave.world.players.find((p) => p.id === contract.playerId);
  if (!buyer || !player) {
    return { ok: false, error: "Clube ou jogador não encontrado.", save: gameSave };
  }

  if (
    gameSave.gameMode === "realistic" &&
    buyer.finances.transferbanUntil !== null &&
    buyer.finances.transferbanUntil >= gameSave.currentDate
  ) {
    return {
      ok: false,
      error: `${buyer.name} está sob transferban até ${buyer.finances.transferbanUntil}.`,
      save: gameSave,
    };
  }

  if (buyer.finances.balance < optionFee) {
    return {
      ok: false,
      error: `Saldo insuficiente para exercer a opção de compra (${optionFee.toLocaleString("pt-BR")}).`,
      save: gameSave,
    };
  }

  const clubs = gameSave.world.clubs.map((c) => {
    if (c.id === buyer.id) {
      return { ...c, finances: { ...c.finances, balance: c.finances.balance - optionFee } };
    }
    if (contract.fromClubId && c.id === contract.fromClubId) {
      return { ...c, finances: { ...c.finances, balance: c.finances.balance + optionFee } };
    }
    return c;
  });

  const players = gameSave.world.players.map((p) =>
    p.id === player.id
      ? { ...p, clubId: buyer.id, loanFromClubId: null, morale: clamp(p.morale + 6, 0, 100) }
      : p,
  );

  const contracts = gameSave.world.contracts.map((c) =>
    c.id === contract.id
      ? {
          ...c,
          contractType: "permanent" as const,
          status: "completed" as const,
          totalFee: optionFee,
          buyOptionFee: null,
          mandatoryBuyTrigger: null,
        }
      : c,
  );

  return {
    ok: true,
    save: {
      ...gameSave,
      rngState: rng.state,
      world: {
        ...gameSave.world,
        clubs,
        players,
        contracts,
        news: [
          ...gameSave.world.news,
          {
            id: rng.uuid(),
            publishedDate: gameSave.currentDate,
            category: "transfer" as const,
            title: `${buyer.name} exerce compra definitiva de ${player.name}!`,
            body: `A opção de compra de ${optionFee.toLocaleString("pt-BR")} foi quitada e o atleta assina em definitivo.`,
            relatedClubId: buyer.id,
          },
        ].slice(-150),
      },
    },
  };
}

export interface RealisticRenewalInput {
  readonly playerId: string;
  readonly years: number; // 1-5
  readonly wage: number;
  readonly goalBonus: number;
  readonly assistBonus: number;
  readonly autoRenewMinAppearances: number | null;
  readonly releaseClauseDomestic: number | null;
  readonly releaseClauseInternational: number | null;
}

/**
 * Negotiates a contract renewal in Realistic Mode with wage floor acceptance,
 * goal/assist bonuses, automatic renewal trigger, and domestic/intl clauses.
 */
export function renewPlayerContractRealistic(
  gameSave: GameSave,
  input: RealisticRenewalInput,
): ContractActionResult {
  const rng = createSeededRng(gameSave.rngState);
  const player = gameSave.world.players.find((p) => p.id === input.playerId);
  if (!player) {
    return { ok: false, error: "Jogador não encontrado.", save: gameSave };
  }

  const years = clamp(Math.round(input.years), 1, 5);
  const minExpectedWage = Math.round(player.wage * 0.85);
  const bonusAppeal = input.goalBonus * 2 + input.assistBonus * 1.5;
  if (input.wage + bonusAppeal < minExpectedWage) {
    return {
      ok: false,
      error: `${player.name} recusou a proposta. Salário mínimo esperado: ${minExpectedWage.toLocaleString("pt-BR")}/mês.`,
      save: gameSave,
    };
  }

  const baseYear = Math.max(
    parseIsoDate(gameSave.currentDate).year,
    parseIsoDate(player.contractEndDate).year,
  );
  const newEndDate = `${baseYear + years}-12-31`;

  const players = gameSave.world.players.map((p) =>
    p.id === player.id
      ? {
          ...p,
          wage: Math.max(1000, Math.round(input.wage)),
          contractEndDate: newEndDate,
          goalBonus: Math.max(0, Math.round(input.goalBonus)),
          assistBonus: Math.max(0, Math.round(input.assistBonus)),
          autoRenewMinAppearances:
            input.autoRenewMinAppearances && input.autoRenewMinAppearances > 0
              ? Math.round(input.autoRenewMinAppearances)
              : null,
          autoRenewTriggeredSeason: null,
          releaseClauseDomestic: input.releaseClauseDomestic,
          releaseClauseInternational: input.releaseClauseInternational,
          morale: clamp(p.morale + 10, 0, 100),
        }
      : p,
  );

  // Recalculate club monthly wage bill
  const clubs = gameSave.world.clubs.map((c) => {
    if (c.id !== player.clubId) return c;
    const wageBill = players
      .filter((p) => p.clubId === c.id)
      .reduce((sum, p) => sum + p.wage, 0);
    return { ...c, finances: { ...c.finances, monthlyWageBill: wageBill } };
  });

  return {
    ok: true,
    save: {
      ...gameSave,
      rngState: rng.state,
      world: {
        ...gameSave.world,
        clubs,
        players,
        news: [
          ...gameSave.world.news,
          {
            id: rng.uuid(),
            publishedDate: gameSave.currentDate,
            category: "transfer" as const,
            title: `${player.name} renova contrato até ${baseYear + years}`,
            body: `Novo acordo inclui salário de ${Math.round(input.wage).toLocaleString("pt-BR")}/mês e metas contratuais atualizadas.`,
            relatedClubId: player.clubId,
          },
        ].slice(-150),
      },
    },
  };
}

