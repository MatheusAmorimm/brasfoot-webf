import type { Club } from "@/domain/entities/club";
import type { Player } from "@/domain/entities/player";
import { clamp, parseIsoDate } from "@/domain/services/seeded-rng";

export type MarketListingStatus =
  | "transfer_listed"
  | "loan_listed"
  | "free_agent"
  | "not_listed";

export type WillingnessLevel = "eager" | "open" | "hesitant" | "reluctant";

export type SquadRolePromise = "key" | "starter" | "rotation" | "prospect";

export interface MarketPlayerEvaluation {
  readonly listingStatus: MarketListingStatus;
  readonly willingnessScore: number; // 0-100
  readonly willingnessLevel: WillingnessLevel;
  readonly willingnessReasons: readonly string[];
  readonly askingFeeMin: number;
  readonly askingFeeFair: number;
  readonly loanFeeFair: number;
  readonly demandedWage: number;
  readonly demandedSigningBonus: number;
  readonly contractMonthsRemaining: number;
}

export interface TransferCounterOffer {
  readonly stage: "club" | "player";
  readonly suggestedFee?: number;
  readonly suggestedWage?: number;
  readonly suggestedSigningBonus?: number;
}

export interface TransferNegotiationVerdict {
  readonly accepted: boolean;
  readonly stage: "club" | "player" | "agreed";
  readonly message: string;
  readonly counterOffer?: TransferCounterOffer;
}

function roundMoney(amount: number, step = 10_000): number {
  return Math.max(0, Math.round(amount / step) * step);
}

export function getContractMonthsRemaining(
  contractEndDate: string,
  currentDate: string,
): number {
  const cur = parseIsoDate(currentDate);
  const end = parseIsoDate(contractEndDate);
  return Math.max(0, (end.year - cur.year) * 12 + (end.month - cur.month));
}

export function determineListingStatus(
  player: Player,
  sellerClub: Club | null,
  currentDate: string,
): MarketListingStatus {
  if (!player.clubId || !sellerClub) return "free_agent";

  const isStarter = sellerClub.tactics.starterIds.includes(player.id) || player.isStarter;
  const monthsLeft = getContractMonthsRemaining(player.contractEndDate, currentDate);

  if (!isStarter && player.age <= 22 && player.potential >= player.overall + 4) {
    return "loan_listed";
  }

  if (player.morale < 58 || monthsLeft <= 12 || (!isStarter && player.age >= 27)) {
    return "transfer_listed";
  }

  return "not_listed";
}

function toWillingnessLevel(score: number): WillingnessLevel {
  if (score >= 75) return "eager";
  if (score >= 55) return "open";
  if (score >= 38) return "hesitant";
  return "reluctant";
}

