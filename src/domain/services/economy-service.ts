import type { NewsHeadline } from "@/domain/entities/award";
import type { Club } from "@/domain/entities/club";
import type {
  BankLoan,
  Sponsorship,
  StadiumEvent,
  TransferContract,
} from "@/domain/entities/economy";
import type { Player } from "@/domain/entities/player";
import { adjustCreditScore } from "@/domain/services/bank-credit-service";
import { addDays, clamp, parseIsoDate, type SeededRng } from "@/domain/services/seeded-rng";

export interface MonthlyEconomyResult {
  readonly clubs: readonly Club[];
  readonly loans: readonly BankLoan[];
  readonly contracts: readonly TransferContract[];
  readonly news: readonly NewsHeadline[];
}

export function processMonthlyEconomy(
  currentDate: string,
  clubs: readonly Club[],
  loans: readonly BankLoan[],
  sponsorships: readonly Sponsorship[],
  contracts: readonly TransferContract[],
  rng: SeededRng,
): MonthlyEconomyResult {
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const news: NewsHeadline[] = [];
  const nextLoans: BankLoan[] = [];
  const nextContracts: TransferContract[] = [];

  // 1. Sponsorship monthly prorated income (including naming rights)
  for (const sp of sponsorships) {
    if (!sp.active || sp.endDate < currentDate) continue;
    const club = clubMap.get(sp.clubId);
    if (!club) continue;
    const monthlyIncome = Math.round(sp.annualValue / 12);
    clubMap.set(club.id, {
      ...club,
      finances: {
        ...club.finances,
        balance: club.finances.balance + monthlyIncome,
      },
    });
  }

  // 2. Bank loan payments & interest
  for (const loan of loans) {
    if (!loan.active || loan.remainingMonths <= 0) {
      nextLoans.push({ ...loan, active: false });
      continue;
    }
    const club = clubMap.get(loan.clubId);
    if (!club) {
      nextLoans.push(loan);
      continue;
    }

    const interest = Math.round(loan.remainingBalance * loan.monthlyInterestRate);
    const due = loan.monthlyPayment;

    if (club.finances.balance >= due) {
      const nextBalance = Math.max(0, loan.remainingBalance + interest - due);
      const remainingMonths = loan.remainingMonths - 1;
      const isPaidOff = remainingMonths <= 0 || nextBalance <= 0;
      const nextCreditHistory = adjustCreditScore(
        club,
        null,
        isPaidOff ? 65 : 12,
        { onTimeDelta: 1, repaidDelta: isPaidOff ? 1 : 0 },
      );
      clubMap.set(club.id, {
        ...club,
        finances: {
          ...club.finances,
          balance: club.finances.balance - due,
          totalDebt: Math.max(0, club.finances.totalDebt - Math.max(0, due - interest)),
          creditHistory: nextCreditHistory,
        },
      });
      nextLoans.push({
        ...loan,
        remainingBalance: nextBalance,
        remainingMonths,
        active: !isPaidOff,
      });
    } else {
      const missedPayments = club.finances.missedPayments + 1;
      const shouldBan = missedPayments >= 2;
      const transferbanUntil = shouldBan
        ? addDays(currentDate, 180)
        : club.finances.transferbanUntil;
      const ffpFine = shouldBan ? 250_000 : 0;
      const ffpPointsDeducted = missedPayments >= 4 ? club.finances.ffpPointsDeducted + 3 : club.finances.ffpPointsDeducted;
      const nextCreditHistory = adjustCreditScore(club, null, -60, { missedDelta: 1 });

      clubMap.set(club.id, {
        ...club,
        finances: {
          ...club.finances,
          balance: club.finances.balance - ffpFine,
          missedPayments,
          transferbanUntil,
          ffpPointsDeducted,
          creditHistory: nextCreditHistory,
        },
      });
      nextLoans.push({
        ...loan,
        remainingBalance: loan.remainingBalance + interest,
      });

      if (shouldBan) {
        news.push({
          id: rng.uuid(),
          publishedDate: currentDate,
          category: "transferban",
          title: `Transferban aplicado ao ${club.name}!`,
          body: `Por atrasos financeiros (${missedPayments} parcelas), o ${club.name} foi bloqueado no mercado até ${transferbanUntil}.`,
          relatedClubId: club.id,
        });
      }
    }
  }

  // 3. Transfer installments
  for (const contract of contracts) {
    if (contract.status !== "active" || contract.remainingInstallments <= 0) {
      nextContracts.push(contract);
      continue;
    }
    const buyer = clubMap.get(contract.toClubId);
    const seller = contract.fromClubId ? clubMap.get(contract.fromClubId) : undefined;
    if (!buyer) {
      nextContracts.push(contract);
      continue;
    }

    const amount = contract.installmentAmount;
    if (buyer.finances.balance >= amount) {
      clubMap.set(buyer.id, {
        ...buyer,
        finances: { ...buyer.finances, balance: buyer.finances.balance - amount },
      });
      if (seller) {
        clubMap.set(seller.id, {
          ...seller,
          finances: { ...seller.finances, balance: seller.finances.balance + amount },
        });
      }
      const remainingInstallments = contract.remainingInstallments - 1;
      nextContracts.push({
        ...contract,
        remainingInstallments,
        status: remainingInstallments === 0 ? "completed" : "active",
      });
    } else {
      const missedPayments = buyer.finances.missedPayments + 1;
      const transferbanUntil =
        missedPayments >= 2 ? addDays(currentDate, 180) : buyer.finances.transferbanUntil;
      clubMap.set(buyer.id, {
        ...buyer,
        finances: {
          ...buyer.finances,
          missedPayments,
          transferbanUntil,
        },
      });
      nextContracts.push(contract);
    }
  }

  return {
    clubs: [...clubMap.values()],
    loans: nextLoans,
    contracts: nextContracts,
    news,
  };
}

