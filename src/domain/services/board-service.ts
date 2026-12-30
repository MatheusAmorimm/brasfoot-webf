import type { GameSave } from "@/domain/entities/save";
import { sortStandings } from "@/domain/services/calendar-scheduler";
import { clamp } from "@/domain/services/seeded-rng";

export interface BoardObjective {
  readonly id: string;
  readonly title: string;
  readonly targetText: string;
  readonly status: "on_track" | "at_risk" | "completed";
}

export interface BoardEvaluation {
  readonly confidence: number;
  readonly objectives: readonly BoardObjective[];
  readonly summary: string;
}

export function evaluateBoardStatus(save: GameSave): BoardEvaluation {
  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  if (!userClub) {
    return {
      confidence: save.boardConfidence,
      objectives: [],
      summary: "Aguardando definição do clube.",
    };
  }

  const primaryLeagueId = userClub.leagueId ?? userClub.stateLeagueId ?? null;
  const league = primaryLeagueId
    ? save.world.leagues.find((l) => l.id === primaryLeagueId)
    : undefined;
  const season = primaryLeagueId
    ? save.world.seasons.find((s) => s.leagueId === primaryLeagueId && s.status === "active")
    : undefined;
  const standings = season ? sortStandings(season.standings) : [];
  const position = standings.findIndex((r) => r.clubId === userClub.id) + 1;
  const row = standings.find((r) => r.clubId === userClub.id);
  const played = row?.played ?? 0;

  const objectives: BoardObjective[] = [];
  let targetDelta = 0;

  // 1. Sport objective scaled by club reputation
  if (userClub.reputation >= 80) {
    const ok = played === 0 || position <= 4;
    const completed = season?.status === "completed" && position === 1;
    objectives.push({
      id: "obj-league",
      title: "Brigar pelo título",
      targetText: `Meta: Top 4 (atual: ${position > 0 ? `${position}º` : "—"})`,
      status: completed ? "completed" : ok ? "on_track" : "at_risk",
    });
    targetDelta += ok ? 2 : -3;
  } else if (league && league.division > 1) {
    const promo = Math.max(2, league.promotedCount);
    const ok = played === 0 || position <= promo + 2;
    objectives.push({
      id: "obj-promo",
      title: "Lutar pelo acesso",
      targetText: `Meta: Top ${promo} (atual: ${position > 0 ? `${position}º` : "—"})`,
      status: position > 0 && position <= promo ? "on_track" : ok ? "on_track" : "at_risk",
    });
    targetDelta += position > 0 && position <= promo ? 3 : ok ? 1 : -2;
  } else {
    const safeLimit = Math.max(1, standings.length - (league?.relegatedCount ?? 2));
    const ok = played === 0 || position <= safeLimit;
    objectives.push({
      id: "obj-stay",
      title: "Manter-se na divisão",
      targetText: `Evitar Z-${league?.relegatedCount ?? 2} (atual: ${position > 0 ? `${position}º` : "—"})`,
      status: ok ? "on_track" : "at_risk",
    });
    targetDelta += ok ? 2 : -4;
  }

  // 2. Financial health objective
  const healthyFinances = userClub.finances.balance >= 0 && userClub.finances.missedPayments === 0;
  objectives.push({
    id: "obj-finance",
    title: "Equilíbrio financeiro",
    targetText: healthyFinances
      ? "Saldo positivo e contas em dia"
      : `${userClub.finances.missedPayments} atraso(s) registrado(s)`,
    status: healthyFinances ? "on_track" : "at_risk",
  });
  targetDelta += healthyFinances ? 1 : -3;

  // 3. Youth development objective
  const youthCount = save.world.players.filter(
    (p) => p.clubId === userClub.id && (p.isYouth || p.age <= 21),
  ).length;
  const youthOk = youthCount >= 2 || userClub.youthLevel >= 75;
  objectives.push({
    id: "obj-youth",
    title: "Desenvolver a base",
    targetText: `${youthCount} jovem(ns) Sub-21 · Estrutura Nv. ${userClub.youthLevel}`,
    status: youthOk ? "on_track" : "at_risk",
  });

  const confidence = clamp(save.boardConfidence + targetDelta, 10, 100);
  const summary =
    confidence >= 75
      ? "A diretoria está muito satisfeita com o trabalho."
      : confidence >= 50
        ? "A diretoria acompanha os resultados com confiança estável."
        : "Alerta: a diretoria exige reação imediata nos resultados e nas contas.";

  return { confidence, objectives, summary };
}

