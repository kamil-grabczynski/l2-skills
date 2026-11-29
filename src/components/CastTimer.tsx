import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Buff, ChronicleData, SkillLevel } from "../types";
import { chainOf, loadBuffs } from "../lib/data";
import { duration, fmt } from "../lib/format";
import { usePersistentState } from "../lib/storage";
import { NumberField } from "./NumberField";
import { SkillIcon } from "./ClassIcon";

/** Speed limits of the server (L2J defaults). */
const MAX_ATK_SPD = 1500;
const MAX_CAST_SPD = 1999;
/** A spiritshot or blessed spiritshot makes a magic cast take 70% of the time (L2J). */
const SHOT_FACTOR = 0.7;
/** Cast times of 0.5 s or more never drop below 0.5 s. */
const MIN_HIT = 0.5;

interface Saved {
  atk: number;
  cast: number;
  weapon: string;
  shot: boolean;
  /** picked buff ids per chronicle */
  on: Record<string, number[]>;
  /** picked buff level per chronicle and buff id; absent = the highest level */
  lv: Record<string, Record<string, number>>;
}

const SAVED: Saved = { atk: 333, cast: 333, weapon: "", shot: true, on: {}, lv: {} };

/** Skill kind for reuse buffs: m = magic, d = song or dance, p = physical. */
export const reuseKind = (d: SkillLevel) => (d.g ? "m" : /^(song|dance)_/.test(d.ab ?? "") ? "d" : "p");

/** Weapons named by the skill's equip_weapon condition. */
const requiredWeapons = (d: SkillLevel): string[] => {
  const c = d.oc?.find((x) => x[0] === "equip_weapon");
  return Array.isArray(c?.[1]) ? (c[1] as string[]) : [];
};

/** Skills the classes that learn this skill have along their class path: the self buffs they can use. */
function ownSkills(data: ChronicleData, id: number): Set<number> {
  const out = new Set<number>();
  for (const [c, info] of Object.entries(data.classes)) {
    if (!info.rows.some((r) => r[1] === id)) continue;
    for (const x of chainOf(data, c)) for (const r of data.classes[x]?.rows ?? []) out.add(r[1]);
  }
  return out;
}

const weaponsOf = (b: Buff) => b.fx.flatMap((f) => (f[2] ? f[2].split(", ") : []));