export function evaluateMarketPlayer(
  player: Player,
  sellerClub: Club | null,
  buyerClub: Club,
  currentDate: string,
): MarketPlayerEvaluation {
  const listingStatus = determineListingStatus(player, sellerClub, currentDate);
  const contractMonthsRemaining = sellerClub
    ? getContractMonthsRemaining(player.contractEndDate, currentDate)
    : 0;
  const isStarter = sellerClub
    ? sellerClub.tactics.starterIds.includes(player.id) || player.isStarter
    : false;

  let score = 50;
  const reasons: string[] = [];

  if (listingStatus === "free_agent") {
    score = 86;
    reasons.push("Sem clube, busca novo projeto");
  } else {
    if (listingStatus === "transfer_listed") {
      score += 24;
      reasons.push("Colocado à venda pelo clube");
    } else if (listingStatus === "loan_listed") {
      score += 20;
      reasons.push("Disponível para empréstimo visando minutos");
    }

    const repDiff = buyerClub.reputation - (sellerClub?.reputation ?? 60);
    if (repDiff >= 8) {
      score += Math.min(26, Math.round(repDiff * 1.15));
      reasons.push("Quer atuar em um clube de maior expressão");
    } else if (repDiff <= -10) {
      score -= Math.min(28, Math.round(Math.abs(repDiff) * 1.25));
      reasons.push("Reluta em descer o nível competitivo");
    }

    if (player.morale < 60) {
      score += 14;
      reasons.push("Insatisfeito no elenco atual");
    } else if (player.morale >= 85 && listingStatus === "not_listed") {
      score -= 8;
      reasons.push("Muito satisfeito no clube atual");
    }

    if (!isStarter) {
      score += 10;
      reasons.push("Busca mais minutos em campo");
    }

    if (contractMonthsRemaining <= 6) {
      score += 18;
      reasons.push("Últimos 6 meses de contrato");
    } else if (contractMonthsRemaining <= 12) {
      score += 10;
      reasons.push("Contrato próximo do fim");
    }

    if (player.seasonsAtClub >= 4 && listingStatus === "not_listed") {
      score -= 10;
      reasons.push("Forte identificação com o clube atual");
    }
    if (player.playStyles.includes("leader") && isStarter && listingStatus === "not_listed") {
      score -= 6;
      reasons.push("Liderança consolidada no elenco");
    }
  }

  const willingnessScore = clamp(Math.round(score), 10, 99);
  const willingnessLevel = toWillingnessLevel(willingnessScore);

  if (reasons.length === 0) {
    reasons.push(
      willingnessScore >= 55
        ? "Aberto a ouvir uma boa proposta"
        : "Prefere permanecer no clube atual",
    );
  }

  // Fair asking fee & minimum acceptable fee
  let feeMult = 1.05;
  if (listingStatus === "free_agent") {
    feeMult = 0;
  } else if (listingStatus === "transfer_listed") {
    feeMult = 0.84;
  } else if (listingStatus === "loan_listed") {
    feeMult = 1.02;
  } else if (isStarter && sellerClub && sellerClub.reputation >= buyerClub.reputation) {
    feeMult = 1.2;
  }

  if (listingStatus !== "free_agent") {
    if (contractMonthsRemaining <= 6) feeMult *= 0.65;
    else if (contractMonthsRemaining <= 12) feeMult *= 0.82;
  }

  const askingFeeFair =
    listingStatus === "free_agent" ? 0 : Math.max(50_000, roundMoney(player.marketValue * feeMult));
  const askingFeeMin =
    listingStatus === "free_agent"
      ? 0
      : Math.max(50_000, roundMoney(askingFeeFair * (listingStatus === "transfer_listed" ? 0.88 : 0.92)));
  const loanFeeFair =
    listingStatus === "free_agent"
      ? 0
      : Math.max(
          20_000,
          roundMoney(
            player.marketValue *
              (listingStatus === "loan_listed" ? 0.06 : listingStatus === "transfer_listed" ? 0.1 : 0.14),
            5_000,
          ),
        );

  // Personal terms demanded by player & agent
  const wageDemandFactor =
    willingnessLevel === "eager"
      ? 1.02
      : willingnessLevel === "open"
        ? 1.12
        : willingnessLevel === "hesitant"
          ? 1.24
          : 1.38;
  const freeAgentBonusFactor = listingStatus === "free_agent" ? 1.18 : 1;
  const demandedWage = Math.max(
    5_000,
    roundMoney(player.wage * wageDemandFactor * freeAgentBonusFactor, 1_000),
  );

  const signingBonusBase =
    listingStatus === "free_agent"
      ? Math.max(player.wage * 6, player.marketValue * 0.22)
      : Math.max(player.wage * 3.5, player.marketValue * 0.07);
  const bonusMult =
    willingnessLevel === "eager"
      ? 0.85
      : willingnessLevel === "open"
        ? 1
        : willingnessLevel === "hesitant"
          ? 1.25
          : 1.5;
  const demandedSigningBonus = Math.max(
    20_000,
    roundMoney(signingBonusBase * bonusMult, 10_000),
  );

  return {
    listingStatus,
    willingnessScore,
    willingnessLevel,
    willingnessReasons: reasons,
    askingFeeMin,
    askingFeeFair,
    loanFeeFair,
    demandedWage,
    demandedSigningBonus,
    contractMonthsRemaining,
  };
}

