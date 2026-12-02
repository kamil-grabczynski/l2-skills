/** Shapes of public/data/*.json, produced by scraper/scrape.py. */

export interface ChronicleRef {
  slug: string;
  name: string;
}

export interface SkillInfo {
  /** name */
  n: string;
  /** icon file in public/icons/skills ("" when the wiki has none) */
  i: string;
  /** 1 = passive */
  p: 0 | 1;
  /** description per skill level */
  d: Record<string, string>;
  /** exact effect values per skill level, absent when the description already lists them */
  e?: Record<string, string>;
  /** usage data per skill level (active skills) */
  m?: Record<string, SkillMeta>;
  /** what decides whether the debuff lands */
  r?: Resist;
  /** removes the target's buffs: level -> [magic level, chance] */
  x?: { k: "cancel" | "bane"; v: Record<string, [number, number]> };
  /** 1 = hostile instant effect with only a fixed chance in the server data */
  f?: 1;
  /** aggro (effect point) per skill level: < 0 hostile skill, hate on the target; > 0 friendly skill, hate from monsters fighting the target */
  a?: Record<string, number>;
}

export interface Resist {
  /** stat the target resists with, "" = none */
  s: string;
  /** 1 = magic skill (M.Atk, M.Def and spiritshots count) */
  g: 0 | 1;
  /** trait or element of the skill, "" = none */
  t: string;
  /** level -> [magic level, level modifier, base rate (-1 = always lands)] */
  v: Record<string, [number, number, number]>;
}

/** [mp, hp, cast s, reuse s, cast range, area kind, area radius, duration s, success chance %, 1 = toggle?] */
export type SkillMeta = [number, number, number, number, number, string, number, number, number, 1?];

/** [learn level, skill id, skill level, sp, spellbook item id?] */
export type RawRow = [number, number, number, number, number?];

export interface ClassInfo {
  name: string;
  race: string;
  parent: string | null;
  icon?: string;
  rows: RawRow[];
}

export interface ChronicleData {
  slug: string;
  name: string;
  skills: Record<string, SkillInfo>;
  /** spellbook item id -> item name */
  books: Record<string, string>;
  /** spellbook item id -> icon file in public/icons/items (without .png) */
  bi?: Record<string, string>;
  classes: Record<string, ClassInfo>;
}

/** One learnable skill level for the selected class path. */
export interface Row {
  /** "id:lv", unique per class path */
  key: string;
  /** character level at which it is learned */
  l: number;
  id: number;
  lv: number;
  sp: number;
  /** spellbook item id, 0 when none */
  book: number;
  /** class (in the path) that teaches it */
  cls: string;
  sk: SkillInfo;
}

export type SkillType = "all" | "a" | "p";

export interface LevelRange {
  from: number;
  to: number;
}

export interface Preset extends LevelRange {
  /** class name, null = the whole range */
  label: string | null;
  /** next-profession class this preset switches to (its own skills are not in the current path) */
  cls?: string;
}

/** Skill levels counted in the SP sum: "id:lv" -> 1. Nothing is selected by default. */
export type SelMap = Record<string, 1>;

/** public/data/evolution.json: skills a class path gained after C1, per chronicle. */
export interface Evolution {
  /** chronicle slugs in release order */
  chronicles: string[];
  skills: Record<string, { n: string; i: string }>;
  /** class -> [skill id, max skill level per chronicle (0 = missing, null = class missing)] */
  classes: Record<string, [number, (number | null)[]][]>;
  /** class -> name, icon, parent (newest chronicle) and s = first chronicle that has the class */
  classInfo: Record<string, { n: string; i: string; p: string | null; s: string }>;
}

