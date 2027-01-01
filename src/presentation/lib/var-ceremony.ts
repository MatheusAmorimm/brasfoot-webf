import type { MatchEvent, VarDecisionType } from "@/domain/entities/fixture";

export type VarFocusKind = "offside_line" | "goal_line" | "penalty_box" | "foul_replay";

export interface VarCeremonyData {
  readonly id: string;
  readonly reviewMinute: number;
  readonly verdictMinute: number;
  readonly decision: VarDecisionType;
  readonly clubId: string | null;
  readonly reviewDescription: string;
  readonly verdictDescription: string;
  readonly isRedCard: boolean;
  readonly focusKind: VarFocusKind;
}

function inferFocusKind(
  decision: VarDecisionType,
  reviewDesc: string,
): VarFocusKind {
  const lower = reviewDesc.toLowerCase();
  if (decision === "penalty_awarded" || lower.includes("pênalti") || lower.includes("penalti")) {
    return "penalty_box";
  }
  if (decision === "foul_card" || lower.includes("entrada violenta") || lower.includes("falta grave")) {
    return "foul_replay";
  }
  if (lower.includes("impedimento") || decision === "goal_disallowed") {
    return "offside_line";
  }
  return "goal_line";
}

/**
 * Pairs a `var_review` event with its subsequent verdict event so the UI can
 * pause the match and play a dramatic TV-broadcast review without spoiling early.
 */
export function findVarCeremonyForEvent(
  events: readonly MatchEvent[],
  reviewIndex: number,
): VarCeremonyData | null {
  const review = events[reviewIndex];
  if (!review || review.type !== "var_review") return null;

  let verdictEvent: MatchEvent | null = null;
  let isRedCard = false;

  for (let i = reviewIndex + 1; i < events.length; i++) {
    const candidate = events[i];
    if (!candidate) continue;
    if (candidate.minute > review.minute + 2) break;
    if (review.clubId && candidate.clubId && candidate.clubId !== review.clubId) continue;

    if (
      candidate.type === "var_goal_disallowed" ||
      candidate.type === "var_penalty_awarded" ||
      candidate.type === "var_foul_card"
    ) {
      verdictEvent = candidate;
      break;
    }
    if (candidate.type === "red_card") {
      verdictEvent = candidate;
      isRedCard = true;
      break;
    }
    if (candidate.type === "goal" && !verdictEvent) {
      verdictEvent = candidate;
    }
  }

  let decision: VarDecisionType = review.varDecision ?? "goal_confirmed";
  if (verdictEvent?.type === "var_goal_disallowed") {
    decision = "goal_disallowed";
  } else if (verdictEvent?.type === "var_penalty_awarded") {
    decision = "penalty_awarded";
  } else if (verdictEvent?.type === "var_foul_card" || verdictEvent?.type === "red_card") {
    decision = "foul_card";
  } else if (verdictEvent?.type === "goal") {
    decision = "goal_confirmed";
  }

  const defaultVerdict =
    decision === "goal_disallowed"
      ? "Após revisão no monitor, o gol foi invalidado pela equipe de arbitragem."
      : decision === "penalty_awarded"
        ? "Pênalti confirmado após revisão das câmeras!"
        : decision === "foul_card"
          ? isRedCard
            ? "Cartão vermelho aplicado após checagem do VAR!"
            : "Falta confirmada e advertência aplicada após revisão."
          : "Gol validado! A arbitragem confirma o lance legal.";

  return {
    id: `${review.minute}:${reviewIndex}`,
    reviewMinute: review.minute,
    verdictMinute: verdictEvent ? verdictEvent.minute : review.minute,
    decision,
    clubId: review.clubId,
    reviewDescription: review.description,
    verdictDescription: verdictEvent?.description ?? defaultVerdict,
    isRedCard,
    focusKind: inferFocusKind(decision, review.description),
  };
}

