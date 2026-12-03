import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ChronicleData, SkillLevel } from "../types";
import { defaultClass, depthOf, loadStats, loadTemplates, TIER_START, type BaseStats } from "../lib/data";
import { classStats, maxLevelFor, statFactors, type Factor, OPTIONAL_STATS, SHIELD_RATE, STAT_KEYS, statEffects, withBuff, type StatKey, type Template } from "../lib/charStats";
import { fmt } from "../lib/format";
import { usePersistentState } from "../lib/storage";
import { ClassSelect } from "./ClassSelect";
import { NumberField } from "./NumberField";

/** Names of the stats as the game shows them; the block chance has none there. */
const LABEL: Record<Exclude<StatKey, "block">, string> = {
  hp: "Max HP",
  mp: "Max MP",
  cp: "Max CP",
  pAtk: "P. Atk.",
  mAtk: "M. Atk.",
  pDef: "P. Def.",
  mDef: "M. Def.",
  acc: "Accuracy",
  eva: "Evasion",
  crit: "Critical Rate",
  atkSpd: "Atk. Spd.",
  castSpd: "Casting Spd.",
  speed: "Speed",
};

interface Saved {
  /** picked class per chronicle */
  cls: Record<string, string>;
  level: number;
  on: boolean;
  /** stat values typed by the visitor for one class and level: "slug:class:level" -> stat -> value */
  own: { key: string; v: Partial<Record<StatKey, number>> };
}
const SAVED: Saved = { cls: {}, level: 40, on: true, own: { key: "", v: {} } };

