import type {
  MandatoryBuyTrigger,
  TransferContract,
  TransferPerformanceBonus,
} from "@/domain/entities/economy";
import type { NewsHeadline } from "@/domain/entities/award";
import type { GameSave } from "@/domain/entities/save";
import { createSeededRng } from "@/domain/services/seeded-rng";

export interface NegotiateTransferInput {
  readonly playerId: string;
  readonly toClubId: string;
  readonly contractType: "permanent" | "loan";
  readonly fee: number;
  readonly installments?: number;
  readonly sellOnPercentage?: number;
  readonly wageSplitPercentage?: number;
  readonly buyOptionFee?: number | null;
  readonly releaseClauseDomestic?: number | null;
  readonly releaseClauseInternational?: number | null;
  readonly goalBonus?: number;
  readonly assistBonus?: number;
  readonly autoRenewMinAppearances?: number | null;
  readonly performanceBonus?: Omit<TransferPerformanceBonus, "paid"> | null;
  readonly mandatoryBuyTrigger?: Omit<
    MandatoryBuyTrigger,
    "currentAppearances" | "currentGoals"
  > | null;
}

export interface NegotiateTransferResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly save: GameSave;
  readonly contract?: TransferContract;
}

export function negotiateTransfer(
  gameSave: GameSave,
  input: NegotiateTransferInput,
): NegotiateTransferResult {
  const rng = createSeededRng(gameSave.rngState);
  const player = gameSave.world.players.find((p) => p.id === input.playerId);
  if (!player) return { ok: false, error: "Jogador não encontrado.", save: gameSave };

  const buyer = gameSave.world.clubs.find((c) => c.id === input.toClubId);
  if (!buyer) return { ok: false, error: "Clube comprador não encontrado.", save: gameSave };

  // Enforce active transferban in Realistic mode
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

  const installments = gameSave.gameMode === "realistic" ? Math.max(1, input.installments ?? 1) : 1;
  const upfront = installments > 1 ? Math.round(input.fee * 0.4) : input.fee;
  if (buyer.finances.balance < upfront) {
    return {
      ok: false,
      error: `Saldo insuficiente em ${buyer.name} para a entrada de ${upfront}.`,
      save: gameSave,
    };
  }

  const remainingInstallments = installments > 1 ? installments - 1 : 0;
  const installmentAmount =
    remainingInstallments > 0 ? Math.round((input.fee - upfront) / remainingInstallments) : 0;

  const fromClubId = player.clubId;
  const contract: TransferContract = {
    id: rng.uuid(),
    playerId: player.id,
    fromClubId,
    toClubId: buyer.id,
    contractType: input.contractType,
    totalFee: input.fee,
    remainingInstallments,
    installmentAmount,
    sellOnPercentage: input.sellOnPercentage ?? 0,
    wageSplitPercentage: input.wageSplitPercentage ?? 100,
    buyOptionFee: input.buyOptionFee ?? null,
    mandatoryBuyTrigger: input.mandatoryBuyTrigger
      ? {
          ...input.mandatoryBuyTrigger,
          currentAppearances: 0,
          currentGoals: 0,
        }
      : null,
    performanceBonus: input.performanceBonus
      ? { ...input.performanceBonus, paid: false }
      : null,
    status: remainingInstallments > 0 || input.contractType === "loan" ? "active" : "completed",
    createdDate: gameSave.currentDate,
  };

  // Sell-on clause: if the selling club bought this player with a sell-on % owed to a former club
  let sellOnClubId: string | null = null;
  let sellOnPayout = 0;
  const sellOnNews: NewsHeadline[] = [];
  if (input.contractType === "permanent" && fromClubId && upfront > 0) {
    const prevContract = [...gameSave.world.contracts]
      .reverse()
      .find(
        (c) =>
          c.playerId === player.id &&
          c.contractType === "permanent" &&
          c.toClubId === fromClubId &&
          c.fromClubId !== null &&
          c.fromClubId !== buyer.id &&
          c.sellOnPercentage > 0,
      );
    if (prevContract && prevContract.fromClubId) {
      sellOnClubId = prevContract.fromClubId;
      sellOnPayout = Math.round(upfront * (prevContract.sellOnPercentage / 100));
      const beneficiary = gameSave.world.clubs.find((c) => c.id === sellOnClubId);
      if (sellOnPayout > 0 && beneficiary) {
        sellOnNews.push({
          id: rng.uuid(),
          publishedDate: gameSave.currentDate,
          category: "transfer",
          title: `Cláusula de revenda rende ${sellOnPayout.toLocaleString("pt-BR")} ao ${beneficiary.name}`,
          body: `Pela venda de ${player.name}, ${beneficiary.name} recebeu ${prevContract.sellOnPercentage}% previstos em contrato.`,
          relatedClubId: beneficiary.id,
        });
      }
    }
  }

  const clubs = gameSave.world.clubs.map((c) => {
    if (c.id === buyer.id) {
      return {
        ...c,
        finances: { ...c.finances, balance: c.finances.balance - upfront },
      };
    }
    if (fromClubId && c.id === fromClubId) {
      return {
        ...c,
        finances: { ...c.finances, balance: c.finances.balance + (upfront - sellOnPayout) },
      };
    }
    if (sellOnClubId && c.id === sellOnClubId && sellOnPayout > 0) {
      return {
        ...c,
        finances: { ...c.finances, balance: c.finances.balance + sellOnPayout },
      };
    }
    return c;
  });

  const players = gameSave.world.players.map((p) => {
    if (p.id !== player.id) return p;
    return {
      ...p,
      clubId: buyer.id,
      loanFromClubId: input.contractType === "loan" ? fromClubId : null,
      seasonsAtClub: 0,
      releaseClauseDomestic:
        input.releaseClauseDomestic !== undefined
          ? input.releaseClauseDomestic
          : p.releaseClauseDomestic,
      releaseClauseInternational:
        input.releaseClauseInternational !== undefined
          ? input.releaseClauseInternational
          : p.releaseClauseInternational,
      goalBonus: input.goalBonus !== undefined ? input.goalBonus : p.goalBonus,
      assistBonus: input.assistBonus !== undefined ? input.assistBonus : p.assistBonus,
      autoRenewMinAppearances:
        input.autoRenewMinAppearances !== undefined
          ? input.autoRenewMinAppearances
          : p.autoRenewMinAppearances,
    };
  });

  return {
    ok: true,
    contract,
    save: {
      ...gameSave,
      rngState: rng.state,
      world: {
        ...gameSave.world,
        clubs,
        players,
        contracts: [...gameSave.world.contracts, contract],
        news: [
          ...gameSave.world.news,
          {
            id: rng.uuid(),
            publishedDate: gameSave.currentDate,
            category: "transfer" as const,
            title:
              input.contractType === "loan"
                ? `${buyer.name} acerta empréstimo de ${player.name}`
                : `${buyer.name} contrata ${player.name}`,
            body: `Negociação registrada no valor de ${input.fee.toLocaleString("pt-BR")}.`,
            relatedClubId: buyer.id,
          },
          ...sellOnNews,
        ].slice(-150),
      },
    },
  };
}

