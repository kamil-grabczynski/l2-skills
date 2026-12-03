import type { ArmorSet, BookInfo, Buff, ChronicleData, Dye, ChronicleRef, Evolution, Preset, Row, SkillLevel, Spawns } from "../types";
import i18n from "../i18n";
import type { Template } from "./charStats";

const BASE = import.meta.env.BASE_URL;

export const skillIconUrl = (file: string) => `${BASE}icons/skills/${file}`;
export const classIconUrl = (icon: string) => `${BASE}icons/classes/${icon}.svg`;
export const itemIconUrl = (icon: string) => `${BASE}icons/items/${icon}.png`;

/** Item name as the game shows it, a fallback when the wiki has no page for the item. */
export const bookName = (data: ChronicleData, id: number | string) => data.books[id] || `item ${id}`;
/** Kind of item from the first word of its name: Spellbook, Amulet, Ancient Book, Forgotten Scroll… */
export const bookKind = (name: string) => (name.includes(":") ? name.split(":")[0].trim() : "");

export const RACE_ORDER = ["Human", "Elf", "Elven", "Dark Elf", "Dark Elven", "Orc", "Dwarf", "Dwarven", "Kamael"];
/** The wiki names some races in two ways; both use one translation key. */
const RACE_KEY: Record<string, string> = { Elven: "Elf", "Dark Elven": "Dark Elf", Dwarven: "Dwarf" };
export const raceKey = (race: string) => RACE_KEY[race] ?? race;
/** Reads the current language: components using it must call useTranslation to follow language changes. */
export const raceLabel = (race: string) => i18n.t(`race.${raceKey(race) as "Human"}`, { defaultValue: race });
export const raceRank = (race: string) => {
  const i = RACE_ORDER.indexOf(race);
  return i < 0 ? 99 : i;
};

/** Character level of each class change: base, 1st, 2nd, 3rd profession. */
export const TIER_START = [1, 20, 40, 76];
export const tierLabel = (depth: number) => i18n.t(`tier.${depth as 0}`);

/** A data file the server did not return; the message is translated when it is shown. */
export class LoadError extends Error {
  constructor(readonly path: string, readonly status: number) {
    super(`could not load ${path} (${status})`);
  }
}
export const errorText = (e: Error) =>
  i18n.t("app.error", {
    message: e instanceof LoadError ? i18n.t("app.loadFailed", { path: e.path, status: e.status }) : e.message,
  });

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(BASE + path);
  if (!res.ok) throw new LoadError(path, res.status);
  return res.json() as Promise<T>;
}

export const loadIndex = () => getJson<ChronicleRef[]>("data/index.json");

let evolution: Promise<Evolution> | null = null;
export function loadEvolution(): Promise<Evolution> {
  if (!evolution) {
    evolution = getJson<Evolution>("data/evolution.json");
    evolution.catch(() => (evolution = null));
  }
  return evolution;
}

const cache = new Map<string, Promise<ChronicleData>>();
export function loadChronicle(slug: string): Promise<ChronicleData> {
  let p = cache.get(slug);
  if (!p) {
    p = getJson<ChronicleData>(`data/${slug}.json`);
    p.catch(() => cache.delete(slug));
    cache.set(slug, p);
  }
  return p;
}

const bookCache = new Map<string, Promise<Record<string, BookInfo>>>();
/** Shops and drops of the chronicle's spellbooks, loaded when a book page opens. */
export function loadBooks(slug: string): Promise<Record<string, BookInfo>> {
  let p = bookCache.get(slug);
  if (!p) {
    p = getJson<Record<string, BookInfo>>(`data/books/${slug}.json`);
    p.catch(() => bookCache.delete(slug));
    bookCache.set(slug, p);
  }
  return p;
}

const LEVEL_BUCKETS = 32;
const levelCache = new Map<string, Promise<Record<string, Record<string, SkillLevel>>>>();
/** Server data of every level of one skill; a chronicle's skills are split into LEVEL_BUCKETS files. */
export async function loadSkillLevels(slug: string, id: number | string): Promise<Record<string, SkillLevel>> {
  const key = `${slug}/${Number(id) % LEVEL_BUCKETS}`;
  let p = levelCache.get(key);
  if (!p) {
    p = getJson<Record<string, Record<string, SkillLevel>>>(`data/levels/${key}.json`);
    p.catch(() => levelCache.delete(key));
    levelCache.set(key, p);
  }
  return (await p)[id] ?? {};
}

const buffCache = new Map<string, Promise<Buff[]>>();
/** Buffs and debuffs that change attack or casting speed or skill reuse in the chronicle. */
export function loadBuffs(slug: string): Promise<Buff[]> {
  let p = buffCache.get(slug);
  if (!p) {
    p = getJson<Buff[]>(`data/buffs/${slug}.json`);
    p.catch(() => buffCache.delete(slug));
    buffCache.set(slug, p);
  }
  return p;
}

