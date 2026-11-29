import type { ArmorSet, ChronicleData, Dye } from "../types";
import { chainOf } from "./data";

/** Dyes add at most +5 to a stat. */
export const DYE_CAP = 5;
export const DYE_SLOTS = 3;
const STAT_ORDER = ["str", "dex", "con", "int", "wit", "men"];

/** "DEX +3 STR −3": the raised stat first */
export const dyeLabel = (d: Dye) =>
  Object.entries(d.s)
    .sort((x, y) => y[1] - x[1] || STAT_ORDER.indexOf(x[0]) - STAT_ORDER.indexOf(y[0]))
    .map(([k, v]) => `${k.toUpperCase()} ${v > 0 ? "+" : "−"}${Math.abs(v)}`)
    .join(" ");

export const setKey = (x: ArmorSet) => [x.n, x.a ?? 0, x.c ?? 0, x.dex ?? 0, x.wit ?? 0].join("|");

/** Dyes that change the stat and that one of the classes may draw, one entry per stat change, best first. */
export function dyesFor(list: Dye[], stat: "dex" | "wit", classes: Set<string>): Dye[] {
  const seen = new Set<string>();
  return list
    .filter((x) => x.s[stat] && x.c.some((c) => classes.has(c)))
    .filter((x) => {
      const k = dyeLabel(x);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((x, y) => (y.s[stat] ?? 0) - (x.s[stat] ?? 0) || dyeLabel(x).localeCompare(dyeLabel(y)));
}

/** The classes that learn this skill and the classes before them on their path. */
export function ownClasses(data: ChronicleData, id: number): Set<string> {
  const out = new Set<string>();
  for (const [c, info] of Object.entries(data.classes)) {
    if (info.rows.some((r) => r[1] === id)) for (const x of chainOf(data, c)) out.add(x);
  }
  return out;
}

/** The classes that can use this skill (at this level): those that learn it and the classes after them on their path. */
export function userClasses(data: ChronicleData, id: number, lv?: number): string[] {
  const learners = new Set(
    Object.keys(data.classes).filter((c) => data.classes[c].rows.some((r) => r[1] === id && (lv === undefined || r[2] === lv))),
  );
  return Object.keys(data.classes)
    .filter((c) => chainOf(data, c).some((x) => learners.has(x)))
    .sort(
      (a, b) =>
        chainOf(data, a)[0].localeCompare(chainOf(data, b)[0]) ||
        chainOf(data, a).length - chainOf(data, b).length ||
        data.classes[a].name.localeCompare(data.classes[b].name),
    );
}
