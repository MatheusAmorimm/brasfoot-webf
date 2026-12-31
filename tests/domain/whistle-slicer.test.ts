import { describe, expect, it } from "vitest";
import {
  detectAudioBursts,
  selectWhistleSegments,
} from "@/presentation/lib/whistle-slicer";

function synthesizeFiveWhistles(sampleRate = 1000): Float32Array {
  // 5 whistles: 0.2-1.0 (0.8s), 1.6-2.4 (0.8s), 3.0-3.6 (0.6s), 4.2-4.8 (0.6s), 5.5-7.5 (2.0s longest)
  const totalSamples = sampleRate * 8;
  const buf = new Float32Array(totalSamples);
  const ranges: ReadonlyArray<[number, number]> = [
    [0.2, 1.0],
    [1.6, 2.4],
    [3.0, 3.6],
    [4.2, 4.8],
    [5.5, 7.5],
  ];
  for (const [start, end] of ranges) {
    for (let i = Math.floor(start * sampleRate); i < Math.floor(end * sampleRate); i++) {
      buf[i] = Math.sin(i * 0.4) * 0.9;
    }
  }
  return buf;
}

describe("whistle-slicer", () => {
  it("detects 5 whistle bursts and maps 1st, 2nd, and longest 5th accurately", () => {
    const samples = synthesizeFiveWhistles(1000);
    const bursts = detectAudioBursts(samples, 1000);
    expect(bursts.length).toBe(5);

    const mapped = selectWhistleSegments(bursts);
    // 1st whistle ~ 0.2s - 1.0s
    expect(mapped.first.startSec).toBeCloseTo(0.2, 1);
    expect(mapped.first.endSec).toBeCloseTo(1.0, 1);
    // 2nd whistle ~ 1.6s - 2.4s
    expect(mapped.second.startSec).toBeCloseTo(1.6, 1);
    expect(mapped.second.endSec).toBeCloseTo(2.4, 1);
    // 5th (longest) whistle ~ 5.5s - 7.5s
    expect(mapped.longestFifth.startSec).toBeCloseTo(5.5, 1);
    expect(mapped.longestFifth.endSec).toBeCloseTo(7.5, 1);
    expect(mapped.longestFifth.endSec - mapped.longestFifth.startSec).toBeGreaterThan(
      mapped.first.endSec - mapped.first.startSec,
    );
  });

  it("returns safe fallback ranges when no bursts are detected", () => {
    const mapped = selectWhistleSegments([]);
    expect(mapped.first.endSec).toBeGreaterThan(mapped.first.startSec);
    expect(mapped.second.endSec).toBeGreaterThan(mapped.second.startSec);
    expect(mapped.longestFifth.endSec).toBeGreaterThan(mapped.longestFifth.startSec);
  });
});

