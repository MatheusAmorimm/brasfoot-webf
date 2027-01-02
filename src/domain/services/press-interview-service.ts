import type { NewsHeadline } from "@/domain/entities/award";
import type { Fixture } from "@/domain/entities/fixture";
import type {
  PressInterview,
  PressInterviewImpact,
  PressInterviewOption,
  PressInterviewTrigger,
} from "@/domain/entities/press-interview";
import type { GameSave } from "@/domain/entities/save";
import { sortStandings } from "@/domain/services/calendar-scheduler";
import { clamp, createSeededRng, type SeededRng } from "@/domain/services/seeded-rng";

export const DEFAULT_FAN_CONFIDENCE = 65;
export const MAX_PENDING_INTERVIEWS = 2;
export const MAX_INTERVIEW_HISTORY = 25;

const PRESS_OUTLETS: ReadonlyArray<{ readonly outlet: string; readonly journalist: string }> = [
  { outlet: "Jornal da Bola", journalist: "Rafael Mendes" },
  { outlet: "Esporte Total", journalist: "Camila Duarte" },
  { outlet: "Gazeta do Gramado", journalist: "Bruno Figueiredo" },
  { outlet: "Rádio Arquibancada", journalist: "Juliana Tavares" },
  { outlet: "Diário Tático", journalist: "Henrique Costa" },
];

export function getFanConfidence(save: GameSave): number {
  return clamp(save.fanConfidence ?? DEFAULT_FAN_CONFIDENCE, 0, 100);
}

export function calculateAverageSquadMorale(save: GameSave): number {
  if (!save.userClubId) return 75;
  const squad = save.world.players.filter(
    (p) => p.clubId === save.userClubId && !p.isYouth,
  );
  if (squad.length === 0) return 75;
  const sum = squad.reduce((acc, p) => acc + p.morale, 0);
  return Math.round(clamp(sum / squad.length, 0, 100));
}

function makeOption(
  rng: SeededRng,
  tone: PressInterviewOption["tone"],
  label: string,
  quote: string,
  impact: PressInterviewImpact,
  headlineSuffix: string,
): PressInterviewOption {
  return {
    id: rng.uuid(),
    tone,
    label,
    quote,
    impact,
    headlineSuffix,
  };
}

export function createInitialPresentationInterview(
  save: GameSave,
  rng: SeededRng,
): PressInterview | null {
  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  if (!userClub) return null;

  const managerName = save.managerName ?? userClub.coachName ?? "Treinador";
  const compId = userClub.leagueId ?? userClub.stateLeagueId ?? null;
  const compName =
    (compId ? save.world.leagues.find((l) => l.id === compId)?.name : null) ??
    "a temporada";
  const press = rng.pick(PRESS_OUTLETS);

  return {
    id: rng.uuid(),
    createdDate: save.currentDate,
    trigger: "presentation",
    outlet: press.outlet,
    journalist: press.journalist,
    contextLabel: "Apresentação Oficial",
    question: `${managerName}, qual é a sua promessa para a torcida do ${userClub.name} nesta disputa de ${compName}?`,
    options: [
      makeOption(
        rng,
        "ambitious",
        "Prometer taça e protagonismo",
        `Chegamos para brigar na parte de cima e fazer o ${userClub.name} conquistar títulos.`,
        { fanConfidenceDelta: 6, boardConfidenceDelta: 3, squadMoraleDelta: -2 },
        "promete protagonismo e aumenta a pressão no elenco",
      ),
      makeOption(
        rng,
        "protective",
        "Blindar o grupo e pedir apoio",
        "Temos um elenco trabalhador e unido. Com a força da arquibancada, vamos crescer jogo a jogo.",
        { fanConfidenceDelta: 3, boardConfidenceDelta: 1, squadMoraleDelta: 5 },
        "blinda o elenco e convoca a torcida na apresentação",
      ),
      makeOption(
        rng,
        "humble",
        "Pés no chão e foco na gestão",
        "Nada será conquistado no discurso. O foco agora é organização, equilíbrio e respeito à camisa.",
        { fanConfidenceDelta: -2, boardConfidenceDelta: 5, squadMoraleDelta: 2 },
        "adota discurso pragmático e agrada a diretoria",
      ),
    ],
    status: "pending",
  };
}

