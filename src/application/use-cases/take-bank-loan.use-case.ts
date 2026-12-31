import type { BankLoan } from "@/domain/entities/economy";
import type { GameSave } from "@/domain/entities/save";
import {
  adjustCreditScore,
  evaluateBankCreditProfile,
  getBankCreditTier,
  resolveClubCreditHistory,
} from "@/domain/services/bank-credit-service";
import { createBankCreditEmail } from "@/domain/services/inbox-service";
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

  const profile = evaluateBankCreditProfile(gameSave, clubId);
  const activeLoans = gameSave.world.loans.filter((l) => l.clubId === clubId && l.active);
  if (activeLoans.length >= profile.maxActiveLoans) {
    return {
      ok: false,
      error: `Seu nível de crédito (${profile.tier.label}) permite até ${profile.maxActiveLoans} empréstimo(s) ativo(s). Construa histórico para ampliar o limite.`,
      save: gameSave,
    };
  }

  const natLeague = club.leagueId
    ? gameSave.world.leagues.find((l) => l.id === club.leagueId)
    : null;
  const creditHistory = resolveClubCreditHistory(club, natLeague?.division ?? null);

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
            creditHistory,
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

  const natLeague = club.leagueId
    ? gameSave.world.leagues.find((l) => l.id === club.leagueId)
    : null;
  const division = natLeague?.division ?? null;
  const beforeHistory = resolveClubCreditHistory(club, division);
  const beforeTier = getBankCreditTier(beforeHistory.score);
  const afterHistory = adjustCreditScore(club, division, 65, { repaidDelta: 1 });
  const afterTier = getBankCreditTier(afterHistory.score);

  const clubs = gameSave.world.clubs.map((c) =>
    c.id === clubId
      ? {
          ...c,
          finances: {
            ...c.finances,
            balance: c.finances.balance - loan.remainingBalance,
            totalDebt: Math.max(0, c.finances.totalDebt - loan.remainingBalance),
            creditHistory: afterHistory,
          },
        }
      : c,
  );

  const loans = gameSave.world.loans.map((l) =>
    l.id === loanId ? { ...l, remainingBalance: 0, remainingMonths: 0, active: false } : l,
  );

  const inboxRng = createSeededRng((gameSave.rngState ^ 0x9e3779b1) >>> 0);
  const upgraded = afterTier.level > beforeTier.level;
  const inbox =
    clubId === gameSave.userClubId
      ? [
          ...(gameSave.world.inbox ?? []),
          createBankCreditEmail({
            id: inboxRng.uuid(),
            date: gameSave.currentDate,
            senderName: loan.bankName,
            subject: upgraded
              ? `Novo nível de crédito desbloqueado: ${afterTier.label}!`
              : `Empréstimo quitado — Score elevado para ${afterHistory.score}`,
            body: upgraded
              ? `Parabéns! Ao quitar seu contrato com ${loan.bankName}, o score de crédito do ${club.name} subiu de ${beforeHistory.score} para ${afterHistory.score}/1000. ` +
                `Você agora é "${afterTier.label}" (até ${afterTier.maxActiveLoans} empréstimos ativos e novas linhas com juros menores disponíveis em Finanças).`
              : `O contrato com ${loan.bankName} foi quitado com sucesso. Seu score bancário subiu para ${afterHistory.score}/1000 (${afterTier.label}).`,
          }),
        ].slice(-80)
      : gameSave.world.inbox;

  return {
    ok: true,
    save: {
      ...gameSave,
      world: { ...gameSave.world, clubs, loans, inbox },
    },
  };
}
