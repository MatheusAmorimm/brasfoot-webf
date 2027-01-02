import type { YouthInvestmentLevel } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { calculateMonthlyWage } from "@/domain/services/overall-calculator";
import { clamp, createSeededRng, parseIsoDate } from "@/domain/services/seeded-rng";
import {
  generateYouthProspect,
  getYouthPlayerInvestmentCost,
  getYouthReopenCost,
} from "@/domain/services/youth-academy-service";

export function getYouthUpgradeCost(currentLevel: number): number {
  return 1_500_000 + currentLevel * 40_000;
}

export function getYouthRecruitCost(category: "sub17" | "sub20"): number {
  return category === "sub17" ? 200_000 : 350_000;
}

export interface YouthActionResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly save: GameSave;
  readonly player?: GameSave["world"]["players"][number];
}

export function upgradeYouthAcademy(
  gameSave: GameSave,
  clubId: string,
): YouthActionResult {
  const club = gameSave.world.clubs.find((c) => c.id === clubId);
  if (!club) return { ok: false, error: "Clube não encontrado.", save: gameSave };
  if (club.youthAcademyClosed) {
    return {
      ok: false,
      error: "As categorias de base estão desativadas. Reative-as para investir.",
      save: gameSave,
    };
  }
  if (club.youthLevel >= 99) {
    return { ok: false, error: "A estrutura da base já está no nível máximo (99).", save: gameSave };
  }
  const cost = getYouthUpgradeCost(club.youthLevel);
  if (club.finances.balance < cost) {
    return { ok: false, error: "Saldo insuficiente para investir na base.", save: gameSave };
  }

  const clubs = gameSave.world.clubs.map((c) =>
    c.id === clubId
      ? {
          ...c,
          youthLevel: clamp(c.youthLevel + 5, 1, 99),
          finances: { ...c.finances, balance: c.finances.balance - cost },
        }
      : c,
  );

  return {
    ok: true,
    save: { ...gameSave, world: { ...gameSave.world, clubs } },
  };
}

export function recruitYouthProspect(
  gameSave: GameSave,
  clubId: string,
  category: "sub17" | "sub20",
): YouthActionResult {
  const club = gameSave.world.clubs.find((c) => c.id === clubId);
  if (!club) return { ok: false, error: "Clube não encontrado.", save: gameSave };
  if (club.youthAcademyClosed) {
    return {
      ok: false,
      error: "As categorias de base estão desativadas. Reative-as para fazer peneiras.",
      save: gameSave,
    };
  }

  const cost = getYouthRecruitCost(category);
  if (club.finances.balance < cost) {
    return { ok: false, error: "Saldo insuficiente para realizar peneira.", save: gameSave };
  }

  const rng = createSeededRng(gameSave.rngState);
  const region = gameSave.world.regions.find((r) => r.id === club.regionId);
  const year = parseIsoDate(gameSave.currentDate).year;
  const prospect = generateYouthProspect(
    club,
    region?.countryCode ?? "BRA",
    category,
    year,
    rng,
  );

  const clubs = gameSave.world.clubs.map((c) =>
    c.id === clubId ? { ...c, finances: { ...c.finances, balance: c.finances.balance - cost } } : c,
  );

  return {
    ok: true,
    player: prospect,
    save: {
      ...gameSave,
      rngState: rng.state,
      world: {
        ...gameSave.world,
        clubs,
        players: [...gameSave.world.players, prospect],
      },
    },
  };
}

