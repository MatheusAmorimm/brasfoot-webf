import { scheduleStadiumEvent } from "@/application/use-cases/schedule-stadium-event.use-case";
import { signSponsorship } from "@/application/use-cases/sign-sponsorship.use-case";
import type { GameSave } from "@/domain/entities/save";
import { getSuggestedFreeEventDates } from "@/domain/services/realistic-offers-service";

export interface InboxActionResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly save: GameSave;
  readonly toast?: string;
  readonly soundEffect?: "deal_signed";
}

export function markInboxEmailRead(save: GameSave, emailId: string): GameSave {
  const inbox = save.world.inbox ?? [];
  let changed = false;
  const nextInbox = inbox.map((mail) => {
    if (mail.id === emailId && !mail.read) {
      changed = true;
      return { ...mail, read: true };
    }
    return mail;
  });
  if (!changed) return save;
  return { ...save, world: { ...save.world, inbox: nextInbox } };
}

export function markAllInboxEmailsRead(save: GameSave): GameSave {
  const inbox = save.world.inbox ?? [];
  if (!inbox.some((m) => !m.read)) return save;
  const nextInbox = inbox.map((mail) => (mail.read ? mail : { ...mail, read: true }));
  return { ...save, world: { ...save.world, inbox: nextInbox } };
}

export function respondToInboxOffer(
  save: GameSave,
  emailId: string,
  decision: "accept" | "decline",
): InboxActionResult {
  const inbox = save.world.inbox ?? [];
  const target = inbox.find((m) => m.id === emailId);
  if (!target) {
    return { ok: false, error: "Mensagem não encontrada.", save };
  }
  if (target.actionStatus !== "pending") {
    return { ok: false, error: "Esta proposta não está mais disponível.", save };
  }
  if (target.expiresOnDate && target.expiresOnDate < save.currentDate) {
    const expiredInbox = inbox.map((m) =>
      m.id === emailId ? { ...m, read: true, actionStatus: "expired" as const } : m,
    );
    return {
      ok: false,
      error: "Esta proposta expirou.",
      save: { ...save, world: { ...save.world, inbox: expiredInbox } },
    };
  }

  if (decision === "decline") {
    const nextInbox = inbox.map((m) =>
      m.id === emailId ? { ...m, read: true, actionStatus: "declined" as const } : m,
    );
    return {
      ok: true,
      save: { ...save, world: { ...save.world, inbox: nextInbox } },
      toast: "Proposta recusada.",
    };
  }

  const userClubId = save.userClubId;
  if (!userClubId) {
    return { ok: false, error: "Clube não encontrado.", save };
  }

  if (target.category === "sponsor_offer" && target.sponsorOffer) {
    const signed = signSponsorship(save, userClubId, target.sponsorOffer);
    if (!signed.ok) {
      return { ok: false, error: signed.error ?? "Não foi possível assinar o contrato.", save };
    }
    const nextInbox = (signed.save.world.inbox ?? []).map((m) =>
      m.id === emailId ? { ...m, read: true, actionStatus: "accepted" as const } : m,
    );
    return {
      ok: true,
      save: { ...signed.save, world: { ...signed.save.world, inbox: nextInbox } },
      toast: `Patrocínio fechado com ${target.sponsorOffer.sponsorName}!`,
      soundEffect: "deal_signed",
    };
  }

  if (target.category === "stadium_event_offer" && target.eventOffer) {
    const offer = target.eventOffer;
    const occupied = save.world.fixtures.some(
      (f) => f.homeClubId === userClubId && f.matchDate === offer.suggestedDate,
    );
    const eventDate = occupied
      ? (getSuggestedFreeEventDates(save, userClubId, 1)[0] ?? offer.suggestedDate)
      : offer.suggestedDate;
    const club = save.world.clubs.find((c) => c.id === userClubId);
    const perSeatBase = club ? Math.max(1, club.stadiumCapacity * 32) : 1;
    const multiplier = offer.revenue / perSeatBase;

    const scheduled = scheduleStadiumEvent(save, {
      clubId: userClubId,
      eventName: offer.eventName,
      eventType: offer.eventType,
      eventDate,
      revenueMultiplier: multiplier,
      pitchWear: offer.pitchWear,
    });
    if (!scheduled.ok) {
      return { ok: false, error: scheduled.error ?? "Não foi possível agendar o evento.", save };
    }
    const nextInbox = (scheduled.save.world.inbox ?? []).map((m) =>
      m.id === emailId ? { ...m, read: true, actionStatus: "accepted" as const } : m,
    );
    return {
      ok: true,
      save: { ...scheduled.save, world: { ...scheduled.save.world, inbox: nextInbox } },
      toast: `Evento "${offer.eventName}" confirmado com ${offer.promoterName}!`,
      soundEffect: "deal_signed",
    };
  }

  return { ok: false, error: "Tipo de proposta inválido.", save };
}