export function computeMatchFanConfidenceDelta(
  userClubId: string,
  fixture: Fixture,
): number {
  const isHome = fixture.homeClubId === userClubId;
  const goalsFor = (isHome ? fixture.homeGoals : fixture.awayGoals) ?? 0;
  const goalsAgainst = (isHome ? fixture.awayGoals : fixture.homeGoals) ?? 0;
  const diff = goalsFor - goalsAgainst;

  if (diff > 0) {
    return (isHome ? 2 : 3) + (diff >= 3 ? 2 : 0);
  }
  if (diff === 0) {
    const penFor = isHome ? fixture.penaltyHomeGoals : fixture.penaltyAwayGoals;
    const penAgainst = isHome ? fixture.penaltyAwayGoals : fixture.penaltyHomeGoals;
    if (penFor !== null && penFor !== undefined && penAgainst !== null && penAgainst !== undefined) {
      if (penFor > penAgainst) return isHome ? 2 : 3;
      if (penFor < penAgainst) return -2;
    }
    return 0;
  }
  return -3 + (diff <= -3 ? -2 : 0);
}

const POST_MATCH_INTERVIEW_TRIGGERS: ReadonlySet<PressInterviewTrigger> = new Set([
  "post_match_win",
  "post_match_draw",
  "post_match_loss",
  "title_race",
  "youth_spotlight",
]);

function resolveMatchOutcome(
  userClubId: string,
  fixture: Fixture,
): {
  readonly isHome: boolean;
  readonly goalsFor: number;
  readonly goalsAgainst: number;
  readonly diff: number;
  readonly penFor: number | null;
  readonly penAgainst: number | null;
  readonly decidedOnPenalties: boolean;
  readonly result: "win" | "draw" | "loss";
} {
  const isHome = fixture.homeClubId === userClubId;
  const goalsFor = (isHome ? fixture.homeGoals : fixture.awayGoals) ?? 0;
  const goalsAgainst = (isHome ? fixture.awayGoals : fixture.homeGoals) ?? 0;
  const diff = goalsFor - goalsAgainst;
  const penFor = (isHome ? fixture.penaltyHomeGoals : fixture.penaltyAwayGoals) ?? null;
  const penAgainst = (isHome ? fixture.penaltyAwayGoals : fixture.penaltyHomeGoals) ?? null;
  const decidedOnPenalties =
    diff === 0 && penFor !== null && penAgainst !== null && penFor !== penAgainst;

  let result: "win" | "draw" | "loss" = "draw";
  if (diff > 0 || (decidedOnPenalties && (penFor ?? 0) > (penAgainst ?? 0))) {
    result = "win";
  } else if (diff < 0 || (decidedOnPenalties && (penFor ?? 0) < (penAgainst ?? 0))) {
    result = "loss";
  }

  return {
    isHome,
    goalsFor,
    goalsAgainst,
    diff,
    penFor,
    penAgainst,
    decidedOnPenalties,
    result,
  };
}

