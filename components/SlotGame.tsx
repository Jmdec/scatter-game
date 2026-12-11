"use client";
import { useEffect, useRef, useState } from "react";
import {
  MAX_BET,
  MIN_BET,
  MV,
  STEP,
  SYM,
  Item,
  Reel,
  SymId,
  evaluate,
  isFullWild,
  makeReels,
  multIdx,
  multItems,
  nextBet,
  nudgeRoll,
  prevBet,
  reelItems,
  sym,
  wrapM,
} from "@/lib/slot";

const START = 50000;
const KEY = "golden-sky-fortune:v1"; // localStorage key
const SYM_NAME: Record<string, string> = {
  R: "Red brilliant",
  P: "Purple diamond",
  B: "Blue hexagon",
  G: "Green emerald",
  A: "Orange trillion",
  K: "Pink heart",
  Q: "Cyan pear",
  J: "Lime cushion",
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
const fmt = (n: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const col = (v: number) =>
  v >= 1000 ? "v5" : v >= 200 ? "v4" : v >= 50 ? "v3" : v >= 10 ? "v2" : "v1";
const randM = (n: number, ex = false): Item[] =>
  Array.from({ length: n }, () => ({
    v: MV[
      ex
        ? 1 + Math.floor(Math.random() * (MV.length - 1))
        : Math.floor(Math.random() * MV.length)
    ],
  }));
type Anim = { phase: "idle" | "start" | "run"; rows: number; dur: number };
type Job = {
  k: number;
  items: Item[];
  rows: number;
  dur: number;
  final: Item[];
};
const INIT: Reel[] = [
  { sx: 8 },
  { c: ["R", "R", "R"] },
  { c: ["R", "R", "R"] },
];
const INIT_M = multItems(MV.indexOf(50));

export default function SlotGame() {
  const [strips, setStrips] = useState<Item[][]>([
    ...INIT.map(reelItems),
    INIT_M,
  ]);
  const [anims, setAnims] = useState<Anim[]>(
    Array(4).fill({ phase: "idle", rows: 0, dur: 0 }),
  );
  const [hits, setHits] = useState<Set<string>>(new Set());
  const [balance, setBalance] = useState(START);
  const [bet, setBet] = useState(800);
  const [draft, setDraft] = useState<string | null>(null);
  const [ex, setEx] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [auto, setAuto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [win, setWin] = useState(0);
  const [tm, setTm] = useState(0);
  const [msg, setMsg] = useState("Press spin to play");
  const [tx, setTx] = useState("");
  const [pay, setPay] = useState(false);
  const lock = useRef(false),
    reels = useRef(INIT),
    mview = useRef(INIT_M);
  const [ready, setReady] = useState(false);
  // load saved game (balance, bet, extra bet, turbo) once on mount
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (s) {
        if (Number.isFinite(s.balance) && s.balance >= 0) setBalance(s.balance);
        if (Number.isFinite(s.bet) && s.bet >= MIN_BET && s.bet <= MAX_BET)
          setBet(Math.floor(s.bet));
        if (typeof s.ex === "boolean") setEx(s.ex);
        if (typeof s.turbo === "boolean") setTurbo(s.turbo);
      }
    } catch {}
    setReady(true);
  }, []);
  // save on every change (only after the load above, so defaults never overwrite the save)
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify({ balance, bet, ex, turbo }));
    } catch {}
  }, [ready, balance, bet, ex, turbo]);
  const cost = bet * (ex ? 1.5 : 1);
  const commitBet = () => {
    const v = Math.floor(Number(draft));
    if (draft !== null && v >= MIN_BET) setBet(Math.min(v, MAX_BET));
    setDraft(null);
  };

  async function animate(jobs: Job[]) {
    const has = (k: number) => jobs.some((j) => j.k === k);
    setStrips((s) => s.map((x, k) => jobs.find((j) => j.k === k)?.items ?? x));
    setAnims((a) =>
      a.map((x, k) => {
        const j = jobs.find((j) => j.k === k);
        return j ? { phase: "start", rows: j.rows, dur: j.dur } : x;
      }),
    );
    await frame();
    await frame();
    setAnims((a) => a.map((x, k) => (has(k) ? { ...x, phase: "run" } : x)));
    await sleep(Math.max(...jobs.map((j) => j.dur)));
    setAnims((a) => a.map((x, k) => (has(k) ? { ...x, phase: "idle" } : x)));
    setStrips((s) => s.map((x, k) => jobs.find((j) => j.k === k)?.final ?? x));
  }

  async function spin() {
    if (lock.current) return;
    if (balance < cost) {
      const r = Math.max(START, cost);
      setBalance(r);
      setMsg("Coins refilled to " + fmt(r));
      return;
    }
    lock.current = true;
    setBusy(true);
    setWin(0);
    setTm(0);
    setHits(new Set());
    setMsg("");
    setBalance((b) => b - cost);
    setTx("Transaction " + Date.now().toString().slice(-11));
    const demo = location.hash === "#demo",
      t = turbo ? 0.45 : 1;
    const R = makeReels(ex, demo),
      mi = multIdx(ex),
      nud = nudgeRoll(demo);
    const first: Item[] = nud
      ? [{ v: MV[mi] }, { n: nud, c: true }, { v: MV[wrapM(mi - 1, ex)] }]
      : multItems(mi, ex);
    await animate([
      ...[0, 1, 2].map((i) => {
        const n = 12 + i * 6;
        return {
          k: i,
          items: [
            ...reelItems(R[i]),
            ...Array.from({ length: n }, () => ({ id: sym(ex) })),
            ...reelItems(reels.current[i]),
          ],
          rows: n + 3,
          dur: (1000 + i * 380) * t,
          final: reelItems(R[i]),
        };
      }),
      {
        k: 3,
        items: [...first, ...randM(30, ex), ...mview.current],
        rows: 33,
        dur: 2300 * t,
        final: first,
      },
    ]);
    reels.current = R;
    mview.current = first;
    let m = MV[mi];
    setTm(m);
    // every reroll of the side reel is added to the total multiplier
    const reroll = async (count: number, label: string) => {
      const f = count >= 10 ? 0.4 : count >= 5 ? 0.65 : 1; // faster when there are many rerolls
      for (let k = 1; k <= count; k++) {
        const j = multIdx(ex),
          fin = multItems(j, ex);
        await animate([
          {
            k: 3,
            items: [...fin, ...randM(8, ex), ...mview.current],
            rows: 11,
            dur: 800 * t * f,
            final: fin,
          },
        ]);
        mview.current = fin;
        m += MV[j];
        setTm(m);
        setMsg(`${label} reroll ${k}/${count}: +${MV[j]}x → ${m}x`);
        await sleep(450 * t * f);
      }
    };

    const r = evaluate(R, cost);
    if (nud) {
      const fin = multItems(mi, ex);
      if (r.win) {
        // nudge one step to reveal the real first multiplier; the Ex Nudge number = number of rerolls
        await sleep(400);
        await animate([
          {
            k: 3,
            items: [
              { v: MV[wrapM(mi + 1, ex)] },
              { v: MV[mi], c: true },
              { n: nud },
              { v: MV[wrapM(mi - 1, ex)] },
            ],
            rows: 1,
            dur: 500 * t,
            final: fin,
          },
        ]);
        setMsg(`Ex Nudge ${nud} → ${nud} rerolls`);
        await sleep(600 * t);
      } else setStrips((s) => s.map((x, k) => (k === 3 ? fin : x))); // no win: nudge does nothing
      mview.current = fin;
    }
    if (r.win) {
      if (nud) await reroll(nud, "Ex Nudge");
      for (const rl of R) {
        if (!("sx" in rl)) continue;
        await reroll(rl.sx, "Super Wild");
      }
    }

    const total = r.win * m;
    if (total > 0) {
      setHits(r.hits);
      setWin(total);
      setBalance((b) => b + total);
      setMsg(
        (isFullWild(R)
          ? "FULL WILD! "
          : total >= cost * 20
            ? "Big win! "
            : "Win ") +
          fmt(total) +
          ` · ×${m}`,
      );
    }
    lock.current = false;
    setBusy(false);
  }
  const spinRef = useRef(spin);
  spinRef.current = spin;
  useEffect(() => {
    if (auto && !busy) {
      const id = setTimeout(() => spinRef.current(), turbo ? 250 : 700);
      return () => clearTimeout(id);
    }
  }, [auto, busy, turbo]);

  const style = (k: number): React.CSSProperties => {
    const a = anims[k];
    return a.phase === "start"
      ? {
          transform: `translateY(calc(var(--u) * -${a.rows * STEP}))`,
          transition: "none",
        }
      : a.phase === "run"
        ? {
            transform: "translateY(0)",
            transition: `transform ${a.dur}ms cubic-bezier(.3,.05,.25,1.07)`,
          }
        : {};
  };
  const idle = (k: number) => anims[k].phase === "idle";

  const renderItem = (it: Item, i: number, y: number) => {
    if ("sx" in it)
      return (
        <div
          key={y}
          className={`tile super${idle(i) && [...hits].some((h) => h[0] === String(i)) ? " hit" : ""}`}
        >
          Super
          <br />
          Wild<b>{it.sx}</b>
        </div>
      );
    if ("id" in it)
      return (
        <div
          key={y}
          style={{ "--c": SYM[it.id].color } as React.CSSProperties}
          className={`tile${idle(i) && hits.has(`${i}-${y}`) ? " hit" : ""}`}
        >
          {it.id === "W" ? (
            <i>WILD</i>
          ) : (
            <b className={`gem ${SYM[it.id].shape}`} />
          )}
        </div>
      );
    if ("n" in it)
      return (
        <div key={y} className={`mc ${it.c ? "c" : "s"} nud`}>
          EX
          <br />
          NUDGE
          <br />
          {it.n}
        </div>
      );
    return (
      <div key={y} className={`mc ${it.c ? "c" : "s"} ${col(it.v)}`}>
        {it.v}x
      </div>
    );
  };

  return (
    <div className="game">
      <button
        className="abs info"
        aria-label="Paytable"
        onClick={() => setPay(true)}
      >
        i
      </button>
      <h1 className="abs title">Golden Sky Fortune</h1>
      <div
        key={tm}
        className={`abs badge${tm ? " hit" : ""}`}
        title="Total multiplier this round"
      >
        x{tm}
      </div>
      <span className="abs tx">{tx}</span>
      <div className="abs frame">
        {strips.map((items, i) => (
          <div className={i < 3 ? "reel" : "mreel"} key={i}>
            <div className="strip" style={style(i)}>
              {items.map((it, y) => renderItem(it, i, y))}
            </div>
          </div>
        ))}
      </div>
      <div className="abs hero" aria-hidden="true">
        🦅
      </div>
      <p className="abs msg">{msg}</p>
      <div className="abs bar">
        <button
          className={`ex${ex ? " on" : ""}`}
          disabled={busy}
          onClick={() => {
            if (!ex) {
              const fix = (a: Item[]) =>
                a.map((it) => ("v" in it && it.v === 1 ? { ...it, v: 2 } : it));
              mview.current = fix(mview.current);
              setStrips((s) => s.map((x, k) => (k === 3 ? fix(x) : x)));
            }
            setEx(!ex);
          }}
        >
          <b>EX</b>Extra bet <span>{ex ? "ON" : "OFF"}</span>
        </button>
        <button
          className="round q"
          aria-label="Paytable"
          onClick={() => setPay(true)}
        >
          ?
        </button>
        <div className="st bal">
          <small>Balance</small>
          <b>{fmt(balance)}</b>
        </div>
        <div className="coin">
          <button
            aria-label="Lower bet"
            disabled={busy || bet <= MIN_BET}
            onClick={() => setBet(prevBet)}
          >
            −
          </button>
          <div className="st">
            <small>{ex ? `Bet ×1.5 = ${fmt(cost)}` : "Bet"}</small>
            <input
              className="betin"
              aria-label="Bet amount"
              inputMode="numeric"
              maxLength={12}
              disabled={busy}
              value={draft ?? bet.toLocaleString("en-US")}
              onFocus={(e) => {
                setDraft(String(bet));
                e.currentTarget.select();
              }}
              onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
              onBlur={commitBet}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            />
          </div>
          <button
            aria-label="Raise bet"
            disabled={busy || bet >= MAX_BET}
            onClick={() => setBet(nextBet)}
          >
            +
          </button>
        </div>
        <div className="st wn">
          <small>WIN</small>
          <b>{fmt(win)}</b>
        </div>
        <button
          className={`round push${turbo ? " on" : ""}`}
          aria-label="Turbo"
          onClick={() => setTurbo((v) => !v)}
        >
          ⚡
        </button>
        <button
          className={`round au${auto ? " on" : ""}`}
          aria-label="Auto spin"
          onClick={() => setAuto((v) => !v)}
        >
          ↻
        </button>
        <button
          className={`spin${busy ? " go" : ""}`}
          aria-label="Spin"
          disabled={busy}
          onClick={spin}
        >
          ⟳
        </button>
      </div>
      <span className="abs ver">v_1_0</span>
      <div className={`abs pay${pay ? " open" : ""}`}>
        <button aria-label="Close" onClick={() => setPay(false)}>
          ✕
        </button>
        <b className="pt-title">Paytable</b>
        <small className="pt-sub">
          Pays × your total bet for each winning line (3 of a kind, left to
          right, 5 lines). Highest pay first.
        </small>
        <ol className="pt">
          {(Object.keys(SYM) as SymId[])
            .sort((x, y) => SYM[y].pay - SYM[x].pay)
            .map((k, i) => (
              <li
                key={k}
                style={{ "--c": SYM[k].color } as React.CSSProperties}
              >
                <span className="rk">{i + 1}</span>
                <span className="ic">
                  {k === "W" ? (
                    <i>WILD</i>
                  ) : (
                    <b className={`gem ${SYM[k].shape}`} />
                  )}
                </span>
                <span className="nm">
                  {k === "W" ? "Wild (3 in a line)" : SYM_NAME[k]}
                </span>
                <span className="pv">{SYM[k].pay}x</span>
              </li>
            ))}
        </ol>
        <p className="pt-note">
          <b>Wild</b> replaces any symbol. Rarely, <b>Full Wild</b> turns every
          cell Wild and all 5 lines pay 25x. <b>Super Wild</b> fills a whole
          reel; on a win the side reel rerolls as many times as its number and
          every roll is added to the multiplier. <b>Ex Nudge</b> lands only on
          the side reel (right end) and rerolls it as many times as its number
          (Ex Nudge 10 = 10 rerolls), all added together. Rerolls only happen on
          a win. Every win is multiplied by the side reel (1x–1000x per roll).
          Bet has no limit: use − / + or tap the bet to type any amount. Extra
          bet costs 1.5× bet, pays on the full 1.5× stake, and the side reel
          never shows 1x (starts at 2x).
        </p>
      </div>
    </div>
  );
}
