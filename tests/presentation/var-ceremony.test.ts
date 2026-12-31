import { describe, expect, it } from "vitest";
import type { MatchEvent } from "@/domain/entities/fixture";
import { findVarCeremonyForEvent } from "@/presentation/lib/var-ceremony";

describe("VAR Dramatic Ceremony pairing", () => {
  it("pairs var_review with var_goal_disallowed using offside_line focus", () => {
    const events: MatchEvent[] = [
      {
        minute: 34,
        type: "var_review",
        clubId: "club-a",
        playerId: "p1",
        secondaryPlayerId: null,
        varDecision: "goal_disallowed",
        description: "CHAMANDO O VAR! Possível impedimento milimétrico no gol!",
      },
      {
        minute: 35,
        type: "var_goal_disallowed",
        clubId: "club-a",
        playerId: "p1",
        secondaryPlayerId: null,
        varDecision: "goal_disallowed",
        description: "DECISÃO DO VAR: GOL ANULADO!",
      },
    ];

    const ceremony = findVarCeremonyForEvent(events, 0);
    expect(ceremony).not.toBeNull();
    expect(ceremony?.decision).toBe("goal_disallowed");
    expect(ceremony?.focusKind).toBe("offside_line");
    expect(ceremony?.verdictMinute).toBe(35);
    expect(ceremony?.verdictDescription).toContain("GOL ANULADO");
  });

  it("pairs var_review with var_penalty_awarded using penalty_box focus", () => {
    const events: MatchEvent[] = [
      {
        minute: 62,
        type: "var_review",
        clubId: "club-b",
        playerId: "p2",
        secondaryPlayerId: null,
        varDecision: "penalty_awarded",
        description: "CHAMANDO O VAR! Possível pênalti na área!",
      },
      {
        minute: 63,
        type: "var_penalty_awarded",
        clubId: "club-b",
        playerId: "p2",
        secondaryPlayerId: null,
        varDecision: "penalty_awarded",
        description: "DECISÃO DO VAR: PÊNALTI MARCADO!",
      },
    ];

    const ceremony = findVarCeremonyForEvent(events, 0);
    expect(ceremony?.decision).toBe("penalty_awarded");
    expect(ceremony?.focusKind).toBe("penalty_box");
    expect(ceremony?.verdictMinute).toBe(63);
  });

  it("pairs var_review with red_card and sets isRedCard true", () => {
    const events: MatchEvent[] = [
      {
        minute: 71,
        type: "var_review",
        clubId: "club-a",
        playerId: "p3",
        secondaryPlayerId: null,
        varDecision: "foul_card",
        description: "CHAMANDO O VAR! Entrada violenta sendo revisada!",
      },
      {
        minute: 72,
        type: "red_card",
        clubId: "club-a",
        playerId: "p3",
        secondaryPlayerId: null,
        description: "Expulsão direta!",
      },
    ];

    const ceremony = findVarCeremonyForEvent(events, 0);
    expect(ceremony?.decision).toBe("foul_card");
    expect(ceremony?.isRedCard).toBe(true);
    expect(ceremony?.focusKind).toBe("foul_replay");
  });

  it("pairs var_review with confirmed goal cleanly", () => {
    const events: MatchEvent[] = [
      {
        minute: 20,
        type: "var_review",
        clubId: "club-a",
        playerId: "p1",
        secondaryPlayerId: null,
        varDecision: "goal_confirmed",
        description: "VAR CHECANDO... Lance do gol sendo analisado!",
      },
      {
        minute: 20,
        type: "goal",
        clubId: "club-a",
        playerId: "p1",
        secondaryPlayerId: null,
        description: "Gol confirmado!",
      },
    ];

    const ceremony = findVarCeremonyForEvent(events, 0);
    expect(ceremony?.decision).toBe("goal_confirmed");
    expect(ceremony?.focusKind).toBe("offside_line");
  });
});