export function investInYouthPlayer(
  gameSave: GameSave,
  clubId: string,
  playerId: string,
  level: YouthInvestmentLevel,
): YouthActionResult {
  const club = gameSave.world.clubs.find((c) => c.id === clubId);
  if (!club) return { ok: false, error: "Clube não encontrado.", save: gameSave };
  if (club.youthAcademyClosed) {
    return { ok: false, error: "As categorias de base estão desativadas.", save: gameSave };
  }
  const player = gameSave.world.players.find(
    (p) => p.id === playerId && p.clubId === clubId && p.isYouth,
  );
  if (!player) return { ok: false, error: "Jogador da base não encontrado.", save: gameSave };

  const currentLevel: YouthInvestmentLevel = player.youthInvestment ?? "standard";
  if (currentLevel === level) {
    return { ok: true, save: gameSave, player };
  }

  const cost = getYouthPlayerInvestmentCost(level, club.youthLevel);
  if (cost > 0 && club.finances.balance < cost) {
    return { ok: false, error: "Saldo insuficiente para investir neste jogador.", save: gameSave };
  }

  const reportByLevel: Readonly<Record<YouthInvestmentLevel, string>> = {
    standard: "Acompanhamento padrão das categorias de base.",
    focused: "Em programa de treino individualizado com foco em evolução.",
    elite: "Projeto especial da diretoria: acompanhamento técnico e físico integral.",
  };

  const rng = createSeededRng(gameSave.rngState);
  const updatedPlayer = {
    ...player,
    youthInvestment: level,
    morale: clamp(player.morale + (level === "elite" ? 6 : level === "focused" ? 3 : 0), 30, 100),
    youthLastReport: reportByLevel[level],
  };

  const clubs = gameSave.world.clubs.map((c) =>
    c.id === clubId ? { ...c, finances: { ...c.finances, balance: c.finances.balance - cost } } : c,
  );
  const players = gameSave.world.players.map((p) => (p.id === playerId ? updatedPlayer : p));
  const news =
    level === "standard"
      ? gameSave.world.news
      : [
          ...gameSave.world.news,
          {
            id: rng.uuid(),
            publishedDate: gameSave.currentDate,
            category: "season_transition" as const,
            title: `${club.name} investe no desenvolvimento de ${player.name}`,
            body: `Plano "${level === "elite" ? "Projeto Especial" : "Treino Individual"}" ativado para acelerar o crescimento da promessa.`,
            relatedClubId: club.id,
          },
        ].slice(-150);

  return {
    ok: true,
    player: updatedPlayer,
    save: {
      ...gameSave,
      rngState: rng.state,
      world: { ...gameSave.world, clubs, players, news },
    },
  };
}

export function dismissYouthPlayer(
  gameSave: GameSave,
  clubId: string,
  playerId: string,
): YouthActionResult {
  const club = gameSave.world.clubs.find((c) => c.id === clubId);
  const player = gameSave.world.players.find(
    (p) => p.id === playerId && p.clubId === clubId && p.isYouth,
  );
  if (!club || !player) {
    return { ok: false, error: "Jogador da base não encontrado.", save: gameSave };
  }

  const rng = createSeededRng(gameSave.rngState);
  const players = gameSave.world.players.filter((p) => p.id !== playerId);

  return {
    ok: true,
    save: {
      ...gameSave,
      rngState: rng.state,
      world: {
        ...gameSave.world,
        players,
        news: [
          ...gameSave.world.news,
          {
            id: rng.uuid(),
            publishedDate: gameSave.currentDate,
            category: "season_transition" as const,
            title: `${club.name} dispensa ${player.name} das categorias de base`,
            body: `O atleta ${player.name} (${player.primaryPosition}, ${player.age}a) foi desligado da base.`,
            relatedClubId: club.id,
          },
        ].slice(-150),
      },
    },
  };
}