export function generatePostMatchPressInterview(
  save: GameSave,
  userFixture: Fixture | null,
  rng: SeededRng,
): PressInterview | null {
  if (!save.userClubId || !userFixture) return null;
  const existing = save.world.pressInterviews ?? [];
  const pendingCount = existing.filter((i) => i.status === "pending").length;
  if (pendingCount >= MAX_PENDING_INTERVIEWS) return null;
  if (existing.some((i) => i.createdDate === save.currentDate)) return null;

  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  if (!userClub) return null;

  const outcome = resolveMatchOutcome(userClub.id, userFixture);
  const { isHome, goalsFor, goalsAgainst, penFor, penAgainst, decidedOnPenalties } = outcome;
  const opponentId = isHome ? userFixture.awayClubId : userFixture.homeClubId;
  const opponentName =
    save.world.clubs.find((c) => c.id === opponentId)?.name ?? "o adversário";
  const scoreLabel = decidedOnPenalties
    ? `${goalsFor}x${goalsAgainst} (${penFor}x${penAgainst} pên.)`
    : `${goalsFor}x${goalsAgainst}`;

  const transferbanActive =
    save.gameMode === "realistic" &&
    userClub.finances.transferbanUntil !== null &&
    userClub.finances.transferbanUntil >= save.currentDate;
  const financialStrain =
    save.gameMode === "realistic" &&
    (transferbanActive || userClub.finances.balance < 0 || userClub.finances.missedPayments > 0);

  const primaryLeagueId = userClub.leagueId ?? userClub.stateLeagueId ?? null;
  const activeSeason = primaryLeagueId
    ? save.world.seasons.find((s) => s.leagueId === primaryLeagueId && s.status === "active")
    : undefined;
  const standings = activeSeason ? sortStandings(activeSeason.standings) : [];
  const position = standings.findIndex((r) => r.clubId === userClub.id) + 1;

  const youngProspect = save.world.players
    .filter((p) => p.clubId === userClub.id && !p.isYouth && p.age <= 21)
    .sort((a, b) => b.overall - a.overall)[0];

  const press = rng.pick(PRESS_OUTLETS);
  let trigger: PressInterviewTrigger;
  let contextLabel: string;
  let question: string;
  let options: PressInterviewOption[];

  if (financialStrain && rng.chance(0.45)) {
    trigger = "financial_pressure";
    contextLabel = `Bastidores · ${userClub.name}`;
    question = `Com a pressão financeira no ${userClub.name}${transferbanActive ? " e o transferban ativo" : ""}, como blindar o vestiário para os próximos jogos?`;
    options = [
      makeOption(
        rng,
        "protective",
        "Valorizar quem está aqui",
        "Confio 100% no grupo que tenho nas mãos. Problema fora de campo não derruba quem trabalha sério.",
        { fanConfidenceDelta: 3, boardConfidenceDelta: -1, squadMoraleDelta: 6 },
        "defende o elenco em meio à turbulência financeira",
      ),
      makeOption(
        rng,
        "diplomatic",
        "Alinhar discurso com a diretoria",
        "Estamos agindo com responsabilidade financeira e vamos manter o clube de pé no curto e médio prazo.",
        { fanConfidenceDelta: -2, boardConfidenceDelta: 5, squadMoraleDelta: 0 },
        "apoia o plano de austeridade da diretoria",
      ),
      makeOption(
        rng,
        "ambitious",
        "Cobrar reforços e soluções",
        "A torcida merece transparência: se quisermos competir em alto nível, precisamos de respaldo imediato.",
        { fanConfidenceDelta: 5, boardConfidenceDelta: -4, squadMoraleDelta: -2 },
        "cobra reação da diretoria diante da imprensa",
      ),
    ];
  } else if (outcome.result === "win" && position > 0 && position <= 3 && rng.chance(0.45)) {
    trigger = "title_race";
    contextLabel = `Pós-jogo · ${scoreLabel} vs ${opponentName} (${position}º)`;
    question = `Com a vitória por ${scoreLabel} sobre o ${opponentName}, o ${userClub.name} está no G-3 (${position}º). Dá para cravar disputa de título?`;
    options = [
      makeOption(
        rng,
        "ambitious",
        "Assumir papel de candidato",
        "Não temos medo da responsabilidade. Vamos encarar cada rodada como final para levantar essa taça.",
        { fanConfidenceDelta: 7, boardConfidenceDelta: 3, squadMoraleDelta: -1 },
        "assume o favoritismo após vitória no G-3",
      ),
      makeOption(
        rng,
        "protective",
        "Dividir mérito com o grupo",
        "O segredo é o vestiário. Estamos no topo porque o elenco entrega tudo e ainda podemos evoluir muito.",
        { fanConfidenceDelta: 3, boardConfidenceDelta: 2, squadMoraleDelta: 5 },
        "exalta o vestiário e mantém embalo na tabela",
      ),
      makeOption(
        rng,
        "demanding",
        "Exigir concentração máxima",
        "Vitória importante, mas ainda não ganhamos nada. Se baixarmos a intensidade, a tabela cobra.",
        { fanConfidenceDelta: 1, boardConfidenceDelta: 4, squadMoraleDelta: -3 },
        "mantém cobrança alta mesmo após vitória",
      ),
    ];
  } else if (outcome.result === "win" && youngProspect && rng.chance(0.35)) {
    trigger = "youth_spotlight";
    contextLabel = `Pós-jogo · Destaque da Base`;
    question = `O jovem ${youngProspect.name} (${youngProspect.age} anos) vem ganhando espaço. Ele está pronto para assumir protagonismo no ${userClub.name}?`;
    options = [
      makeOption(
        rng,
        "protective",
        "Elogiar e dar confiança",
        `O ${youngProspect.name} tem personalidade e vai receber cada vez mais minutos. A base é o futuro do clube.`,
        { fanConfidenceDelta: 5, boardConfidenceDelta: 4, squadMoraleDelta: 4 },
        `apoia a evolução do jovem ${youngProspect.name}`,
      ),
      makeOption(
        rng,
        "humble",
        "Tratar com cautela",
        "Tem talento, mas vamos lapidar sem queimar etapas. O grupo principal segue como prioridade.",
        { fanConfidenceDelta: 0, boardConfidenceDelta: 2, squadMoraleDelta: 2 },
        "pede calma com a joia da base",
      ),
      makeOption(
        rng,
        "demanding",
        "Cobrar mais maturidade",
        "Camisa pesada exige regularidade em todo treino. Ele precisa provar que merece a vaga toda semana.",
        { fanConfidenceDelta: -2, boardConfidenceDelta: 1, squadMoraleDelta: -4 },
        "sobe o sarrafo na cobrança aos jovens",
      ),
    ];
  } else if (outcome.result === "win") {
    trigger = "post_match_win";
    contextLabel = decidedOnPenalties
      ? `Pós-jogo · Classificação nos pênaltis (${scoreLabel})`
      : `Pós-jogo · Vitória (${scoreLabel})`;
    question = decidedOnPenalties
      ? `Triunfo emocionante nos pênaltis sobre o ${opponentName} (${scoreLabel})! O que fez a diferença na hora decisiva?`
      : `Ótima vitória sobre o ${opponentName} por ${scoreLabel}${isHome ? " em casa" : " fora de casa"}. O que você mais destaca na atuação?`;
    options = [
      makeOption(
        rng,
        "protective",
        "Exaltar entrega do elenco",
        "O mérito é todo dos atletas. Executar o plano com essa coragem mostra a força do nosso grupo.",
        { fanConfidenceDelta: 3, boardConfidenceDelta: 1, squadMoraleDelta: 5 },
        "celebra entrega coletiva após triunfo",
      ),
      makeOption(
        rng,
        "ambitious",
        "Dedicar à torcida e mirar alto",
        "Essa vitória é para quem não para de cantar. Queremos ainda mais nas próximas rodadas!",
        { fanConfidenceDelta: 6, boardConfidenceDelta: 2, squadMoraleDelta: 1 },
        "dedica vitória à torcida e projeta arrancada",
      ),
      makeOption(
        rng,
        "demanding",
        "Apontar ajustes táticos",
        "Os três pontos vieram, mas cometemos erros que não podemos repetir contra adversários diretos.",
        { fanConfidenceDelta: -1, boardConfidenceDelta: 4, squadMoraleDelta: -2 },
        "valoriza o resultado mas cobra evolução tática",
      ),
    ];
  } else if (outcome.result === "draw") {
    trigger = "post_match_draw";
    contextLabel = `Pós-jogo · Empate (${scoreLabel})`;
    question = `O empate em ${scoreLabel} contra o ${opponentName} deixou gosto amargo ou você valoriza o ponto somado?`;
    options = [
      makeOption(
        rng,
        "diplomatic",
        "Valorizar o equilíbrio",
        "Foi um duelo duro e cada ponto conta na campanha. Vamos seguir somando e corrigindo detalhes.",
        { fanConfidenceDelta: 0, boardConfidenceDelta: 3, squadMoraleDelta: 2 },
        "minimiza tropeço e destaca equilíbrio",
      ),
      makeOption(
        rng,
        "demanding",
        "Cobrar mais poder de decisão",
        "Tivemos chances para matar o jogo. Precisamos ser mais frios no último terço.",
        { fanConfidenceDelta: 3, boardConfidenceDelta: 2, squadMoraleDelta: -4 },
        "cobra mais eficiência do ataque após empate",
      ),
      makeOption(
        rng,
        "protective",
        "Defender esforço dos jogadores",
        "Ninguém se omitiu em campo. O resultado não traduziu o volume que criamos.",
        { fanConfidenceDelta: -2, boardConfidenceDelta: -1, squadMoraleDelta: 5 },
        "sai em defesa do elenco após igualdade",
      ),
    ];
  } else {
    trigger = "post_match_loss";
    contextLabel = decidedOnPenalties
      ? `Pós-jogo · Eliminação nos pênaltis (${scoreLabel})`
      : `Pós-jogo · Derrota (${scoreLabel})`;
    question = decidedOnPenalties
      ? `Queda dolorosa nos pênaltis diante do ${opponentName} (${scoreLabel}). Como explicar esse desfecho ao torcedor do ${userClub.name}?`
      : `Derrota dura para o ${opponentName} (${scoreLabel}). Como explicar o resultado ao torcedor do ${userClub.name}?`;
    options = [
      makeOption(
        rng,
        "humble",
        "Assumir total responsabilidade",
        "A culpa é minha. Erramos na estratégia e peço desculpas à torcida — vamos responder já no próximo jogo.",
        { fanConfidenceDelta: 4, boardConfidenceDelta: -2, squadMoraleDelta: 4 },
        "assume a culpa pela derrota e protege o vestiário",
      ),
      makeOption(
        rng,
        "demanding",
        "Cobrar reação imediata do elenco",
        "Atuação abaixo do que essa camisa exige. Quero ver atitude diferente a partir do treino de amanhã.",
        { fanConfidenceDelta: 3, boardConfidenceDelta: 4, squadMoraleDelta: -6 },
        "cobra postura firme do elenco após revés",
      ),
      makeOption(
        rng,
        "diplomatic",
        "Garantir correção de rota",
        "Nenhuma derrota é aceitável, mas não vamos jogar o trabalho fora. A diretoria e o grupo seguem fechados.",
        { fanConfidenceDelta: -4, boardConfidenceDelta: 3, squadMoraleDelta: 1 },
        "tenta conter a crise e prega unidade interna",
      ),
    ];
  }

  return {
    id: rng.uuid(),
    createdDate: save.currentDate,
    trigger,
    outlet: press.outlet,
    journalist: press.journalist,
    contextLabel,
    question,
    options,
    status: "pending",
  };
}

