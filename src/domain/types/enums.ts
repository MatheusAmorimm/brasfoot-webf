export type GameMode = "classic" | "realistic";

export type CalendarType = "annual" | "european";

export type Confederation =
  | "CONMEBOL"
  | "UEFA"
  | "CONCACAF"
  | "AFC"
  | "CAF"
  | "OFC";

export type ClimateZone =
  | "tropical"
  | "subtropical"
  | "temperate_atlantic"
  | "temperate_continental"
  | "mediterranean"
  | "nordic"
  | "arid"
  | "southern_temperate";

export type Hemisphere = "north" | "south";

export type WeatherType =
  | "clear"
  | "cloudy"
  | "rain"
  | "heavy_rain"
  | "snow"
  | "wind"
  | "extreme_heat";

export type TimeOfDay = "day" | "dusk" | "night";

export type Position =
  | "GOL"
  | "ZAG"
  | "LD"
  | "LE"
  | "ALA"
  | "VOL"
  | "MC"
  | "MEI"
  | "MD"
  | "ME"
  | "PD"
  | "PE"
  | "SA"
  | "ATA";

export type PreferredFoot = "left" | "right" | "both";

export type PlayStyle =
  | "clinical_finisher"
  | "finesse_shot"
  | "playmaker"
  | "engine"
  | "ball_winner"
  | "leader"
  | "penalty_saver"
  | "aerial_threat"
  | "speedster"
  | "dead_ball"
  | "dribbler"
  | "sweeper_keeper";

export type TacticalFormation =
  | "5-4-1"
  | "5-3-2"
  | "4-5-1"
  | "4-4-2"
  | "4-3-3"
  | "3-5-2"
  | "3-4-3"
  | "4-2-3-1"
  | "4-1-4-1";

export type TacticalMentality = "defensive" | "balanced" | "attacking";

export type MarkingStyle = "light" | "heavy" | "very_heavy";

export type AttackFocus = "center" | "wings";

export type CompetitionType =
  | "league"
  | "state_cup"
  | "national_cup"
  | "continental_cup"
  | "international";

export type AwardType =
  | "totw"
  | "potm"
  | "team_of_month"
  | "league_mvp"
  | "top_scorer"
  | "top_assister"
  | "golden_glove"
  | "breakthrough_u21"
  | "tots"
  | "ballon_dor"
  | "fifa_the_best"
  | "puskas"
  | "golden_shoe"
  | "best_coach";

export type NewsCategory =
  | "match_result"
  | "press_interview"
  | "award"
  | "transfer"
  | "crisis"
  | "transferban"
  | "extreme_weather"
  | "season_transition";

export type ThemeId = "dark" | "classic" | "light";

export type SponsorshipSlot =
  | "master"
  | "sleeve"
  | "back"
  | "shorts"
  | "naming_rights";

export type StadiumEventType = "concert" | "festival" | "corporate";

export const ALL_POSITIONS: readonly Position[] = [
  "GOL",
  "ZAG",
  "LD",
  "LE",
  "ALA",
  "VOL",
  "MC",
  "MEI",
  "MD",
  "ME",
  "PD",
  "PE",
  "SA",
  "ATA",
] as const;

export const POSITION_LABELS_PT: Record<Position, string> = {
  GOL: "Goleiro",
  ZAG: "Zagueiro",
  LD: "Lateral Direito",
  LE: "Lateral Esquerdo",
  ALA: "Ala",
  VOL: "Volante",
  MC: "Meia Central",
  MEI: "Meia-Atacante",
  MD: "Meia Direito",
  ME: "Meia Esquerdo",
  PD: "Ponta Direita",
  PE: "Ponta Esquerda",
  SA: "Segundo Atacante",
  ATA: "Centroavante",
};

export const WEATHER_LABELS_PT: Record<WeatherType, string> = {
  clear: "Tempo Aberto",
  cloudy: "Nublado",
  rain: "Chuva",
  heavy_rain: "Chuva Forte",
  snow: "Neve",
  wind: "Vento Forte",
  extreme_heat: "Calor Intenso",
};

export type PenaltyTargetZone =
  | "top_left"
  | "bottom_left"
  | "center"
  | "top_right"
  | "bottom_right";

export type PenaltySide = "for" | "against";

export type PenaltyMissVariant = "over_bar" | "hit_post_left" | "hit_post_right";

