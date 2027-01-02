import type { StadiumProject, TemporaryStadiumLease } from "@/domain/entities/club";
import type { GameSave } from "@/domain/entities/save";
import { createSeededRng } from "@/domain/services/seeded-rng";
import {
  buildProjectTitle,
  generateTemporaryVenueOffers,
  getEffectiveStadiumProfile,
  quoteStadiumProject,
  type StadiumRenovationRequest,
} from "@/domain/services/stadium-renovation-service";

export interface StartStadiumRenovationInput extends StadiumRenovationRequest {
  readonly temporaryVenueId?: string;
}

export interface StadiumRenovationResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly save: GameSave;
  readonly toast?: string;
}

export function startStadiumRenovation(
  gameSave: GameSave,
  clubId: string,
  input: StartStadiumRenovationInput,
): StadiumRenovationResult {
  const club = gameSave.world.clubs.find((c) => c.id === clubId);
  if (!club) {
    return { ok: false, error: "Clube não encontrado.", save: gameSave };
  }

  const profile = getEffectiveStadiumProfile(club);
  if (profile.activeProject) {
    return {
      ok: false,
      error: "Já existe uma obra em andamento no estádio. Aguarde a conclusão para iniciar outra.",
      save: gameSave,
    };
  }

  const quote = quoteStadiumProject(club, input, gameSave.currentDate);
  if (!quote.valid) {
    return { ok: false, error: quote.error ?? "Projeto de obra inválido.", save: gameSave };
  }
  if (club.finances.balance < quote.totalCost) {
    return {
      ok: false,
      error: `Saldo insuficiente para contratar a obra (orçamento: R$ ${quote.totalCost.toLocaleString("pt-BR")}).`,
      save: gameSave,
    };
  }

  const rng = createSeededRng(gameSave.rngState);
  let temporaryLease: TemporaryStadiumLease | null = null;
  if (quote.requiresRelocation && input.temporaryVenueId) {
    const offers = generateTemporaryVenueOffers(gameSave, club);
    const chosen = offers.find((o) => o.venueId === input.temporaryVenueId);
    if (chosen) {
      temporaryLease = {
        venueId: chosen.venueId,
        venueName: chosen.venueName,
        ownerClubName: chosen.ownerClubName,
        capacity: chosen.capacity,
        matchFee: chosen.matchFee,
        gateSharePercent: chosen.gateSharePercent,
        startDate: gameSave.currentDate,
        endDate: quote.completionDate,
      };
    }
  }

  const title = buildProjectTitle({
    targetSeatsAdded: quote.finalCapacity - club.stadiumCapacity,
    targetShopsAdded: quote.finalShopsCount - profile.foodShopsCount,
    targetVipBoxesAdded: quote.finalVipBoxesCount - profile.vipBoxesCount,
    targetPitchType: quote.pitchCost > 0 ? input.targetPitchType : undefined,
    targetMaterialTier: quote.materialCost > 0 ? input.targetMaterialTier : undefined,
  });

  const activeProject: StadiumProject = {
    id: rng.uuid(),
    title,
    contractorId: quote.contractor.id,
    contractorName: quote.contractor.name,
    contractorTier: quote.contractor.tier,
    targetSeatsAdded: quote.finalCapacity - club.stadiumCapacity,
    targetShopsAdded: quote.finalShopsCount - profile.foodShopsCount,
    targetVipBoxesAdded: quote.finalVipBoxesCount - profile.vipBoxesCount,
    targetPitchType: quote.pitchCost > 0 ? input.targetPitchType : undefined,
    targetMaterialTier: quote.materialCost > 0 ? input.targetMaterialTier : undefined,
    totalCost: quote.totalCost,
    startDate: gameSave.currentDate,
    completionDate: quote.completionDate,
    durationDays: quote.durationDays,
    requiresRelocation: quote.requiresRelocation,
  };

  const clubs = gameSave.world.clubs.map((c) =>
    c.id === clubId
      ? {
          ...c,
          finances: {
            ...c.finances,
            balance: c.finances.balance - quote.totalCost,
          },
          stadiumProfile: {
            ...profile,
            activeProject,
            temporaryLease,
          },
        }
      : c,
  );

  const venueNote = quote.requiresRelocation
    ? temporaryLease
      ? ` Jogos em casa serão realizados em ${temporaryLease.venueName}.`
      : " Negocie um estádio temporário para os jogos em casa durante a reforma."
    : " O estádio permanecerá aberto durante os trabalhos.";

  const nextNews = [
    ...gameSave.world.news,
    {
      id: rng.uuid(),
      publishedDate: gameSave.currentDate,
      category: "season_transition" as const,
      title: `${club.name} inicia obras no estádio (${quote.durationDays} dias)!`,
      body: `${quote.contractor.name} foi contratada para: ${title}. Previsão de entrega: ${quote.completionDate}.${venueNote}`,
      relatedClubId: club.id,
    },
  ].slice(-150);

  const nextInbox = [
    ...(gameSave.world.inbox ?? []),
    {
      id: rng.uuid(),
      date: gameSave.currentDate,
      category: "board" as const,
      senderName: "Departamento de Obras",
      senderRole: "Patrimônio & Infraestrutura",
      subject: `Obra iniciada: ${title}`,
      body: `Contrato assinado com ${quote.contractor.name} por R$ ${quote.totalCost.toLocaleString("pt-BR")} (prazo: ${quote.durationDays} dias, entrega prevista em ${quote.completionDate}).${venueNote}`,
      read: false,
      actionStatus: "none" as const,
    },
  ].slice(-80);

  return {
    ok: true,
    toast: quote.requiresRelocation && !temporaryLease
      ? `Obra iniciada (${quote.durationDays} dias)! Negocie um estádio temporário.`
      : `Obra iniciada com ${quote.contractor.name} (${quote.durationDays} dias)!`,
    save: {
      ...gameSave,
      rngState: rng.state,
      world: {
        ...gameSave.world,
        clubs,
        news: nextNews,
        inbox: nextInbox,
      },
    },
  };
}