export function reconcilePostMatchPressInterview(
  save: GameSave,
  updatedFixture: Fixture,
  oldHomeGoals: number,
  oldAwayGoals: number,
  rng: SeededRng,
  oldPenaltyHomeGoals: number | null = null,
  oldPenaltyAwayGoals: number | null = null,
): GameSave {
  if (!save.userClubId) return save;
  const oldFixtureSnapshot: Fixture = {
    ...updatedFixture,
    homeGoals: oldHomeGoals,
    awayGoals: oldAwayGoals,
    penaltyHomeGoals: oldPenaltyHomeGoals,
    penaltyAwayGoals: oldPenaltyAwayGoals,
  };
  const oldFanDelta = computeMatchFanConfidenceDelta(save.userClubId, oldFixtureSnapshot);
  const newFanDelta = computeMatchFanConfidenceDelta(save.userClubId, updatedFixture);
  const nextFanConfidence = clamp(
    getFanConfidence(save) + (newFanDelta - oldFanDelta),
    0,
    100,
  );

  const existingInterviews = save.world.pressInterviews ?? [];
  const filteredInterviews = existingInterviews.filter(
    (item) =>
      !(
        item.status === "pending" &&
        item.createdDate === save.currentDate &&
        POST_MATCH_INTERVIEW_TRIGGERS.has(item.trigger)
      ),
  );
  const hadPendingPostMatch = filteredInterviews.length !== existingInterviews.length;

  const baseSave: GameSave = {
    ...save,
    fanConfidence: nextFanConfidence,
    world: {
      ...save.world,
      pressInterviews: filteredInterviews,
    },
  };

  if (!hadPendingPostMatch) return baseSave;

  const regenerated = generatePostMatchPressInterview(baseSave, updatedFixture, rng);
  if (!regenerated) return baseSave;

  return {
    ...baseSave,
    world: {
      ...baseSave.world,
      pressInterviews: [...filteredInterviews, regenerated].slice(-MAX_INTERVIEW_HISTORY),
    },
  };
}

