export type SymId = "R" | "P" | "B" | "G" | "A" | "K" | "Q" | "J" | "W";
// shape, color, weight, line pay (x total bet)
export const SYM: Record<
  SymId,
  { shape: string; color: string; weight: number; pay: number }
> = {
  R: { shape: "brilliant", color: "#ff2a3d", weight: 8, pay: 10 },
  P: { shape: "rhombus", color: "#b44dff", weight: 10, pay: 5 },
  B: { shape: "hex", color: "#2f8fff", weight: 12, pay: 3 },
  G: { shape: "emerald", color: "#22d36b", weight: 14, pay: 2 },
  A: { shape: "trillion", color: "#ff9f1a", weight: 16, pay: 1.5 },
  K: { shape: "heart", color: "#ff5fbf", weight: 17, pay: 1 },
  Q: { shape: "pear", color: "#2fd8ff", weight: 18, pay: 0.8 },
  J: { shape: "cushion", color: "#9be52e", weight: 18, pay: 0.5 },
  W: { shape: "wild", color: "#ffd700", weight: 2, pay: 25 },
};
const IDS = Object.keys(SYM) as SymId[];
// No upper limit: bet ladder is 1-2-5 steps (plus 800) all the way up; any amount can also be typed in
export const MIN_BET = 1,
  MAX_BET = 1e12;
const LADDER = (() => {
  const a = [800];
  for (let e = 1; e <= MAX_BET; e *= 10) a.push(e, e * 2, e * 5);
  return a.filter((v) => v <= MAX_BET).sort((x, y) => x - y);
})();
export const nextBet = (v: number) => LADDER.find((x) => x > v) ?? MAX_BET;
export const prevBet = (v: number) =>
  [...LADDER].reverse().find((x) => x < v) ?? MIN_BET;
export const LINES = [
  [0, 0, 0],
  [1, 1, 1],
  [2, 2, 2],
  [0, 1, 2],
  [2, 1, 0],
];
export const MV = [1, 2, 3, 5, 10, 15, 20, 50, 100, 200, 500, 1000];
const MW = [60, 18, 9, 5, 3, 1.5, 0.8, 0.4, 0.15, 0.06, 0.02, 0.006];
const SX = [2, 3, 5, 8],
  SXW = [50, 30, 15, 5];
const NV = [3, 5, 8, 10, 15, 20],
  NW = [40, 30, 15, 8, 5, 2]; // number of rerolls
export const STEP = 11.8; // cqw per row (tile + gap)

export type Reel = { sx: number } | { c: SymId[] };
export type Item =
  | { sx: number }
  | { id: SymId }
  | { v: number; c?: boolean }
  | { n: number; c?: boolean };

function pick<T>(a: T[], w: number[]): T {
  let r = Math.random() * w.reduce((x, y) => x + y, 0);
  for (let i = 0; i < a.length; i++) {
    r -= w[i];
    if (r < 0) return a[i];
  }
  return a[a.length - 1];
}
export const sym = (ex: boolean) =>
  pick(
    IDS,
    IDS.map((k) => (k === "W" ? (ex ? 2.05 : 2) : SYM[k].weight)),
  );
// Super Wild: number = rerolls of the side reel (Ex Nudge never appears on it, only on the side reel)
export const makeReel = (ex: boolean, demo = false): Reel =>
  Math.random() < (demo ? 0.3 : ex ? 0.0037 : 0.0035)
    ? { sx: pick(SX, SXW) }
    : { c: [sym(ex), sym(ex), sym(ex)] };
// Full Wild: every cell on all 3 reels is Wild (all 5 lines pay the Wild prize)
export const FULL_WILD = { normal: 0.0003, extra: 0.0003, demo: 0.1 }; // ~1 in 3,300 spins (#demo: 10%)
export const makeReels = (ex: boolean, demo = false): Reel[] =>
  Math.random() <
  (demo ? FULL_WILD.demo : ex ? FULL_WILD.extra : FULL_WILD.normal)
    ? [0, 1, 2].map(() => ({ c: ["W", "W", "W"] as SymId[] }))
    : [0, 1, 2].map(() => makeReel(ex, demo));
export const isFullWild = (R: Reel[]) =>
  R.every((r) => "c" in r && r.c.every((k) => k === "W"));
// Ex Nudge landing on the side reel (0 = none); value = number of rerolls
export const nudgeRoll = (demo = false) =>
  Math.random() < (demo ? 0.25 : 0.025) ? pick(NV, NW) : 0;
// Extra bet: 1x never lands or shows on the side reel (starts at 2x)
export function multIdx(ex: boolean) {
  const w = MW.slice();
  if (ex) w[0] = 0;
  return MV.indexOf(pick(MV, w));
}
export const wrapM = (k: number, ex: boolean) => {
  const n = MV.length,
    lo = ex ? 1 : 0;
  return k >= n ? lo : k < lo ? n - 1 : k;
};
export const reelItems = (r: Reel): Item[] =>
  "sx" in r ? [{ sx: r.sx }] : r.c.map((id) => ({ id }));
export const multItems = (i: number, ex = false): Item[] => [
  { v: MV[wrapM(i + 1, ex)] },
  { v: MV[i], c: true },
  { v: MV[wrapM(i - 1, ex)] },
];

export function evaluate(R: Reel[], bet: number) {
  const at = (r: number, y: number): SymId => {
    const x = R[r];
    return "sx" in x ? "W" : x.c[y];
  };
  let win = 0;
  const hits = new Set<string>();
  for (const L of LINES) {
    const s = L.map((y, r) => at(r, y)),
      base = s.find((k) => k !== "W") ?? "W";
    if (s.every((k) => k === base || k === "W")) {
      win += SYM[base].pay * bet;
      L.forEach((y, r) => hits.add(`${r}-${y}`));
    }
  }
  return { win, hits };
}
