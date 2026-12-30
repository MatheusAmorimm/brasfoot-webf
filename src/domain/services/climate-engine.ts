import type { MatchWeatherSnapshot, WeatherModifiers } from "@/domain/entities/fixture";
import type { SeededRng } from "@/domain/services/seeded-rng";
import type { ClimateZone, Hemisphere, TimeOfDay, WeatherType } from "@/domain/types/enums";

interface SeasonProfile {
  readonly baseTempC: number;
  readonly snowChance: number;
  readonly rainChance: number;
  readonly heavyRainChance: number;
  readonly windChance: number;
  readonly heatChance: number;
}

const SNOW_FREE_ZONES: ReadonlySet<ClimateZone> = new Set([
  "tropical",
  "subtropical",
  "arid",
  "mediterranean",
]);

function getSeasonFactor(month: number, hemisphere: Hemisphere): "summer" | "autumn" | "winter" | "spring" {
  // Normalize month to Northern Hemisphere equivalent (1=Jan, 7=Jul)
  const nhMonth = hemisphere === "north" ? month : ((month + 5) % 12) + 1;
  if (nhMonth === 12 || nhMonth <= 2) return "winter";
  if (nhMonth <= 5) return "spring";
  if (nhMonth <= 8) return "summer";
  return "autumn";
}

function getProfile(zone: ClimateZone, month: number, hemisphere: Hemisphere): SeasonProfile {
  const season = getSeasonFactor(month, hemisphere);

  switch (zone) {
    case "tropical":
      return {
        baseTempC: season === "summer" ? 31 : 27,
        snowChance: 0,
        rainChance: season === "summer" ? 0.24 : 0.14,
        heavyRainChance: season === "summer" ? 0.12 : 0.05,
        windChance: 0.05,
        heatChance: season === "summer" ? 0.24 : 0.1,
      };
    case "subtropical":
      return {
        baseTempC: season === "summer" ? 28 : season === "winter" ? 15 : 22,
        snowChance: 0,
        rainChance: 0.18,
        heavyRainChance: season === "summer" ? 0.08 : 0.04,
        windChance: season === "winter" ? 0.12 : 0.06,
        heatChance: season === "summer" ? 0.18 : 0.02,
      };
    case "arid":
      return {
        baseTempC: season === "summer" ? 36 : season === "winter" ? 20 : 28,
        snowChance: 0,
        rainChance: 0.02,
        heavyRainChance: 0.005,
        windChance: 0.14,
        heatChance: season === "summer" ? 0.42 : 0.08,
      };
    case "mediterranean":
      return {
        baseTempC: season === "summer" ? 30 : season === "winter" ? 11 : 20,
        snowChance: 0,
        rainChance: season === "winter" ? 0.2 : 0.07,
        heavyRainChance: season === "autumn" ? 0.06 : 0.02,
        windChance: 0.09,
        heatChance: season === "summer" ? 0.2 : 0,
      };
    case "temperate_atlantic":
      return {
        baseTempC: season === "summer" ? 20 : season === "winter" ? 4 : 12,
        snowChance: season === "winter" ? 0.14 : 0,
        rainChance: season === "winter" ? 0.24 : 0.18,
        heavyRainChance: 0.05,
        windChance: season === "autumn" || season === "winter" ? 0.16 : 0.08,
        heatChance: season === "summer" ? 0.03 : 0,
      };
    case "temperate_continental":
      return {
        baseTempC: season === "summer" ? 24 : season === "winter" ? -1 : 12,
        snowChance: season === "winter" ? 0.3 : 0,
        rainChance: season === "winter" ? 0.12 : 0.16,
        heavyRainChance: season === "summer" ? 0.05 : 0.02,
        windChance: 0.1,
        heatChance: season === "summer" ? 0.08 : 0,
      };
    case "nordic":
      return {
        baseTempC: season === "summer" ? 18 : season === "winter" ? -4 : 7,
        snowChance: season === "winter" ? 0.45 : season === "autumn" ? 0.08 : 0,
        rainChance: season === "winter" ? 0.08 : 0.2,
        heavyRainChance: 0.03,
        windChance: 0.16,
        heatChance: 0,
      };
    case "southern_temperate":
      return {
        baseTempC: season === "summer" ? 26 : season === "winter" ? 9 : 17,
        snowChance: season === "winter" ? 0.04 : 0,
        rainChance: 0.16,
        heavyRainChance: 0.04,
        windChance: 0.14,
        heatChance: season === "summer" ? 0.09 : 0,
      };
  }
}