export function processDueStadiumEvents(
  currentDate: string,
  clubs: readonly Club[],
  events: readonly StadiumEvent[],
): { clubs: Club[]; events: StadiumEvent[] } {
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const nextEvents: StadiumEvent[] = [];

  for (const ev of events) {
    if (ev.processed || ev.eventDate > currentDate) {
      nextEvents.push(ev);
      continue;
    }
    const club = clubMap.get(ev.clubId);
    if (club) {
      clubMap.set(club.id, {
        ...club,
        pitchCondition: Math.max(20, club.pitchCondition - ev.pitchWear),
        finances: {
          ...club.finances,
          balance: club.finances.balance + ev.revenue,
        },
      });
    }
    nextEvents.push({ ...ev, processed: true });
  }

  return { clubs: [...clubMap.values()], events: nextEvents };
}

export interface TriggerEvaluationResult {
  readonly contracts: readonly TransferContract[];
  readonly clubs: readonly Club[];
  readonly players: readonly Player[];
  readonly triggeredNews: readonly NewsHeadline[];
}

/**
 * Evaluates mandatory-buy loan clauses (e.g., 20 appearances or 10 goals).
 * Automatically completes permanent transfer when any configured threshold is hit.
 */
export function evaluateMandatoryBuyTriggers(
  currentDate: string,
  contracts: readonly TransferContract[],
  clubs: readonly Club[],
  players: readonly Player[],
  appearanceDeltas: ReadonlyMap<string, number>,
  goalDeltas: ReadonlyMap<string, number>,
  rng: SeededRng,
): TriggerEvaluationResult {
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const triggeredNews: NewsHeadline[] = [];
  const nextContracts: TransferContract[] = [];

  for (const c of contracts) {
    if (c.status !== "active" || c.contractType !== "loan" || !c.mandatoryBuyTrigger) {
      nextContracts.push(c);
      continue;
    }

    const appsAdd = appearanceDeltas.get(c.playerId) ?? 0;
    const goalsAdd = goalDeltas.get(c.playerId) ?? 0;
    const nextApps = c.mandatoryBuyTrigger.currentAppearances + appsAdd;
    const nextGoals = c.mandatoryBuyTrigger.currentGoals + goalsAdd;

    const hitApps =
      c.mandatoryBuyTrigger.minAppearances !== undefined &&
      nextApps >= c.mandatoryBuyTrigger.minAppearances;
    const hitGoals =
      c.mandatoryBuyTrigger.minGoals !== undefined &&
      nextGoals >= c.mandatoryBuyTrigger.minGoals;

    if (!hitApps && !hitGoals) {
      nextContracts.push({
        ...c,
        mandatoryBuyTrigger: {
          ...c.mandatoryBuyTrigger,
          currentAppearances: nextApps,
          currentGoals: nextGoals,
        },
      });
      continue;
    }

    // Trigger fires: convert loan to permanent transfer automatically
    const buyer = clubMap.get(c.toClubId);
    const seller = c.fromClubId ? clubMap.get(c.fromClubId) : undefined;
    const player = playerMap.get(c.playerId);
    const fee = c.mandatoryBuyTrigger.triggerFee;

    if (buyer) {
      const canPay = buyer.finances.balance >= fee;
      clubMap.set(buyer.id, {
        ...buyer,
        finances: {
          ...buyer.finances,
          balance: buyer.finances.balance - fee,
          totalDebt: canPay ? buyer.finances.totalDebt : buyer.finances.totalDebt + fee,
        },
      });
    }
    if (seller) {
      clubMap.set(seller.id, {
        ...seller,
        finances: { ...seller.finances, balance: seller.finances.balance + fee },
      });
    }
    if (player) {
      playerMap.set(player.id, {
        ...player,
        clubId: c.toClubId,
        loanFromClubId: null,
      });
    }

    nextContracts.push({
      ...c,
      contractType: "permanent",
      status: "triggered",
      totalFee: fee,
      mandatoryBuyTrigger: {
        ...c.mandatoryBuyTrigger,
        currentAppearances: nextApps,
        currentGoals: nextGoals,
      },
    });

    triggeredNews.push({
      id: rng.uuid(),
      publishedDate: currentDate,
      category: "transfer",
      title: `Gatilho ativado: ${player?.name ?? "Jogador"} comprado em definitivo!`,
      body: `Após atingir a meta contratual (${hitApps ? `${nextApps} jogos` : `${nextGoals} gols`}), a obrigação de compra de ${buyer?.name ?? "clube"} foi executada automaticamente.`,
      relatedClubId: c.toClubId,
    });
  }

  return {
    contracts: nextContracts,
    clubs: [...clubMap.values()],
    players: [...playerMap.values()],
    triggeredNews,
  };
}

