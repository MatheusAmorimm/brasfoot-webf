import type { Achievement } from "@/domain/entities/award";
import type { GameSave } from "@/domain/entities/save";

interface AchievementDef {
  readonly key: string;
  readonly title: string;
  readonly description: string;
}

export const ACHIEVEMENT_CATALOG: readonly AchievementDef[] = [
  {
    key: "first_win",
    title: "Primeira Vitória",
    description: "Vença sua primeira partida oficial na carreira.",
  },
  {
    key: "unbeaten_5",
    title: "Embalado",
    description: "Fique 5 jogos seguidos sem perder na temporada.",
  },
  {
    key: "debt_free",
    title: "Livre de Dívidas",
    description: "Mantenha dívida zerada e saldo acima de R$ 10M.",
  },
  {
    key: "youth_gem",
    title: "Joia da Base",
    description: "Tenha um jovem formado/Sub-21 com potencial >= 85 no elenco.",
  },
  {
    key: "ballon_dor_club",
    title: "Rei do Mundo",
    description: "Tenha um jogador do seu clube vencedor da Bola de Ouro.",
  },
  {
    key: "triple_crown",
    title: "Tríplice Coroa",
    description: "Conquiste 3 títulos oficiais na mesma carreira.",
  },
  {
    key: "david_vs_goliath",
    title: "Davi x Golias",
    description: "Derrote um adversário com reputação pelo menos 15 pontos maior.",
  },
  {
    key: "stadium_mogul",
    title: "Arena de Negócios",
    description: "Feche Naming Rights do estádio no Modo Realista.",
  },
  {
    key: "season_veteran",
    title: "Veterano do Banco",
    description: "Complete pelo menos uma temporada inteira.",
  },
];

export function buildAchievementList(
  unlockedMap: ReadonlyMap<string, string>,
): Achievement[] {
  return ACHIEVEMENT_CATALOG.map((def) => ({
    id: def.key,
    key: def.key,
    title: def.title,
    description: def.description,
    unlockedAt: unlockedMap.get(def.key) ?? null,
  }));
}

export function evaluateAchievements(
  save: GameSave,
  existingKeys: ReadonlySet<string>,
  currentDate: string,
): Achievement[] {
  const userClubId = save.userClubId;
  const userClub = save.world.clubs.find((c) => c.id === userClubId);
  if (!userClub || !userClubId) return [];

  const clubById = new Map(save.world.clubs.map((c) => [c.id, c]));
  const playedUserFixtures = save.world.fixtures
    .filter(
      (f) =>
        f.status === "played" &&
        (f.homeClubId === userClubId || f.awayClubId === userClubId),
    )
    .sort((a, b) => a.matchDate.localeCompare(b.matchDate));

  let wins = 0;
  let maxUnbeaten = 0;
  let curUnbeaten = 0;
  let davidWin = false;

  for (const f of playedUserFixtures) {
    const isHome = f.homeClubId === userClubId;
    const gf = isHome ? (f.homeGoals ?? 0) : (f.awayGoals ?? 0);
    const ga = isHome ? (f.awayGoals ?? 0) : (f.homeGoals ?? 0);
    const oppId = isHome ? f.awayClubId : f.homeClubId;
    const opp = clubById.get(oppId);

    if (gf > ga) {
      wins += 1;
      curUnbeaten += 1;
      if (opp && opp.reputation - userClub.reputation >= 15) davidWin = true;
    } else if (gf === ga) {
      curUnbeaten += 1;
    } else {
      curUnbeaten = 0;
    }
    if (curUnbeaten > maxUnbeaten) maxUnbeaten = curUnbeaten;
  }

  const trophies = save.world.seasons.filter(
    (s) => s.status === "completed" && s.championClubId === userClubId,
  ).length;
  const hasBallonDor = save.world.awards.some(
    (a) => a.awardType === "ballon_dor" && a.winnerClubId === userClubId,
  );
  const hasYouthGem = save.world.players.some(
    (p) => p.clubId === userClubId && p.age <= 21 && p.potential >= 85,
  );
  const completedSeasons = save.world.seasons.filter((s) => s.status === "completed").length;

  const checks: Array<[string, boolean]> = [
    ["first_win", wins >= 1],
    ["unbeaten_5", maxUnbeaten >= 5],
    ["debt_free", userClub.finances.totalDebt === 0 && userClub.finances.balance >= 10_000_000],
    ["youth_gem", hasYouthGem],
    ["ballon_dor_club", hasBallonDor],
    ["triple_crown", trophies >= 3],
    ["david_vs_goliath", davidWin],
    ["stadium_mogul", Boolean(userClub.stadiumNamingRights)],
    ["season_veteran", completedSeasons >= 1],
  ];

  const newlyUnlocked: Achievement[] = [];
  for (const [key, passed] of checks) {
    if (!passed || existingKeys.has(key)) continue;
    const def = ACHIEVEMENT_CATALOG.find((d) => d.key === key);
    if (!def) continue;
    newlyUnlocked.push({
      id: def.key,
      key: def.key,
      title: def.title,
      description: def.description,
      unlockedAt: currentDate,
    });
  }
  return newlyUnlocked;
}

