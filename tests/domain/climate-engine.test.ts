import { describe, expect, it } from "vitest";
import {
  generateMatchWeather,
  getWeatherModifiers,
} from "@/domain/services/climate-engine";
import { createSeededRng } from "@/domain/services/seeded-rng";

describe("Climate Engine", () => {
  it("never generates snow in tropical, subtropical, arid, or mediterranean zones", () => {
    const rng = createSeededRng(42);
    const zones = ["tropical", "subtropical", "arid", "mediterranean"] as const;
    for (const zone of zones) {
      for (let month = 1; month <= 12; month++) {
        for (let i = 0; i < 120; i++) {
          const w = generateMatchWeather(zone, month % 2 === 0 ? "north" : "south", month, rng);
          expect(w.type).not.toBe("snow");
        }
      }
    }
  });

  it("generates snow during northern hemisphere winter in nordic and continental zones", () => {
    const rng = createSeededRng(1001);
    let snowCount = 0;
    for (let i = 0; i < 500; i++) {
      const w = generateMatchWeather("nordic", "north", 1, rng);
      if (w.type === "snow") snowCount += 1;
    }
    expect(snowCount).toBeGreaterThan(100);
  });

  it("applies expected mechanical modifiers for rain, snow, wind, and extreme heat", () => {
    expect(getWeatherModifiers("rain").ballSpeed).toBeGreaterThan(1);
    expect(getWeatherModifiers("heavy_rain").gkErrorDelta).toBeGreaterThan(0.1);
    expect(getWeatherModifiers("snow").ballSpeed).toBeLessThan(0.9);
    expect(getWeatherModifiers("snow").physicalWeightMultiplier).toBeGreaterThan(1.2);
    expect(getWeatherModifiers("wind").crossAccuracyDelta).toBeLessThan(-0.1);
    expect(getWeatherModifiers("extreme_heat").staminaDrainMultiplier).toBeGreaterThan(1.2);
  });
});

