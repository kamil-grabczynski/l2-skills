import type { BaseStats } from "./data";
import { intBonus, since } from "./debuff";

/** public/data/templates.json: the rest of a class's player template (L2J), see scraper/stats.py. */
export interface Template {
  /** level of the first row of a per-level HP / MP / CP table */
  lv: number;
  /** P.Atk, P.Def, M.Atk, M.Def without gear */
  pa: number;
  pd: number;
  ma: number;
  md: number;
  /** Atk. Spd., Casting Spd., run speed */
  as: number;
  cs: number;
  run: number;
  /** [base at lv, add per level, growth per level] (Interlude), or one value per level from lv (Kamael, High Five) */
  hp: number[];
  mp: number[];
  cp: number[];
}

/** Character stats the buff page shows, in display order. */
export const STAT_KEYS = ["hp", "mp", "cp", "pAtk", "mAtk", "pDef", "mDef", "acc", "eva", "crit", "atkSpd", "castSpd", "speed", "block"] as const;
export type StatKey = (typeof STAT_KEYS)[number];
/** Stats shown only when the skill level changes them: the shield block chance matters only with a shield. */
export const OPTIONAL_STATS = new Set<StatKey>(["block"]);
/** Every shield of every chronicle has a 20% block rate (item data, shield_defense_rate). */
export const SHIELD_RATE = 20;
export type CharStats = Record<StatKey, number>;

/** Stat bonus tables of L2J (Formulas): pow(step, stat - offset), rounded to 0.01. */
const bonus = (step: number, offset: number) => (v: number) =>
  Math.floor(step ** (Math.min(Math.max(v, 1), 99) - offset) * 100 + 0.5) / 100;
const strBonus = bonus(1.036, 34.845);
const dexBonus = bonus(1.009, 19.36);
const conBonus = bonus(1.03, 27.632);
const witBonus = bonus(1.05, 20);
const menBonus = bonus(1.01, -0.06);

/** HP / MP / CP of the template at a level: L2J FuncMaxHpAdd on the Interlude values, the table row on Kamael ones. */
function pool(t: Template, v: number[], level: number): number {
  if (v.length > 3) return v[Math.min(Math.max(level - t.lv, 0), v.length - 1)];
  const [base, add, mod] = v;
  const n = Math.max(level - t.lv, 0);
  return base + (add * n + mod * n * (n + 1) / 2);
}

/**
 * Stats of a class without gear or buffs at a character level (L2J formulas, Interlude):
 * HP / CP x CON bonus, MP x MEN bonus, P.Atk x STR bonus x level modifier, M.Atk x INT bonus² x level modifier²,
 * P.Def x level modifier, M.Def x MEN bonus x level modifier, Accuracy / Evasion = √DEX x 6 + level,
 * Critical Rate = 4 x 10 x DEX bonus, Atk. Spd. / Speed x DEX bonus, Casting Spd. x WIT bonus,
 * shield block chance % = shield rate x DEX bonus (L2J calcShldUse, with any shield).
 */
export function classStats(t: Template, s: BaseStats, level: number): CharStats {
  const lvMod = (level + 89) / 100;
  return {
    hp: pool(t, t.hp, level) * conBonus(s.con),
    mp: pool(t, t.mp, level) * menBonus(s.men),
    cp: pool(t, t.cp, level) * conBonus(s.con),
    pAtk: t.pa * strBonus(s.str) * lvMod,
    mAtk: t.ma * intBonus(s.int) ** 2 * lvMod ** 2,
    pDef: t.pd * lvMod,
    mDef: t.md * menBonus(s.men) * lvMod,
    acc: Math.sqrt(s.dex) * 6 + level,
    eva: Math.sqrt(s.dex) * 6 + level,
    crit: 40 * dexBonus(s.dex),
    atkSpd: t.as * dexBonus(s.dex),
    castSpd: t.cs * witBonus(s.wit),
    speed: t.run * dexBonus(s.dex),
    block: SHIELD_RATE * dexBonus(s.dex),
  };
}

/** Server effects that change a stat of the buff page. */
const FX_STAT: Record<string, StatKey> = {
  "P Max Hp": "hp",
  "P Max Mp": "mp",
  "P Max Cp": "cp",
  "P Physical Attack": "pAtk",
  "P Magical Attack": "mAtk",
  "P Physical Defence": "pDef",
  "P Magical Defence": "mDef",
  "P Hit": "acc",
  "P Avoid": "eva",
  "P Critical Rate": "crit",
  "P Attack Speed": "atkSpd",
  "P Attack Speed By Weapon": "atkSpd",
  "P Magic Speed": "castSpd",
  "P Speed": "speed",
  "P Shield Defence Rate": "block",
};
/** Effects whose rows hold only a percent right after the name: ["P Shield Defence Rate", "30", "-"…]. */
const PERCENT_ONLY = new Set(["P Shield Defence Rate"]);

/** One stat change of a skill level: percent or flat, and the weapons or armor it needs ("" = always). */
export interface StatFx {
  stat: StatKey;
  value: number;
  per: boolean;
  only: string;
}

/** Splits the server effect rows into stat changes the page can count and the rest. */
export function statEffects(fx: string[][] | undefined): { stats: StatFx[]; other: string[][] } {
  const stats: StatFx[] = [];
  const other: string[][] = [];
  for (const row of fx ?? []) {
    const stat = FX_STAT[row[0]];
    if (stat && PERCENT_ONLY.has(row[0]) && Number.isFinite(Number(row[1]))) {
      stats.push({ stat, value: Number(row[1]), per: true, only: "" });
      continue;
    }
    const k = row.findIndex((c, i) => i > 0 && (c === "Per" || c === "Diff"));
    const value = k > 1 ? Number(row[k - 1]) : NaN;
    if (!stat || !Number.isFinite(value)) {
      other.push(row);
      continue;
    }
    const cond = k > 2 ? row[1] : "";
    stats.push({
      stat,
      // the server keeps the critical rate a tenth of what the client shows
      value: stat === "crit" && row[k] === "Diff" ? value * 10 : value,
      per: row[k] === "Per",
      only: cond === "All" || cond === "-" ? "" : cond,
    });
  }
  return { stats, other };
}

/** A stat with the skill level on: percents multiply first, flat values are added after them (L2J function order). */
export function withBuff(base: number, fx: StatFx[]): number {
  const mul = fx.reduce((m, f) => (f.per ? m * (1 + f.value / 100) : m), 1);
  const add = fx.reduce((a, f) => (f.per ? a : a + f.value), 0);
  return Math.max(base * mul + add, 0);
}

/** Highest character level of the chronicle. */
export const maxLevelFor = (slug: string) => (since(slug, "kamael") ? 85 : 80);