export function closeYouthAcademy(
  gameSave: GameSave,
  clubId: string,
): YouthActionResult {
  const club = gameSave.world.clubs.find((c) => c.id === clubId);
  if (!club) return { ok: false, error: "Clube não encontrado.", save: gameSave };
  if (club.youthAcademyClosed) {
    return { ok: false, error: "As categorias de base já estão desativadas.", save: gameSave };
  }

  const rng = createSeededRng(gameSave.rngState);
  const clubs = gameSave.world.clubs.map((c) =>
    c.id === clubId ? { ...c, youthAcademyClosed: true } : c,
  );
  const players = gameSave.world.players.filter(
    (p) => !(p.clubId === clubId && p.isYouth),
  );

  return {
    ok: true,
    save: {
      ...gameSave,
      rngState: rng.state,
      world: {
        ...gameSave.world,
        clubs,
        players,
        news: [
          ...gameSave.world.news,
          {
            id: rng.uuid(),
            publishedDate: gameSave.currentDate,
            category: "season_transition" as const,
            title: `${club.name} encerra temporariamente as categorias de base`,
            body: `${club.name} encerra temporariamente as categorias de base para conter custos.`,
            relatedClubId: club.id,
          },
        ].slice(-150),
      },
    },
  };
}

export function reopenYouthAcademy(
  gameSave: GameSave,
  clubId: string,
): YouthActionResult {
  const club = gameSave.world.clubs.find((c) => c.id === clubId);
  if (!club) return { ok: false, error: "Clube não encontrado.", save: gameSave };
  if (!club.youthAcademyClosed) {
    return { ok: false, error: "As categorias de base já estão ativas.", save: gameSave };
  }
  const cost = getYouthReopenCost(club);
  if (club.finances.balance < cost) {
    return { ok: false, error: "Saldo insuficiente para reativar a base.", save: gameSave };
  }

  const rng = createSeededRng(gameSave.rngState);
  const region = gameSave.world.regions.find((r) => r.id === club.regionId);
  const nat = region?.countryCode ?? "BRA";
  const year = parseIsoDate(gameSave.currentDate).year;
  const freshClub = {
    ...club,
    youthAcademyClosed: false,
    finances: { ...club.finances, balance: club.finances.balance - cost },
  };
  const freshProspects = [
    generateYouthProspect(freshClub, nat, "sub17", year, rng),
    generateYouthProspect(freshClub, nat, "sub17", year, rng),
    generateYouthProspect(freshClub, nat, "sub20", year, rng),
    generateYouthProspect(freshClub, nat, "sub20", year, rng),
  ];

  const clubs = gameSave.world.clubs.map((c) => (c.id === clubId ? freshClub : c));

  return {
    ok: true,
    save: {
      ...gameSave,
      rngState: rng.state,
      world: {
        ...gameSave.world,
        clubs,
        players: [...gameSave.world.players, ...freshProspects],
        news: [
          ...gameSave.world.news,
          {
            id: rng.uuid(),
            publishedDate: gameSave.currentDate,
            category: "season_transition" as const,
            title: `${club.name} reativa as categorias de base!`,
            body: `Com 4 novos atletas integrados, o ${club.name} retoma o trabalho de formação.`,
            relatedClubId: club.id,
          },
        ].slice(-150),
      },
    },
  };
}

export function promoteYouthPlayer(
  gameSave: GameSave,
  clubId: string,
  playerId: string,
): YouthActionResult {
  const club = gameSave.world.clubs.find((c) => c.id === clubId);
  const player = gameSave.world.players.find((p) => p.id === playerId && p.clubId === clubId);
  if (!club || !player) {
    return { ok: false, error: "Jogador da base não encontrado.", save: gameSave };
  }
  const rng = createSeededRng(gameSave.rngState);
  const players = gameSave.world.players.map((p) =>
    p.id === playerId
      ? { ...p, isYouth: false, wage: calculateMonthlyWage(p.overall, club.reputation) }
      : p,
  );

  return {
    ok: true,
    save: {
      ...gameSave,
      rngState: rng.state,
      world: {
        ...gameSave.world,
        players,
        news: [
          ...gameSave.world.news,
          {
            id: rng.uuid(),
            publishedDate: gameSave.currentDate,
            category: "season_transition" as const,
            title: `${club.name} promove ${player.name} ao profissional!`,
            body: `Joia da base (${player.age} anos, OVR ${player.overall} / POT ${player.potential}) integrada ao elenco principal.`,
            relatedClubId: club.id,
          },
        ].slice(-150),
      },
    },
  };
}
