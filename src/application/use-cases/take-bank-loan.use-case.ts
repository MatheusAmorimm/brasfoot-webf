import type { BankLoan } from "@/domain/entities/economy";
import type { GameSave } from "@/domain/entities/save";
import type { BankLoanOffer } from "@/domain/services/realistic-offers-service";
import { createSeededRng } from "@/domain/services/seeded-rng";

export interface BankLoanActionResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly save: GameSave;
}

export function takeBankLoan(
  gameSave: GameSave,
  clubId: string,
  offer: BankLoanOffer,
): BankLoanActionResult {
  if (gameSave.gameMode !== "realistic") {
    return { ok: false, error: "Empréstimos bancários estão disponíveis apenas no Modo Realista.", save: gameSave };
  }
  const club = gameSave.world.clubs.find((c) => c.id === clubId);
  if (!club) {
    return { ok: false, error: "Clube não encontrado.", save: gameSave };
  }

  const activeLoans = gameSave.world.loans.filter((l) => l.clubId === clubId && l.active);
  if (activeLoans.length >= 3) {
    return { ok: false, error: "Limite máximo de 3 empréstimos bancários ativos atingido.", save: gameSave };
  }

  const rng = createSeededRng(gameSave.rngState);
  const loan: BankLoan = {
    id: rng.uuid(),
    clubId,
    bankName: offer.bankName,
    principal: offer.principal,
    remainingBalance: offer.principal,
    monthlyInterestRate: offer.monthlyInterestRate,
    monthlyPayment: offer.monthlyPayment,
    remainingMonths: offer.months,
    startDate: gameSave.currentDate,
    active: true,
  };

  const clubs = gameSave.world.clubs.map((c) =>
    c.id === clubId
      ? {
          ...c,
          finances: {
            ...c.finances,
            balance: c.finances.balance + offer.principal,
            totalDebt: c.finances.totalDebt + offer.principal,
          },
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
        loans: [...gameSave.world.loans, loan],
        news: [
          ...gameSave.world.news,
          {
            id: rng.uuid(),
            publishedDate: gameSave.currentDate,
            category: "crisis" as const,
            title: `${club.name} fecha empréstimo com ${offer.bankName}`,
            body: `Crédito de ${offer.principal.toLocaleString("pt-BR")} em ${offer.months} parcelas mensais.`,
            relatedClubId: club.id,
          },
        ].slice(-150),
      },
    },
  };
}

export function repayBankLoan(
  gameSave: GameSave,
  clubId: string,
  loanId: string,
): BankLoanActionResult {
  const club = gameSave.world.clubs.find((c) => c.id === clubId);
  const loan = gameSave.world.loans.find((l) => l.id === loanId && l.clubId === clubId && l.active);
  if (!club || !loan) {
    return { ok: false, error: "Empréstimo ativo não encontrado.", save: gameSave };
  }
  if (club.finances.balance < loan.remainingBalance) {
    return { ok: false, error: "Saldo insuficiente para quitar este empréstimo.", save: gameSave };
  }

  const clubs = gameSave.world.clubs.map((c) =>
    c.id === clubId
      ? {
          ...c,
          finances: {
            ...c.finances,
            balance: c.finances.balance - loan.remainingBalance,
            totalDebt: Math.max(0, c.finances.totalDebt - loan.remainingBalance),
          },
        }
      : c,
  );

  const loans = gameSave.world.loans.map((l) =>
    l.id === loanId ? { ...l, remainingBalance: 0, remainingMonths: 0, active: false } : l,
  );

  return {
    ok: true,
    save: {
      ...gameSave,
      world: { ...gameSave.world, clubs, loans },
    },
  };
}