/** The client shows whole numbers; the block chance is a percent with one decimal. */
const shown = (k: StatKey, n: number) => (k === "block" ? Math.round(n * 10) / 10 : Math.floor(n + 1e-9));
const unit = (k: StatKey) => (k === "block" ? "%" : "");
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${fmt(Math.abs(n))}`;

/** Stats of a picked class with and without the buff of this skill level. */
export function BuffStats({ data, d }: { data: ChronicleData; d: SkillLevel }) {
  const { t } = useTranslation();
  const slug = data.slug;
  const [saved, setSaved] = usePersistentState<Saved>("spcalc:buffStats", SAVED);
  const [tpl, setTpl] = useState<{ templates: Record<string, Template>; stats: Record<string, BaseStats> } | null | false>(null);
  useEffect(() => {
    let alive = true;
    Promise.all([loadTemplates(), loadStats()]).then(
      ([templates, stats]) => alive && setTpl({ templates, stats }),
      () => alive && setTpl(false),
    );
    return () => {
      alive = false;
    };
  }, []);

  const { stats: fx, other } = useMemo(() => statEffects(d.fx), [d.fx]);
  const cls = data.classes[saved.cls[slug]] ? saved.cls[slug] : defaultClass(data);
  const minLv = TIER_START[depthOf(data, cls)] ?? 1;
  const maxLv = maxLevelFor(slug);
  const level = Math.min(Math.max(saved.level, minLv), maxLv);
  const ownKey = `${slug}:${cls}:${level}`;
  const own = saved.own.key === ownKey ? saved.own.v : {};

  const template = tpl ? tpl.templates[cls] : undefined;
  const attrs = tpl ? tpl.stats[cls] : undefined;
  const computed = template && attrs ? classStats(template, attrs, level) : null;
  const factors = template && attrs ? statFactors(template, attrs, level) : null;
  /** "20% (any shield) × 1,01 (DEX 21 bonus)" */
  const explain = (k: StatKey, list: Factor[]) =>
    list
      .map((f, i) => {
        const v = `${fmt(f.v)}${k === "block" && i === 0 ? "%" : ""}${f.pow ? "²" : ""}`;
        const sign = i === 0 ? "" : f.add ? " + " : " × ";
        return `${sign}${v} (${t(`bstat.src.${f.k as "level"}`, f.p ?? {})})`;
      })
      .join("");
  const affected = new Set(fx.map((f) => f.stat));
  const label = (k: StatKey) => (k === "block" ? t("bstat.block") : LABEL[k]);
  const rows = STAT_KEYS.filter((k) => !OPTIONAL_STATS.has(k) || affected.has(k));
  const onlyLabel = (only: string) =>
    only
      .split(", ")
      .map((w) => t(`weapon.${w.toLowerCase() as "bow"}`, { defaultValue: w }))
      .join(", ");

  if (!fx.length) {
    return (
      <section className="panel sk-block">
        <h3>{t("bstat.title")}</h3>
        <p className="hint">{t("bstat.noStats")}</p>
      </section>
    );
  }

  const setOwn = (stat: StatKey, v: number) =>
    setSaved((s) => ({ ...s, own: { key: ownKey, v: { ...(s.own.key === ownKey ? s.own.v : {}), [stat]: v } } }));

  return (
    <section className="panel sk-block">
      <h3>{t("bstat.title")}</h3>
      <div className="cast-inputs">
        <ClassSelect data={data} cls={cls} onPick={(c) => setSaved((s) => ({ ...s, cls: { ...s.cls, [slug]: c } }))} />
        <NumberField
          label={t("bstat.level")}
          value={level}
          min={minLv}
          max={maxLv}
          onChange={(v) => setSaved((s) => ({ ...s, level: v }))}
        />
        <label className="cast-check">
          <input type="checkbox" checked={saved.on} onChange={(e) => setSaved((s) => ({ ...s, on: e.target.checked }))} />
          {t("bstat.with")}
        </label>
      </div>

      {tpl === null && <p className="hint">{t("app.loading")}</p>}
      {(tpl === false || (tpl && !computed)) && <p className="hint">{t("bstat.noData")}</p>}
      {computed && (
        <>
          <div className="cast-inputs">
            {STAT_KEYS.filter((k) => affected.has(k)).map((k) => (
              <NumberField
                key={k}
                label={t("bstat.own", { stat: label(k) })}
                value={own[k] ?? shown(k, computed[k])}
                min={0}
                max={k === "block" ? 100 : 999999}
                suffix={unit(k) || undefined}
                onChange={(v) => setOwn(k, v)}
              />
            ))}
            {Object.keys(own).length > 0 && (
              <button type="button" className="sk-reset" onClick={() => setSaved((s) => ({ ...s, own: { key: "", v: {} } }))}>
                {t("bstat.reset")}
              </button>
            )}
          </div>
          <table className="sk-facts cast-result buff-stats">
            <thead>
              <tr>
                <th />
                <th className="n">{saved.on ? t("bstat.withBuff") : t("bstat.withoutBuff")}</th>
                <th className="n">{t("bstat.change")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((k) => {
                const mine = fx.filter((f) => f.stat === k);
                const base = own[k] ?? shown(k, computed[k]);
                const now = shown(k, withBuff(base, mine));
                const diff = Math.round((now - base) * 10) / 10;
                const u = unit(k);
                return (
                  <tr key={k} className={mine.length ? "hit" : undefined}>
                    <th title={factors ? explain(k, factors[k]) : undefined}>
                      {label(k)}
                      {mine.length > 0 && factors && (
                        <small className="buff-src">{own[k] !== undefined ? t("bstat.src.own") : explain(k, factors[k])}</small>
                      )}
                    </th>
                    <td className={`n${saved.on && diff > 0 ? " faster" : saved.on && diff < 0 ? " slower" : ""}`}>
                      {saved.on && mine.length ? (
                        <>
                          {fmt(base)}
                          {u} → <b>
                            {fmt(now)}
                            {u}
                          </b>
                        </>
                      ) : (
                        <b>
                          {fmt(base)}
                          {u}
                        </b>
                      )}
                    </td>
                    <td className="n">
                      {mine.length ? (
                        <>
                          {saved.on ? signed(diff) + (u && " pp") : "—"}
                          <small className="buff-fx">
                            {mine
                              .map((f) => `${f.value > 0 ? "+" : "−"}${fmt(Math.abs(f.value))}${f.per ? "%" : ""}${f.only ? ` (${onlyLabel(f.only)})` : ""}`)
                              .join(", ")}
                          </small>
                        </>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
      <ul className="sk-notes">
        <li>{t("bstat.noteBase")}</li>
        <li>{t("bstat.noteOrder")}</li>
        {fx.some((f) => f.only) && <li>{t("bstat.noteOnly")}</li>}
        {affected.has("block") && <li>{t("bstat.noteShield", { rate: SHIELD_RATE })}</li>}
        {other.length > 0 && <li>{t("bstat.other")}</li>}
      </ul>
    </section>
  );
}
