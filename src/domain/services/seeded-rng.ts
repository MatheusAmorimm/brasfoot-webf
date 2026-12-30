export interface SeededRng {
  state: number;
  next(): number; // [0, 1)
  int(min: number, maxInclusive: number): number;
  chance(probability: number): boolean;
  pick<T>(items: readonly T[]): T;
  uuid(): string;
}

export function createSeededRng(seed: number): SeededRng {
  let state = seed >>> 0 || 123456789;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const hex = (n: number): string =>
    Math.floor(next() * 16 ** n)
      .toString(16)
      .padStart(n, "0");

  return {
    get state(): number {
      return state;
    },
    set state(v: number) {
      state = v >>> 0 || 1;
    },
    next,
    int(min: number, maxInclusive: number): number {
      if (maxInclusive <= min) return min;
      return min + Math.floor(next() * (maxInclusive - min + 1));
    },
    chance(probability: number): boolean {
      if (probability <= 0) return false;
      if (probability >= 1) return true;
      return next() < probability;
    },
    pick<T>(items: readonly T[]): T {
      const idx = Math.floor(next() * items.length);
      const item = items[idx];
      if (item === undefined) {
        throw new Error("Cannot pick from an empty array");
      }
      return item;
    },
    uuid(): string {
      const variant = ((Math.floor(next() * 4) + 8) & 0xf).toString(16);
      return `${hex(8)}-${hex(4)}-4${hex(3)}-${variant}${hex(3)}-${hex(12)}`;
    },
  };
}

export function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function addDays(isoDate: string, days: number): string {
  const [y = 2026, m = 1, d = 1] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function parseIsoDate(isoDate: string): { year: number; month: number; day: number } {
  const [year = 2026, month = 1, day = 1] = isoDate.split("-").map(Number);
  return { year, month, day };
}

export function compareIsoDates(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