const setCache = new Map<string, Promise<ArmorSet[]>>();
/** Armor sets of the chronicle that change attack or casting speed, DEX or WIT. */
export function loadSets(slug: string): Promise<ArmorSet[]> {
  let p = setCache.get(slug);
  if (!p) {
    p = getJson<ArmorSet[]>(`data/sets/${slug}.json`);
    p.catch(() => setCache.delete(slug));
    setCache.set(slug, p);
  }
  return p;
}

const dyeCache = new Map<string, Promise<Dye[]>>();
/** Dyes of the chronicle and the classes that may draw them. */
export function loadDyes(slug: string): Promise<Dye[]> {
  let p = dyeCache.get(slug);
  if (!p) {
    p = getJson<Dye[]>(`data/dyes/${slug}.json`);
    p.catch(() => dyeCache.delete(slug));
    dyeCache.set(slug, p);
  }
  return p;
}

/** STR, DEX, CON, INT, WIT, MEN of a class: base stats, the same for its whole path and every chronicle. */
export type BaseStats = Record<"str" | "dex" | "con" | "int" | "wit" | "men", number>;
let stats: Promise<Record<string, BaseStats>> | null = null;
/** Base stats of every class. */
export function loadStats(): Promise<Record<string, BaseStats>> {
  if (!stats) {
    stats = getJson<Record<string, BaseStats>>("data/stats.json");
    stats.catch(() => (stats = null));
  }
  return stats;
}

let templates: Promise<Record<string, Template>> | null = null;
/** HP / MP / CP, base P.Atk, speeds… of every class (player templates). */
export function loadTemplates(): Promise<Record<string, Template>> {
  if (!templates) {
    templates = getJson<Record<string, Template>>("data/templates.json");
    templates.catch(() => (templates = null));
  }
  return templates;
}

export const mapUrl = (file: string) => `${BASE}maps/${file}`;

const spawnCache = new Map<string, Promise<Spawns>>();
/** Spawn areas of the monsters that drop the chronicle's spellbooks. */
export function loadSpawns(slug: string): Promise<Spawns> {
  let p = spawnCache.get(slug);
  if (!p) {
    p = getJson<Spawns>(`data/spawns/${slug}.json`);
    p.catch(() => spawnCache.delete(slug));
    spawnCache.set(slug, p);
  }
  return p;
}

export function chainOf(data: ChronicleData, cls: string): string[] {
  const out: string[] = [];
  for (let c: string | null = cls; c && data.classes[c]; c = data.classes[c].parent) out.unshift(c);
  return out;
}

export const depthOf = (data: ChronicleData, cls: string) => chainOf(data, cls).length - 1;

/** All learnable skill levels for a class path; a level taught by two classes counts once, at the lower level. */
export function buildRows(data: ChronicleData, chain: string[]): Row[] {
  const seen = new Map<string, Row>();
  for (const c of chain) {
    for (const [l, id, lv, sp, book] of data.classes[c].rows) {
      const key = `${id}:${lv}`;
      const prev = seen.get(key);
      if (!prev || l < prev.l) {
        seen.set(key, {
          key, l, id, lv, sp, book: book ?? 0, cls: c,
          sk: data.skills[id] ?? { n: `Skill ${id}`, i: "", p: 0, d: {} },
        });
      }
    }
  }
  return [...seen.values()];
}

export const maxLevelOf = (rows: Row[]) => rows.reduce((m, r) => Math.max(m, r.l), 1);

/**
 * One preset per profession in the path (until the next class change), then the classes the current one can
 * change into (picking one switches to it); a class with no further profession gets the whole range instead.
 */
export function presetsFor(data: ChronicleData, chain: string[], maxLv: number): Preset[] {
  const out: Preset[] = chain.map((c, i) => ({
    label: data.classes[c].name,
    from: TIER_START[i] ?? 1,
    to: TIER_START[i + 1] ? Math.min(TIER_START[i + 1] - 1, maxLv) : maxLv,
  }));
  const last = chain[chain.length - 1];
  const next = Object.keys(data.classes).filter((c) => data.classes[c].parent === last);
  if (!next.length) {
    out.push({ label: null, from: 1, to: maxLv });
    return out;
  }
  const i = chain.length;
  for (const c of next) {
    const top = maxLevelOf(buildRows(data, [...chain, c]));
    out.push({
      label: data.classes[c].name,
      cls: c,
      from: TIER_START[i] ?? 1,
      to: TIER_START[i + 1] ? Math.min(TIER_START[i + 1] - 1, top) : top,
    });
  }
  return out;
}

export function defaultClass(data: ChronicleData): string {
  return data.classes.fighter ? "fighter" : Object.keys(data.classes)[0];
}

/** Short tab labels, as the wiki abbreviates the chronicles. */
const CHRONICLE_SHORT: Record<string, string> = {
  interlude: "IL", kamael: "K", hellbound: "HB", gracia1: "G1", gracia2: "G2",
  "gracia-final": "GF", "gracia-epilogue": "GE", freya: "F", "hi-five": "H5",
};
export const chronicleLabel = (slug: string) => CHRONICLE_SHORT[slug] ?? slug.toUpperCase();