export interface MatchContractClausesResult {
  readonly clubs: readonly Club[];
  readonly players: readonly Player[];
  readonly news: readonly NewsHeadline[];
}

/**
 * Pays goal/assist bonuses to clubs' wage budgets and triggers automatic
 * contract renewals when a player reaches `autoRenewMinAppearances`.
 */
export function processMatchContractClauses(
  currentDate: string,
  clubs: readonly Club[],
  players: readonly Player[],
  appearanceDeltas: ReadonlyMap<string, number>,
  goalDeltas: ReadonlyMap<string, number>,
  assistDeltas: ReadonlyMap<string, number>,
  rng: SeededRng,
): MatchContractClausesResult {
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const news: NewsHeadline[] = [];
  const currentYear = parseIsoDate(currentDate).year;

  const nextPlayers = players.map((p) => {
    if (!p.clubId) return p;
    const club = clubMap.get(p.clubId);
    const goals = goalDeltas.get(p.id) ?? 0;
    const assists = assistDeltas.get(p.id) ?? 0;
    const bonusCost = goals * (p.goalBonus ?? 0) + assists * (p.assistBonus ?? 0);

    if (bonusCost > 0 && club) {
      const canPay = club.finances.balance >= bonusCost;
      clubMap.set(club.id, {
        ...club,
        finances: {
          ...club.finances,
          balance: club.finances.balance - bonusCost,
          totalDebt: canPay ? club.finances.totalDebt : club.finances.totalDebt + bonusCost,
        },
      });
    }

    const playedNow = (appearanceDeltas.get(p.id) ?? 0) > 0;
    const minApps = p.autoRenewMinAppearances ?? null;
    if (
      playedNow &&
      minApps !== null &&
      minApps > 0 &&
      p.seasonStats.appearances >= minApps &&
      p.autoRenewTriggeredSeason !== currentYear
    ) {
      const endYear = Math.max(currentYear, parseIsoDate(p.contractEndDate).year) + 2;
      news.push({
        id: rng.uuid(),
        publishedDate: currentDate,
        category: "transfer",
        title: `Renovação automática: ${p.name} estende vínculo!`,
        body: `Ao completar ${p.seasonStats.appearances} jogos na temporada, o contrato de ${p.name} foi renovado automaticamente até ${endYear}.`,
        relatedClubId: p.clubId,
      });
      return {
        ...p,
        contractEndDate: `${endYear}-12-31`,
        autoRenewTriggeredSeason: currentYear,
        morale: clamp(p.morale + 5, 0, 100),
      };
    }

    return p;
  });

  return {
    clubs: [...clubMap.values()],
    players: nextPlayers,
    news,
  };
}

