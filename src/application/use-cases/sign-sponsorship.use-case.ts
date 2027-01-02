import type { Sponsorship } from "@/domain/entities/economy";
import type { GameSave } from "@/domain/entities/save";
import {
  SPONSOR_SLOT_LABELS_PT,
  type SponsorOffer,
} from "@/domain/services/realistic-offers-service";
import { createSeededRng } from "@/domain/services/seeded-rng";

export interface SignSponsorshipResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly save: GameSave;
}

export function signSponsorship(
  gameSave: GameSave,
  clubId: string,
  offer: SponsorOffer,
): SignSponsorshipResult {
  if (gameSave.gameMode !== "realistic") {
    return {
      ok: false,
      error: "Contratos comerciais e Naming Rights estão disponíveis apenas no Modo Realista.",
      save: gameSave,
    };
  }
  const club = gameSave.world.clubs.find((c) => c.id === clubId);
  if (!club) {
    return { ok: false, error: "Clube não encontrado.", save: gameSave };
  }

  const rng = createSeededRng(gameSave.rngState);
  const signingBonus = Math.round(offer.annualValue * 0.15);

  const updatedExisting = gameSave.world.sponsorships.map((sp) =>
    sp.clubId === clubId && sp.slot === offer.slot && sp.active
      ? { ...sp, active: false }
      : sp,
  );

  const newContract: Sponsorship = {
    id: rng.uuid(),
    clubId,
    slot: offer.slot,
    sponsorName: offer.sponsorName,
    annualValue: offer.annualValue,
    performanceBonus: offer.performanceBonus,
    goal: offer.goal,
    startDate: offer.startDate,
    endDate: offer.endDate,
    active: true,
  };

  const clubs = gameSave.world.clubs.map((c) =>
    c.id === clubId
      ? {
          ...c,
          stadiumNamingRights:
            offer.slot === "naming_rights" ? offer.sponsorName : c.stadiumNamingRights,
          finances: {
            ...c.finances,
            balance: c.finances.balance + signingBonus,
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
        sponsorships: [...updatedExisting, newContract],
        news: [
          ...gameSave.world.news,
          {
            id: rng.uuid(),
            publishedDate: gameSave.currentDate,
            category: "transfer" as const,
            title: `${club.name} anuncia ${offer.sponsorName} (${SPONSOR_SLOT_LABELS_PT[offer.slot]})`,
            body:
              `Acordo por ${offer.durationYears} ano(s) com bônus de assinatura de ${signingBonus.toLocaleString("pt-BR")}.` +
              (offer.goal ? ` Meta acordada: ${offer.goal.title}.` : ""),
            relatedClubId: club.id,
          },
        ].slice(-150),
      },
    },
  };
}