export function evaluateTransferNegotiation(params: {
  readonly player: Player;
  readonly sellerClub: Club | null;
  readonly buyerClub: Club;
  readonly currentDate: string;
  readonly contractType: "permanent" | "loan";
  readonly fee: number;
  readonly installments: number;
  readonly sellOnPercentage: number;
  readonly wageSplitPercentage: number;
  readonly buyOptionFee: number | null;
  readonly hasMandatoryTrigger: boolean;
  readonly performanceBonusFee: number;
  readonly offeredWage: number;
  readonly signingBonus: number;
  readonly contractYears: number;
  readonly squadRole: SquadRolePromise;
}): TransferNegotiationVerdict {
  const {
    player,
    sellerClub,
    buyerClub,
    currentDate,
    contractType,
    fee,
    installments,
    sellOnPercentage,
    wageSplitPercentage,
    buyOptionFee,
    hasMandatoryTrigger,
    performanceBonusFee,
    offeredWage,
    signingBonus,
    contractYears,
    squadRole,
  } = params;

  const evalInfo = evaluateMarketPlayer(player, sellerClub, buyerClub, currentDate);

  // Stage 1: Seller Club Negotiation (skipped for free agents)
  if (evalInfo.listingStatus !== "free_agent" && sellerClub) {
    if (contractType === "loan") {
      if (evalInfo.listingStatus === "not_listed" && !hasMandatoryTrigger && fee < evalInfo.loanFeeFair) {
        return {
          accepted: false,
          stage: "club",
          message: `${sellerClub.name} não pretende emprestar ${player.name} sem boa compensação ou obrigação de compra.`,
          counterOffer: {
            stage: "club",
            suggestedFee: roundMoney(evalInfo.loanFeeFair * 1.15, 5_000),
          },
        };
      }
      if (wageSplitPercentage < 60 && evalInfo.listingStatus !== "loan_listed") {
        return {
          accepted: false,
          stage: "club",
          message: `${sellerClub.name} exige que você arque com pelo menos 60% do salário no empréstimo.`,
          counterOffer: {
            stage: "club",
            suggestedFee: evalInfo.loanFeeFair,
          },
        };
      }
      const minLoanFee = hasMandatoryTrigger ? evalInfo.loanFeeFair * 0.65 : evalInfo.loanFeeFair * 0.85;
      if (fee < minLoanFee || (buyOptionFee !== null && buyOptionFee > 0 && buyOptionFee < evalInfo.askingFeeMin * 0.72)) {
        return {
          accepted: false,
          stage: "club",
          message: `${sellerClub.name} recusou a taxa de empréstimo e enviou uma contraproposta.`,
          counterOffer: {
            stage: "club",
            suggestedFee: evalInfo.loanFeeFair,
          },
        };
      }
    } else {
      const sellOnCredit = (sellOnPercentage / 100) * evalInfo.askingFeeFair * 0.35;
      const bonusCredit = performanceBonusFee * 0.35;
      const installmentPenalty = installments >= 12 ? 0.91 : installments >= 6 ? 0.95 : installments >= 3 ? 0.98 : 1;
      const effectiveOffer = (fee + sellOnCredit + bonusCredit) * installmentPenalty;

      if (effectiveOffer < evalInfo.askingFeeMin) {
        const needed = Math.max(
          evalInfo.askingFeeMin,
          roundMoney(evalInfo.askingFeeFair / installmentPenalty - sellOnCredit - bonusCredit),
        );
        return {
          accepted: false,
          stage: "club",
          message: `${sellerClub.name} achou a proposta baixa por ${player.name} e fez uma contraproposta.`,
          counterOffer: {
            stage: "club",
            suggestedFee: needed,
          },
        };
      }
    }
  }

  // Stage 2: Player & Agent Personal Terms (Wage, Signing Bonus / Luvas, Role, Years)
  const roleAdjust =
    squadRole === "key"
      ? 0.92
      : squadRole === "starter"
        ? 0.97
        : squadRole === "rotation"
          ? 1.07
          : 1.15;
  const yearsAdjust = contractYears >= 5 ? 1.06 : contractYears === 1 ? 1.08 : 1;
  const luvasOffsetPerMonth = (signingBonus / Math.max(12, contractYears * 12)) * 0.65;

  const adjustedWageDemand = Math.max(
    5_000,
    roundMoney(evalInfo.demandedWage * roleAdjust * yearsAdjust, 1_000),
  );
  const effectiveMonthlyPackage = offeredWage + luvasOffsetPerMonth;

  if (evalInfo.willingnessScore < 26 && signingBonus < evalInfo.demandedSigningBonus * 1.3) {
    return {
      accepted: false,
      stage: "player",
      message: `${player.name} não tem interesse em deixar o clube agora, a menos que receba luvas e salário muito acima do mercado.`,
      counterOffer: {
        stage: "player",
        suggestedWage: roundMoney(adjustedWageDemand * 1.12, 1_000),
        suggestedSigningBonus: roundMoney(evalInfo.demandedSigningBonus * 1.35, 10_000),
      },
    };
  }

  if (effectiveMonthlyPackage < adjustedWageDemand * 0.93) {
    return {
      accepted: false,
      stage: "player",
      message: `${player.name} recusou os termos salariais e pediu mais salário ou luvas maiores na assinatura.`,
      counterOffer: {
        stage: "player",
        suggestedWage: adjustedWageDemand,
        suggestedSigningBonus: Math.max(signingBonus, evalInfo.demandedSigningBonus),
      },
    };
  }

  if (signingBonus < evalInfo.demandedSigningBonus * 0.55 && offeredWage < adjustedWageDemand * 1.1) {
    return {
      accepted: false,
      stage: "player",
      message: `O empresário de ${player.name} pediu um valor maior de luvas para fechar o contrato.`,
      counterOffer: {
        stage: "player",
        suggestedWage: Math.max(offeredWage, adjustedWageDemand),
        suggestedSigningBonus: evalInfo.demandedSigningBonus,
      },
    };
  }

  return {
    accepted: true,
    stage: "agreed",
    message: `${player.name} aceitou os termos e assinou contrato com o ${buyerClub.name}!`,
  };
}