/** Cast time, recovery and reuse of one skill level with the buffs the player picks. */
export function CastTimer({ data, id, d }: { data: ChronicleData; id: number; d: SkillLevel }) {
  const { t } = useTranslation();
  const slug = data.slug;
  const own = useMemo(() => ownSkills(data, id), [data, id]);
  const [buffs, setBuffs] = useState<{ slug: string; list: Buff[] } | null>(null);
  const [saved, setSaved] = usePersistentState<Saved>("spcalc:speed", SAVED);
  useEffect(() => {
    let alive = true;
    loadBuffs(slug).then(
      (list) => alive && setBuffs({ slug, list }),
      () => alive && setBuffs({ slug, list: [] }),
    );
    return () => {
      alive = false;
    };
  }, [slug]);

  const magic = !!d.g;
  const stat = magic ? "c" : "a";
  const kind = reuseKind(d);
  const required = useMemo(() => requiredWeapons(d), [d]);
  const weapon = required.length === 1 ? required[0] : saved.weapon;
  const list = buffs?.slug === slug ? buffs.list : null;
  // only buffs that change this skill: its speed stat or the reuse of its kind, with a weapon the skill can use
  const relevant = useMemo(
    () =>
      (list ?? []).filter(
        (b) =>
          // a toggle or a buff only on oneself counts only for a class that learns it
          (!b.s || own.has(b.id)) &&
          b.fx.some(([s, , w]) => (s === stat || s === `r${kind}`) && (!w || !required.length || w.split(", ").some((x) => required.includes(x)))),
      ),
    [list, stat, kind, required, own],
  );
  const weapons = useMemo(() => {
    const all = new Set(relevant.flatMap(weaponsOf));
    return [...(required.length ? required.filter((w) => all.has(w)) : all)].sort();
  }, [relevant, required]);
  const on = new Set(saved.on[slug] ?? []);
  /** picked level of a buff, the highest one by default */
  const levelOf = (b: Buff) => {
    const v = saved.lv[slug]?.[b.id];
    return v && b.l?.[v] ? v : b.lv;
  };
  const fxOf = (b: Buff) => b.l?.[levelOf(b)] ?? b.fx;
  const applies = (f: Buff["fx"][number]) => !f[2] || (!!weapon && f[2].split(", ").includes(weapon));
  const active = relevant.filter((b) => on.has(b.id));

  const mul = (s: string) =>
    active.reduce((m, b) => fxOf(b).reduce((x, f) => (f[0] === s && applies(f) ? x * (1 + f[1] / 100) : x), m), 1);
  const base = magic ? saved.cast : saved.atk;
  const speed = Math.min(Math.max(base * mul(stat), 1), magic ? MAX_CAST_SPD : MAX_ATK_SPD);
  const reuseMul = mul(`r${kind}`);
  const shot = magic && saved.shot ? SHOT_FACTOR : 1;

  const ht = d.ht ?? 0;
  let hit = (ht * 333) / speed * shot;
  if (ht >= MIN_HIT && hit < MIN_HIT) hit = MIN_HIT;
  const cool = ((d.ct ?? 0) * 333) / speed * shot;
  const reuse = ((d.rd ?? 0) * reuseMul * 333) / speed;

  const toggle = (b: Buff) =>
    setSaved((s) => {
      const cur = new Set(s.on[slug] ?? []);
      if (cur.has(b.id)) cur.delete(b.id);
      else {
        // buffs of one group replace each other
        if (b.g) for (const x of list ?? []) if (x.g === b.g) cur.delete(x.id);
        cur.add(b.id);
      }
      return { ...s, on: { ...s.on, [slug]: [...cur] } };
    });

  const summary = (b: Buff) =>
    fxOf(b)
      .filter(([s]) => s === stat || s === `r${kind}`)
      .map(([s, v, w]) => {
        const what = s === "a" ? "Atk. Spd." : s === "c" ? "Casting Spd." : t("cast.reuseOf", { kind: t(`cast.kind_${kind}`) });
        const only = w ? ` (${w.split(", ").map((x) => t(`weapon.${x as "bow"}`, { defaultValue: x })).join(", ")})` : "";
        return `${v > 0 ? "+" : "−"}${fmt(Math.abs(v))}% ${what}${only}`;
      })
      .join(", ");

  const chip = (b: Buff) => {
    const dead = fxOf(b).every((f) => (f[0] === stat || f[0] === `r${kind}` ? !applies(f) : true));
    const levels = b.l ? Object.keys(b.l).map(Number).sort((x, y) => y - x) : [];
    return (
      <div
        key={b.id}
        className={`buff${on.has(b.id) ? " on" : ""}${b.d ? " debuff" : ""}${dead ? " dead" : ""}`}
        title={dead ? t("cast.otherWeapon") : undefined}
      >
        <button type="button" className="buff-main" aria-pressed={on.has(b.id)} onClick={() => toggle(b)}>
          <SkillIcon file={b.i} />
          <span>
            <b>
              {b.n}
              {levels.length === 0 && <small> Lv {b.lv}</small>}
            </b>
            <small>{summary(b)}</small>
          </span>
        </button>
        {levels.length > 0 && (
          <select
            className="buff-lv"
            aria-label={t("cast.level", { name: b.n })}
            value={levelOf(b)}
            onChange={(e) => {
              const v = Number(e.target.value);
              setSaved((st) => {
                const cur = { ...(st.lv[slug] ?? {}) };
                if (v === b.lv) delete cur[b.id];
                else cur[b.id] = v;
                // picking a level also turns the buff on
                const ids = new Set(st.on[slug] ?? []);
                if (!ids.has(b.id)) {
                  if (b.g) for (const x of list ?? []) if (x.g === b.g) ids.delete(x.id);
                  ids.add(b.id);
                }
                return { ...st, lv: { ...st.lv, [slug]: cur }, on: { ...st.on, [slug]: [...ids] } };
              });
            }}
          >
            {levels.map((l) => (
              <option key={l} value={l}>
                Lv {l}
              </option>
            ))}
          </select>
        )}
      </div>
    );
  };

  const row = (label: string, from: number, to: number) =>
    from > 0 && (
      <tr>
        <th>{label}</th>
        <td className="n">{duration(from)}</td>
        <td className={`n${to < from - 1e-9 ? " faster" : to > from + 1e-9 ? " slower" : ""}`}>
          <b>{duration(Math.round(to * 100) / 100)}</b>
        </td>
      </tr>
    );

  const good = relevant.filter((b) => !b.d);
  const bad = relevant.filter((b) => b.d);

  return (
    <section className="panel sk-block cast-timer">
      <h3>{t("cast.title")}</h3>
      <div className="cast-inputs">
        <NumberField
          label={magic ? t("cast.baseCast") : t("cast.baseAtk")}
          value={base}
          min={1}
          max={magic ? MAX_CAST_SPD : MAX_ATK_SPD}
          onChange={(v) => setSaved((s) => (magic ? { ...s, cast: v } : { ...s, atk: v }))}
        />
        {weapons.length > 0 && required.length !== 1 && (
          <label className="num-field">
            <span>{t("cast.weapon")}</span>
            <select value={weapon} onChange={(e) => setSaved((s) => ({ ...s, weapon: e.target.value }))}>
              <option value="">{t("cast.anyWeapon")}</option>
              {weapons.map((w) => (
                <option key={w} value={w}>
                  {t(`weapon.${w as "bow"}`, { defaultValue: w })}
                </option>
              ))}
            </select>
          </label>
        )}
        {magic && (
          <label className="cast-check">
            <input type="checkbox" checked={saved.shot} onChange={(e) => setSaved((s) => ({ ...s, shot: e.target.checked }))} />
            {t("cast.shot")}
          </label>
        )}
        {active.length > 0 && (
          <button type="button" className="sk-reset" onClick={() => setSaved((s) => ({ ...s, on: { ...s.on, [slug]: [] } }))}>
            {t("cast.clear")}
          </button>
        )}
      </div>

      <table className="sk-facts cast-result">
        <thead>
          <tr>
            <th />
            <th className="n">{t("cast.base")}</th>
            <th className="n">{t("cast.now")}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>{magic ? "Casting Spd." : "Atk. Spd."}</th>
            <td className="n">{fmt(base)}</td>
            <td className="n">
              <b>{fmt(Math.round(speed))}</b>
            </td>
          </tr>
          {row(t("lvl.castTime"), ht, hit)}
          {row(t("lvl.coolTime"), d.ct ?? 0, cool)}
          {row(t("cast.total"), ht + (d.ct ?? 0), hit + cool)}
          {row(t("lvl.reuse"), d.rd ?? 0, reuse)}
        </tbody>
      </table>

      {list === null ? (
        <p className="hint">{t("app.loading")}</p>
      ) : relevant.length === 0 ? (
        <p className="hint">{t("cast.none")}</p>
      ) : (
        <>
          {good.length > 0 && (
            <>
              <h4>{t("cast.buffs")}</h4>
              <div className="buffs">{good.map(chip)}</div>
            </>
          )}
          {bad.length > 0 && (
            <>
              <h4>{t("cast.debuffs")}</h4>
              <div className="buffs">{bad.map(chip)}</div>
            </>
          )}
        </>
      )}
      <ul className="sk-notes">
        <li>{magic ? t("cast.noteMagic") : t("cast.notePhysical")}</li>
        <li>{t("cast.noteOwn")}</li>
        <li>{t("cast.noteStack")}</li>
        <li>{t("cast.noteSource", { atk: MAX_ATK_SPD, cast: MAX_CAST_SPD })}</li>
      </ul>
    </section>
  );
}