/** public/data/books/<chronicle>.json: where a spellbook (amulet, ancient book…) comes from. */
export interface BookInfo {
  /** item description */
  d: string;
  /** base shop price in adena */
  p: number;
  /** [npc, npc title, town, price with the town tax] */
  shop: [string, string, string, number][];
  /** [npc id, monster, level, chance %, min, max], highest chance first */
  drop: [number, string, number, number, number, number][];
  /** quests that give it as a reward: [quest id, title, min level, start npc, description] */
  quest?: [number, string, number, string, string?][];
}

/** public/data/spawns/<chronicle>.json: where the monsters that drop spellbooks live. */
export interface Spawns {
  /** map key -> [file in public/maps, width px, height px] */
  maps: Record<string, [string, number, number]>;
  /** npc id -> hunting zones and spawn shapes [map key, x1, y1, x2, y2, …] in map pixels (one point = a spawn spot) */
  npc: Record<string, { z: string[]; s: [string, ...number[]][] }>;
}

/** public/data/levels/<chronicle>/<id % 32>.json: everything the server data says about one skill level. */
export interface SkillLevel {
  /** a = active, p = passive, t = toggle */
  o?: "a" | "p" | "t";
  /** internal skill name */
  in?: string;
  /** magic level */
  ml?: number;
  /** 1 = magic skill, 0 = physical */
  g?: 0 | 1;
  mp?: number;
  hp?: number;
  /** consumed items: [internal item name, count] */
  ic?: [string, number][];
  /** cast (hit) time, cool time after the cast, time in which the cast can be interrupted, reuse: seconds */
  ht?: number;
  ct?: number;
  hc?: number;
  rd?: number;
  /** cast range, range at which the cast is cancelled */
  cr?: number;
  er?: number;
  /** target type, affect scope, affect radius, target limit [fixed, random] */
  tt?: string;
  as?: string;
  ar?: number;
  al?: number[];
  /** effect point (aggro) */
  ep?: number;
  /** activate rate % (-1 = always), level bonus type, resisting stat (men / con), trait or attribute */
  rt?: number;
  lb?: number;
  bp?: string;
  tr?: string;
  /** abnormal (buff / debuff) time s, level, type, visual effects, 1 = counts as a debuff */
  at?: number;
  alv?: number;
  ab?: string;
  av?: string[];
  db?: 1;
  /** what the character does after the skill */
  na?: string;
  /** mounts it can be used on */
  rs?: string[];
  /** 1 = usable in the Olympiad */
  ol?: 0 | 1;
  /** use conditions: [condition, ...arguments] */
  oc?: [string, ...unknown[]][];
  /** server effect rows */
  fx?: string[][];
  /** all effects as text */
  ef?: string;
}

/** public/data/buffs/<chronicle>.json: buffs and debuffs that change Atk. Spd., Casting Spd. or skill reuse. */
export interface Buff {
  id: number;
  /** highest level in the chronicle; fx are its effects */
  lv: number;
  n: string;
  i: string;
  /** stacking group (abnormal type): one buff of a group at a time, "" = none */
  g: string;
  /** 1 = debuff */
  d: 0 | 1;
  /** 1 = toggle or buff only on oneself: only a class that learns it has it */
  s?: 1;
  /** [a = Atk. Spd., c = Casting Spd., rp / rm / rd = reuse of physical / magic / song and dance skills, percent, weapons ("" = any)] */
  fx: [string, number, string][];
  /** effects per level when the buff has more than one level */
  l?: Record<string, [string, number, string][]>;
}

/** public/data/sets/<chronicle>.json: armor sets that change Atk. Spd., Casting Spd., DEX or WIT. */
export interface ArmorSet {
  n: string;
  /** Atk. Spd. / Casting Spd. percent */
  a?: number;
  c?: number;
  dex?: number;
  wit?: number;
}

/** public/data/dyes/<chronicle>.json: dyes (henna) and the classes that may draw them. */
export interface Dye {
  /** dye item id */
  id: number;
  /** stat -> change */
  s: Partial<Record<"str" | "dex" | "con" | "int" | "wit" | "men", number>>;
  /** class keys of the chronicle data */
  c: string[];
}