export function negotiateTemporaryStadiumLease(
  gameSave: GameSave,
  clubId: string,
  venueId: string,
): StadiumRenovationResult {
  const club = gameSave.world.clubs.find((c) => c.id === clubId);
  if (!club) {
    return { ok: false, error: "Clube não encontrado.", save: gameSave };
  }
  const profile = getEffectiveStadiumProfile(club);
  if (!profile.activeProject || !profile.activeProject.requiresRelocation) {
    return {
      ok: false,
      error: "Não há obra com interdição ativa para negociar estádio temporário.",
      save: gameSave,
    };
  }

  const offers = generateTemporaryVenueOffers(gameSave, club);
  const chosen = offers.find((o) => o.venueId === venueId);
  if (!chosen) {
    return {
      ok: false,
      error: "Estádio selecionado não está disponível para aluguel.",
      save: gameSave,
    };
  }

  const lease: TemporaryStadiumLease = {
    venueId: chosen.venueId,
    venueName: chosen.venueName,
    ownerClubName: chosen.ownerClubName,
    capacity: chosen.capacity,
    matchFee: chosen.matchFee,
    gateSharePercent: chosen.gateSharePercent,
    startDate: gameSave.currentDate,
    endDate: profile.activeProject.completionDate,
  };

  const clubs = gameSave.world.clubs.map((c) =>
    c.id === clubId
      ? {
          ...c,
          stadiumProfile: {
            ...profile,
            temporaryLease: lease,
          },
        }
      : c,
  );

  const rng = createSeededRng(gameSave.rngState);
  return {
    ok: true,
    toast: `Contrato fechado! Jogos em casa em ${chosen.venueName} durante a obra.`,
    save: {
      ...gameSave,
      rngState: rng.state,
      world: {
        ...gameSave.world,
        clubs,
        news: [
          ...gameSave.world.news,
          {
            id: rng.uuid(),
            publishedDate: gameSave.currentDate,
            category: "season_transition" as const,
            title: `${club.name} mandará jogos em ${chosen.venueName}`,
            body: `Durante as obras do estádio próprio, o clube fechou acordo com ${chosen.ownerClubName} (taxa fixa R$ ${chosen.matchFee.toLocaleString("pt-BR")} + ${chosen.gateSharePercent}% da renda).`,
            relatedClubId: club.id,
          },
        ].slice(-150),
      },
    },
  };
}