export function getWeatherModifiers(type: WeatherType): WeatherModifiers {
  switch (type) {
    case "rain":
      return {
        ballSpeed: 1.12,
        passAccuracyDelta: -0.05,
        longShotBonus: 0.08,
        gkErrorDelta: 0.06,
        staminaDrainMultiplier: 1.07,
        physicalWeightMultiplier: 1.05,
        crossAccuracyDelta: -0.04,
      };
    case "heavy_rain":
      return {
        ballSpeed: 1.18,
        passAccuracyDelta: -0.1,
        longShotBonus: 0.12,
        gkErrorDelta: 0.12,
        staminaDrainMultiplier: 1.14,
        physicalWeightMultiplier: 1.12,
        crossAccuracyDelta: -0.08,
      };
    case "snow":
      return {
        ballSpeed: 0.82,
        passAccuracyDelta: -0.12,
        longShotBonus: -0.05,
        gkErrorDelta: 0.05,
        staminaDrainMultiplier: 1.18,
        physicalWeightMultiplier: 1.25,
        crossAccuracyDelta: -0.06,
      };
    case "wind":
      return {
        ballSpeed: 1.0,
        passAccuracyDelta: -0.07,
        longShotBonus: 0.03,
        gkErrorDelta: 0.04,
        staminaDrainMultiplier: 1.04,
        physicalWeightMultiplier: 1.0,
        crossAccuracyDelta: -0.16,
      };
    case "extreme_heat":
      return {
        ballSpeed: 1.02,
        passAccuracyDelta: -0.02,
        longShotBonus: 0.0,
        gkErrorDelta: 0.0,
        staminaDrainMultiplier: 1.28,
        physicalWeightMultiplier: 1.15,
        crossAccuracyDelta: 0.0,
      };
    case "cloudy":
      return {
        ballSpeed: 1.0,
        passAccuracyDelta: 0,
        longShotBonus: 0,
        gkErrorDelta: 0,
        staminaDrainMultiplier: 1.0,
        physicalWeightMultiplier: 1.0,
        crossAccuracyDelta: 0,
      };
    case "clear":
      return {
        ballSpeed: 1.0,
        passAccuracyDelta: 0.01,
        longShotBonus: 0,
        gkErrorDelta: 0,
        staminaDrainMultiplier: 1.0,
        physicalWeightMultiplier: 1.0,
        crossAccuracyDelta: 0,
      };
  }
}

export function generateMatchWeather(
  zone: ClimateZone,
  hemisphere: Hemisphere,
  month: number,
  rng: SeededRng,
): MatchWeatherSnapshot {
  const profile = getProfile(zone, month, hemisphere);
  const roll = rng.next();
  let cursor = 0;
  let type: WeatherType = "clear";

  const snowProb = SNOW_FREE_ZONES.has(zone) ? 0 : profile.snowChance;
  if (roll < (cursor += snowProb)) {
    type = "snow";
  } else if (roll < (cursor += profile.heavyRainChance)) {
    type = "heavy_rain";
  } else if (roll < (cursor += profile.rainChance)) {
    type = "rain";
  } else if (roll < (cursor += profile.windChance)) {
    type = "wind";
  } else if (roll < (cursor += profile.heatChance)) {
    type = "extreme_heat";
  } else if (roll < (cursor += 0.25)) {
    type = "cloudy";
  }

  const tempJitter = rng.int(-4, 4);
  const temperatureC =
    type === "snow"
      ? Math.min(1, profile.baseTempC + tempJitter - 2)
      : type === "extreme_heat"
        ? Math.max(32, profile.baseTempC + rng.int(3, 7))
        : profile.baseTempC + tempJitter;

  const windKmh =
    type === "wind" ? rng.int(35, 62) : type === "heavy_rain" ? rng.int(20, 42) : rng.int(4, 18);
  const visibility =
    type === "snow" ? rng.int(45, 70) : type === "heavy_rain" ? rng.int(55, 78) : 100;
  const timeOfDay: TimeOfDay = rng.pick(["day", "dusk", "night"] as const);

  return {
    type,
    temperatureC,
    windKmh,
    visibility,
    timeOfDay,
    modifiers: getWeatherModifiers(type),
  };
}

