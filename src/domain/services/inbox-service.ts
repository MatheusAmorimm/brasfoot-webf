import type { ManagerEmail, StadiumEventOffer } from "@/domain/entities/inbox";
import type { GameSave } from "@/domain/entities/save";
import { evaluateBankCreditProfile } from "@/domain/services/bank-credit-service";
import { evaluateClubMomentum } from "@/domain/services/club-progression-service";
import {
  estimateStadiumEventRevenue,
  generateSponsorOffersBySlot,
  getAvailableStadiumEvents,
  getSuggestedFreeEventDates,
  SPONSOR_SLOT_LABELS_PT,
} from "@/domain/services/realistic-offers-service";
import { addDays, createSeededRng } from "@/domain/services/seeded-rng";

const PROMOTERS_BY_TIER: Readonly<Record<1 | 2 | 3 | 4 | 5, readonly string[]>> = {
  1: ["Eventos do Bairro", "Produtora Comunitária", "Vila Viva Promoções"],
  2: ["Produtora Regional Sul", "Palco Aberto Eventos", "Conexão Cultural"],
  3: ["LiveStage Brasil", "ShowTime Nacional", "Arena Produções"],
  4: ["Continental Live", "Prime Concerts", "Vortex Touring"],
  5: ["Global Arena Live", "WorldStage Entertainment", "Apex Mega Events"],
};

const MAX_INBOX_EMAILS = 80;

function formatCurrencyCompact(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  });
}

export function createBankCreditEmail(params: {
  readonly id: string;
  readonly date: string;
  readonly subject: string;
  readonly body: string;
  readonly senderName?: string;
}): ManagerEmail {
  return {
    id: params.id,
    date: params.date,
    senderName: params.senderName ?? "Central de Crédito Esportivo",
    senderRole: "Relacionamento Bancário",
    subject: params.subject,
    body: params.body,
    category: "bank_credit",
    read: false,
    actionStatus: "none",
    expiresOnDate: null,
    sponsorOffer: null,
    eventOffer: null,
  };
}

export function createInitialInboxEmails(save: GameSave): readonly ManagerEmail[] {
  const club = save.world.clubs.find((c) => c.id === save.userClubId);
  if (!club) return [];

  const rng = createSeededRng((save.rngState ^ 0x4f1bbcdc) >>> 0);
  const emails: ManagerEmail[] = [];

  if (save.gameMode === "realistic") {
    const momentum = evaluateClubMomentum(save, club.id);
    const credit = evaluateBankCreditProfile(save, club.id);
    const natLeague = club.leagueId
      ? save.world.leagues.find((l) => l.id === club.leagueId)
      : null;
    const isSmallOrLower =
      momentum.commercialAppeal < 40 ||
      club.leagueId === null ||
      (natLeague !== null && natLeague !== undefined && natLeague.division >= 3);

    const managerLabel = save.managerName ?? club.coachName;
    if (isSmallOrLower) {
      emails.push({
        id: rng.uuid(),
        date: save.currentDate,
        senderName: "Presidência",
        senderRole: `Presidente · ${club.name}`,
        subject: `Boas-vindas ao comando do ${club.name}`,
        body:
          `Prezado Técnico ${managerLabel}, é uma honra tê-lo à frente do ${club.name}. ` +
          `Estamos começando sem patrocínios comerciais ativos e sem propostas de eventos no estádio — ` +
          `nossa visibilidade ainda é regional. Nos bancos, nosso perfil é "${credit.tier.label}" (score ${credit.score}/1000). ` +
          `Conquiste vitórias, suba de divisão e construa nome para que marcas, produtoras e bancos maiores procurem o clube pela Caixa de Entrada.`,
        category: "welcome",
        read: false,
        actionStatus: "none",
      });
    } else {
      emails.push({
        id: rng.uuid(),
        date: save.currentDate,
        senderName: "Presidência",
        senderRole: `Presidente · ${club.name}`,
        subject: `Bem-vindo ao ${club.name} — Diretrizes da Temporada`,
        body:
          `Prezado Técnico ${managerLabel}, nossa torcida espera grandes conquistas nesta temporada. ` +
          `O departamento comercial já recebeu propostas iniciais na sua Caixa de Entrada. ` +
          `Nosso relacionamento bancário começa em "${credit.tier.label}" (score ${credit.score}/1000). Bom trabalho!`,
        category: "welcome",
        read: false,
        actionStatus: "none",
      });

      if (momentum.commercialAppeal >= 48) {
        const groups = generateSponsorOffersBySlot(club, save.currentDate, momentum);
        const master = groups.find((g) => g.slot === "master")?.offers[0];
        const sleeve = groups.find((g) => g.slot === "sleeve")?.offers[1];
        for (const offer of [master, sleeve]) {
          if (!offer) continue;
          emails.push({
            id: rng.uuid(),
            date: save.currentDate,
            senderName: offer.sponsorName,
            senderRole: "Diretoria Comercial",
            subject: `Proposta de ${SPONSOR_SLOT_LABELS_PT[offer.slot]}: ${offer.sponsorName}`,
            body:
              `A ${offer.sponsorName} tem interesse em estampar sua marca no ${club.name} ` +
              `(${SPONSOR_SLOT_LABELS_PT[offer.slot]}). Oferecemos ${formatCurrencyCompact(offer.annualValue)}/ano ` +
              `por ${offer.durationYears} ano(s), além de bônus de ${formatCurrencyCompact(offer.performanceBonus)} por metas esportivas.` +
              (offer.goal
                ? `\n\nMeta exigida pelo patrocinador: ${offer.goal.title} — ${offer.goal.description}`
                : ""),
            category: "sponsor_offer",
            read: false,
            actionStatus: "pending",
            expiresOnDate: addDays(save.currentDate, 28),
            sponsorOffer: offer,
          });
        }
      }
    }
  } else {
    emails.push({
      id: rng.uuid(),
      date: save.currentDate,
      senderName: "Presidência",
      senderRole: `Presidente · ${club.name}`,
      subject: `Boas-vindas ao comando do ${club.name}`,
      body:
        `Bem-vindo ao ${club.name}! No Modo Padrão você pode focar diretamente em elenco, táticas e resultados em campo. ` +
        `Acompanhe esta Caixa de Entrada para recados da diretoria e novidades da temporada.`,
      category: "welcome",
      read: false,
      actionStatus: "none",
    });
  }

  return emails;
}

