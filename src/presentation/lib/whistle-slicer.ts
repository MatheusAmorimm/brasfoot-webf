export interface AudioSegment {
  readonly startSec: number;
  readonly endSec: number;
}

/**
 * Pure RMS envelope detector that finds individual whistle bursts inside a
 * multi-whistle audio track so each whistle can be played with millisecond precision.
 */
export function detectAudioBursts(
  samples: Float32Array,
  sampleRate: number,
  options?: {
    readonly windowSec?: number;
    readonly thresholdRatio?: number;
    readonly minSilenceSec?: number;
    readonly minBurstSec?: number;
    readonly padSec?: number;
  },
): readonly AudioSegment[] {
  if (samples.length === 0 || sampleRate <= 0) return [];

  const windowSec = options?.windowSec ?? 0.02;
  const thresholdRatio = options?.thresholdRatio ?? 0.08;
  const minSilenceSec = options?.minSilenceSec ?? 0.14;
  const minBurstSec = options?.minBurstSec ?? 0.18;
  const padSec = options?.padSec ?? 0.025;

  const winSize = Math.max(1, Math.floor(sampleRate * windowSec));
  const winCount = Math.floor(samples.length / winSize);
  if (winCount === 0) return [];

  const rmsValues = new Float32Array(winCount);
  let maxRms = 0;
  for (let w = 0; w < winCount; w++) {
    let sumSq = 0;
    const offset = w * winSize;
    for (let i = 0; i < winSize; i++) {
      const s = samples[offset + i] ?? 0;
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / winSize);
    rmsValues[w] = rms;
    if (rms > maxRms) maxRms = rms;
  }

  if (maxRms <= 0.0001) return [];
  const threshold = maxRms * thresholdRatio;
  const totalSec = samples.length / sampleRate;

  const rawSegments: Array<{ startSec: number; endSec: number }> = [];
  let activeStart = -1;
  let silenceWindows = 0;
  const maxGapWindows = Math.max(1, Math.round(minSilenceSec / windowSec));

  for (let w = 0; w < winCount; w++) {
    const active = (rmsValues[w] ?? 0) >= threshold;
    if (active) {
      if (activeStart === -1) activeStart = w;
      silenceWindows = 0;
    } else if (activeStart !== -1) {
      silenceWindows += 1;
      if (silenceWindows >= maxGapWindows) {
        const endWin = w - silenceWindows + 1;
        rawSegments.push({
          startSec: activeStart * windowSec,
          endSec: endWin * windowSec,
        });
        activeStart = -1;
        silenceWindows = 0;
      }
    }
  }
  if (activeStart !== -1) {
    rawSegments.push({
      startSec: activeStart * windowSec,
      endSec: (winCount - silenceWindows) * windowSec,
    });
  }

  return rawSegments
    .filter((seg) => seg.endSec - seg.startSec >= minBurstSec)
    .map((seg) => ({
      startSec: Math.max(0, Number((seg.startSec - padSec).toFixed(3))),
      endSec: Math.min(totalSec, Number((seg.endSec + padSec).toFixed(3))),
    }));
}

export function selectWhistleSegments(
  detected: readonly AudioSegment[],
): {
  readonly first: AudioSegment;
  readonly second: AudioSegment;
  readonly longestFifth: AudioSegment;
} {
  const fallbackFirst: AudioSegment = { startSec: 0.05, endSec: 1.5 };
  const fallbackSecond: AudioSegment = { startSec: 2.0, endSec: 3.4 };
  const fallbackFifth: AudioSegment = { startSec: 7.4, endSec: 10.1 };

  const first = detected[0] ?? fallbackFirst;
  const second = detected[1] ?? first ?? fallbackSecond;

  // Prefer the 5th whistle burst when at least 5 are detected; fall back to the longest burst.
  const fifth = detected[4];
  let longest = fifth ?? fallbackFifth;
  if (detected.length > 0 && !fifth) {
    longest = detected.reduce((best, seg) =>
      seg.endSec - seg.startSec > best.endSec - best.startSec ? seg : best,
    );
  } else if (fifth && detected.length >= 5) {
    // Verify the 5th burst or an even longer closing whistle if multiple exist
    const actualLongest = detected.reduce((best, seg) =>
      seg.endSec - seg.startSec > best.endSec - best.startSec ? seg : best,
    );
    longest =
      actualLongest.endSec - actualLongest.startSec >
      (fifth.endSec - fifth.startSec) * 1.15
        ? actualLongest
        : fifth;
  }

  return { first, second, longestFifth: longest };
}