export interface PerformanceBonusResult {
  readonly contracts: readonly TransferContract[];
  readonly clubs: readonly Club[];
  readonly news: readonly NewsHeadline[];
}

/**
 * Evaluates permanent transfer performance bonus clauses (e.g., X appearances or Y goals).
 */
export function evaluateTransferPerformanceBonuses(
  currentDate: string,
  contracts: readonly TransferContract[],
  clubs: readonly Club[],
  players: readonly Player[],
  rng: SeededRng,
): PerformanceBonusResult {
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const news: NewsHeadline[] = [];

  const nextContracts = contracts.map((c) => {
    const bonus = c.performanceBonus;
    if (c.contractType !== "permanent" || !bonus || bonus.paid) {
      return c;
    }
    const player = playerMap.get(c.playerId);
    if (!player) return c;

    const hitApps =
      bonus.minAppearances !== undefined &&
      bonus.minAppearances > 0 &&
      player.seasonStats.appearances >= bonus.minAppearances;
    const hitGoals =
      bonus.minGoals !== undefined &&
      bonus.minGoals > 0 &&
      player.seasonStats.goals >= bonus.minGoals;

    if (!hitApps && !hitGoals) return c;

    const buyer = clubMap.get(c.toClubId);
    const seller = c.fromClubId ? clubMap.get(c.fromClubId) : undefined;
    if (buyer) {
      const canPay = buyer.finances.balance >= bonus.bonusFee;
      clubMap.set(buyer.id, {
        ...buyer,
        finances: {
          ...buyer.finances,
          balance: buyer.finances.balance - bonus.bonusFee,
          totalDebt: canPay ? buyer.finances.totalDebt : buyer.finances.totalDebt + bonus.bonusFee,
        },
      });
    }
    if (seller) {
      clubMap.set(seller.id, {
        ...seller,
        finances: { ...seller.finances, balance: seller.finances.balance + bonus.bonusFee },
      });
    }

    news.push({
      id: rng.uuid(),
      publishedDate: currentDate,
      category: "transfer",
      title: `Meta batida: bônus de ${player.name} pago!`,
      body: `${buyer?.name ?? "Clube"} pagou ${bonus.bonusFee.toLocaleString("pt-BR")} a ${seller?.name ?? "ex-clube"} após meta de ${hitApps ? `${player.seasonStats.appearances} jogos` : `${player.seasonStats.goals} gols`}.`,
      relatedClubId: c.toClubId,
    });

    return {
      ...c,
      performanceBonus: { ...bonus, paid: true },
    };
  });

  return {
    contracts: nextContracts,
    clubs: [...clubMap.values()],
    news,
  };
}

/**
 * Pays sponsorship or Naming Rights performance bonuses (titles, top-4 finish, big matches).
 */
export function paySponsorshipPerformanceBonuses(
  currentDate: string,
  sponsorships: readonly Sponsorship[],
  clubs: readonly Club[],
  clubId: string,
  reasonLabel: string,
  multiplier: number,
  rng: SeededRng,
  slotFilter?: Sponsorship["slot"],
): { clubs: readonly Club[]; news: readonly NewsHeadline[] } {
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const club = clubMap.get(clubId);
  if (!club) return { clubs: [...clubMap.values()], news: [] };

  let totalBonus = 0;
  for (const sp of sponsorships) {
    if (!sp.active || sp.clubId !== clubId || sp.endDate < currentDate) continue;
    if (slotFilter && sp.slot !== slotFilter) continue;
    totalBonus += Math.round(sp.performanceBonus * multiplier);
  }

  if (totalBonus <= 0) return { clubs: [...clubMap.values()], news: [] };

  clubMap.set(clubId, {
    ...club,
    finances: { ...club.finances, balance: club.finances.balance + totalBonus },
  });

  return {
    clubs: [...clubMap.values()],
    news: [
      {
        id: rng.uuid(),
        publishedDate: currentDate,
        category: "award",
        title: `Bônus comercial para o ${club.name}!`,
        body: `Patrocinadores depositaram ${totalBonus.toLocaleString("pt-BR")} por ${reasonLabel}.`,
        relatedClubId: clubId,
      },
    ],
  };
}