export function generatePeriodicInboxOffers(
  save: GameSave,
  currentDate: string,
  monthChanged: boolean,
): readonly ManagerEmail[] {
  const existing = save.world.inbox ?? [];
  const club = save.world.clubs.find((c) => c.id === save.userClubId);
  if (!club) return existing;

  // 1. Expire outdated pending proposals
  const updated: ManagerEmail[] = existing.map((mail) =>
    mail.actionStatus === "pending" &&
    mail.expiresOnDate &&
    mail.expiresOnDate < currentDate
      ? { ...mail, actionStatus: "expired" as const }
      : mail,
  );

  if (save.gameMode !== "realistic") {
    return updated.slice(-MAX_INBOX_EMAILS);
  }

  const rng = createSeededRng((save.rngState ^ 0x27d4eb2d) >>> 0);
  const momentum = evaluateClubMomentum(save, club.id);

  // 2. Dynamic Sponsor Offers (arrive organically via e-mail)
  const pendingSponsors = updated.filter(
    (m) => m.category === "sponsor_offer" && m.actionStatus === "pending",
  );
  const playedCount = momentum.formResults.length;
  const sponsorEligible =
    pendingSponsors.length < 3 &&
    (momentum.commercialAppeal >= 35 || playedCount >= 2);
  const sponsorChance = monthChanged
    ? momentum.status === "hot"
      ? 0.9
      : momentum.status === "rising"
        ? 0.72
        : momentum.status === "cold"
          ? 0.25
          : 0.45
    : momentum.status === "hot"
      ? 0.28
      : 0.14;

  if (sponsorEligible && rng.next() < sponsorChance) {
    const groups = generateSponsorOffersBySlot(club, currentDate, momentum);
    const eligibleGroups = groups.filter((g) => {
      if (g.slot === "naming_rights") {
        return momentum.stadiumTier.level >= 2 && momentum.commercialAppeal >= 35;
      }
      return true;
    });

    // Prefer empty slots first
    const activeSlots = new Set(
      save.world.sponsorships
        .filter((sp) => sp.clubId === club.id && sp.active)
        .map((sp) => sp.slot),
    );
    const pendingSlots = new Set(
      pendingSponsors.map((m) => m.sponsorOffer?.slot).filter(Boolean),
    );
    const preferred = eligibleGroups.filter(
      (g) => !activeSlots.has(g.slot) && !pendingSlots.has(g.slot),
    );
    const pool = preferred.length > 0 ? preferred : eligibleGroups;
    const chosenGroup = pool[Math.floor(rng.next() * pool.length)];

    if (chosenGroup && chosenGroup.offers.length > 0) {
      const offerIndex = Math.floor(rng.next() * chosenGroup.offers.length);
      const rawOffer = chosenGroup.offers[offerIndex]!;
      const uniqueOffer = {
        ...rawOffer,
        id: `${rawOffer.id}-${rng.uuid().slice(0, 8)}`,
        startDate: currentDate,
        endDate: addDays(currentDate, rawOffer.durationYears * 365),
      };
      updated.push({
        id: rng.uuid(),
        date: currentDate,
        senderName: uniqueOffer.sponsorName,
        senderRole: `Patrocínio · ${uniqueOffer.tierLabel}`,
        subject: `Nova proposta (${SPONSOR_SLOT_LABELS_PT[uniqueOffer.slot]}): ${uniqueOffer.sponsorName}`,
        body:
          `Olá, professor! Acompanhamos a fase do ${club.name} (${momentum.statusLabel}) ` +
          `e gostaríamos de propor parceria para ${SPONSOR_SLOT_LABELS_PT[uniqueOffer.slot]}. ` +
          `Valor fixo de ${formatCurrencyCompact(uniqueOffer.annualValue)}/ano por ${uniqueOffer.durationYears} ano(s), ` +
          `com bônus de ${formatCurrencyCompact(uniqueOffer.performanceBonus)} por metas atingidas.` +
          (uniqueOffer.goal
            ? `\n\nMeta exigida pelo patrocinador: ${uniqueOffer.goal.title} — ${uniqueOffer.goal.description}`
            : ""),
        category: "sponsor_offer",
        read: false,
        actionStatus: "pending",
        expiresOnDate: addDays(currentDate, 24),
        sponsorOffer: uniqueOffer,
      });
    }
  }

  // 3. Dynamic Stadium Event Proposals (arrive organically via e-mail)
  const pendingEvents = updated.filter(
    (m) => m.category === "stadium_event_offer" && m.actionStatus === "pending",
  );
  const eventEligible =
    pendingEvents.length < 2 &&
    (momentum.stadiumTier.level >= 2 || (playedCount >= 2 && momentum.commercialAppeal >= 22));
  const eventChance = monthChanged
    ? momentum.stadiumTier.level >= 3
      ? 0.7
      : 0.45
    : 0.14;

  if (eventEligible && rng.next() < eventChance) {
    const { unlocked } = getAvailableStadiumEvents(club, momentum);
    const freeDates = getSuggestedFreeEventDates(save, club.id, 4);
    if (unlocked.length > 0 && freeDates.length > 0) {
      const preset = unlocked[Math.floor(rng.next() * unlocked.length)]!;
      const suggestedDate = freeDates[Math.floor(rng.next() * freeDates.length)]!;
      const revenue = estimateStadiumEventRevenue(club, preset, momentum);
      const promoters = PROMOTERS_BY_TIER[momentum.stadiumTier.level];
      const promoterName = promoters[Math.floor(rng.next() * promoters.length)]!;
      const eventOffer: StadiumEventOffer = {
        id: `evt-offer-${rng.uuid().slice(0, 8)}`,
        presetId: preset.id,
        promoterName,
        eventName: preset.name,
        eventType: preset.eventType,
        suggestedDate,
        revenue,
        pitchWear: preset.pitchWear,
        minStadiumLevel: preset.minStadiumLevel,
      };
      updated.push({
        id: rng.uuid(),
        date: currentDate,
        senderName: promoterName,
        senderRole: "Produtora de Eventos",
        subject: `Proposta de evento no estádio: ${preset.name}`,
        body:
          `Queremos realizar "${preset.name}" em ${club.stadiumNamingRights ?? club.stadiumName} ` +
          `na data livre de ${suggestedDate.split("-").reverse().join("/")}. ` +
          `Receita garantida ao clube de ${formatCurrencyCompact(revenue)}, com desgaste estimado de ${preset.pitchWear}% no gramado.`,
        category: "stadium_event_offer",
        read: false,
        actionStatus: "pending",
        expiresOnDate: addDays(currentDate, 20),
        eventOffer,
      });
    }
  }

  // 4. Incoming interest for players listed for sale or loan
  const listedPlayers = save.world.players.filter(
    (p) =>
      p.clubId === club.id &&
      !p.isYouth &&
      (p.transferListing === "sale" || p.transferListing === "loan"),
  );
  if (listedPlayers.length > 0 && rng.next() < (monthChanged ? 0.65 : 0.2)) {
    const target = listedPlayers[Math.floor(rng.next() * listedPlayers.length)]!;
    const interestedClub = save.world.clubs.find(
      (c) => c.id !== club.id && c.regionId === club.regionId,
    );
    if (interestedClub) {
      const isLoan = target.transferListing === "loan";
      const approxValue = Math.round(target.marketValue * (isLoan ? 0.14 : 0.92));
      updated.push({
        id: rng.uuid(),
        date: currentDate,
        senderName: interestedClub.name,
        senderRole: "Diretoria de Futebol",
        subject: isLoan
          ? `Interesse por empréstimo: ${target.name}`
          : `Sondagem por compra: ${target.name}`,
        body:
          `Prezado Técnico ${save.managerName ?? club.coachName}, o ${interestedClub.name} tem interesse em ${
            isLoan ? "receber por empréstimo" : "adquirir"
          } ${target.name} (${target.primaryPosition}, OVR ${target.overall}). ` +
          `Valor estimado de mercado na negociação: ${formatCurrencyCompact(approxValue)}.`,
        category: "press",
        read: false,
        actionStatus: "none",
        expiresOnDate: addDays(currentDate, 15),
      });
    }
  }

  return updated.slice(-MAX_INBOX_EMAILS);
}