function formatSignedDelta(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

export function applyPressInterviewAnswer(
  save: GameSave,
  interviewId: string,
  optionId: string,
):
  | { readonly ok: true; readonly save: GameSave; readonly toast: string }
  | { readonly ok: false; readonly error: string } {
  const interviews = save.world.pressInterviews ?? [];
  const interview = interviews.find((i) => i.id === interviewId);
  if (!interview) {
    return { ok: false, error: "Entrevista não encontrada." };
  }
  if (interview.status !== "pending") {
    return { ok: false, error: "Esta entrevista já foi respondida." };
  }
  const chosen = interview.options.find((o) => o.id === optionId);
  if (!chosen) {
    return { ok: false, error: "Resposta inválida para esta entrevista." };
  }

  const impact = chosen.impact;
  const nextFanConfidence = clamp(getFanConfidence(save) + impact.fanConfidenceDelta, 0, 100);
  const nextBoardConfidence = clamp(save.boardConfidence + impact.boardConfidenceDelta, 10, 100);
  const cohesionShift =
    impact.squadMoraleDelta >= 3 ? 1 : impact.squadMoraleDelta <= -3 ? -1 : 0;

  const nextPlayers = save.userClubId
    ? save.world.players.map((p) =>
        p.clubId === save.userClubId && !p.isYouth
          ? { ...p, morale: clamp(p.morale + impact.squadMoraleDelta, 10, 100) }
          : p,
      )
    : save.world.players;

  const nextClubs = save.userClubId && cohesionShift !== 0
    ? save.world.clubs.map((c) =>
        c.id === save.userClubId
          ? { ...c, cohesion: clamp(c.cohesion + cohesionShift, 20, 100) }
          : c,
      )
    : save.world.clubs;

  const nextInterviews = interviews.map((item) =>
    item.id === interviewId
      ? {
          ...item,
          status: "answered" as const,
          chosenOptionId: chosen.id,
          answeredDate: save.currentDate,
          appliedImpact: impact,
        }
      : item,
  );

  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  const managerName = save.managerName ?? userClub?.coachName ?? "Técnico";
  const headlineRng = createSeededRng((save.rngState ^ 0x4b1d9f35) >>> 0);
  const newsItem: NewsHeadline = {
    id: headlineRng.uuid(),
    publishedDate: save.currentDate,
    category: "press_interview",
    title: `${managerName} ${chosen.headlineSuffix}`,
    body: `Em entrevista a ${interview.journalist} (${interview.outlet}): "${chosen.quote}" [Torcida ${formatSignedDelta(impact.fanConfidenceDelta)} · Diretoria ${formatSignedDelta(impact.boardConfidenceDelta)} · Moral ${formatSignedDelta(impact.squadMoraleDelta)}]`,
    relatedClubId: save.userClubId,
  };

  const nextSave: GameSave = {
    ...save,
    boardConfidence: nextBoardConfidence,
    fanConfidence: nextFanConfidence,
    world: {
      ...save.world,
      clubs: nextClubs,
      players: nextPlayers,
      pressInterviews: nextInterviews,
      news: [...save.world.news, newsItem].slice(-150),
    },
  };

  const toast = `Entrevista publicada! Torcida ${formatSignedDelta(impact.fanConfidenceDelta)} · Diretoria ${formatSignedDelta(impact.boardConfidenceDelta)} · Moral ${formatSignedDelta(impact.squadMoraleDelta)}`;
  return { ok: true, save: nextSave, toast };
}
