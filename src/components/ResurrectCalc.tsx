import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ArmorSet, ChronicleData, Dye, SkillLevel } from "../types";
import { loadDyes, loadSets, loadStats, type BaseStats } from "../lib/data";
import { fmt } from "../lib/format";
import { DYE_CAP, DYE_SLOTS, dyeLabel, dyesFor, setKey, userClasses } from "../lib/gear";
import { usePersistentState } from "../lib/storage";

/** WIT bonus of L2J: 1.05 per point above 20, rounded to 0.01. */
const witBonus = (wit: number) => Math.floor(Math.pow(1.05, wit - 20) * 100 + 0.5) / 100;
/** WIT adds at most 20 percentage points to the restored experience. */
const MAX_BONUS = 20;
const MIN_WIT = 1;
const MAX_WIT = 99;

/** Experience a resurrection gives back with the caster's WIT (L2J calculateSkillResurrectRestorePercent). */
export function restorePercent(base: number, wit: number) {
  if (base === 0 || base >= 100) return Math.min(base, 100);
  const out = Math.min(base * witBonus(wit), base + MAX_BONUS, 100);
  return Math.max(out, base);
}

/** The base percent of an "I Resurrection" effect row; null when the level has none. */
export function resurrectBase(d: SkillLevel): number | null {
  const row = d.fx?.find((r) => r[0] === "I Resurrection");
  if (!row) return null;
  const n = Number(row[1]);
  return Number.isFinite(n) ? n : 0;
}

interface Saved {
  /** picked class per chronicle */
  cls: Record<string, string>;
  /** picked armor set per chronicle */
  set: Record<string, string>;
  /** dye item ids per class, "" = empty slot */
  dye: Record<string, string[]>;
}
const SAVED: Saved = { cls: {}, set: {}, dye: {} };

const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n)}`;

/** Calculator of the experience a resurrection restores with the WIT of the caster's class, set and dyes. */
export function ResurrectCalc({ data, id, lv, base }: { data: ChronicleData; id: number; lv: number; base: number }) {
  const { t } = useTranslation();
  const slug = data.slug;
  const [saved, setSaved] = usePersistentState<Saved>("spcalc:res", SAVED);
  const [stats, setStats] = useState<Record<string, BaseStats> | null>(null);
  const [sets, setSets] = useState<{ slug: string; list: ArmorSet[] } | null>(null);
  const [dyeData, setDyeData] = useState<{ slug: string; list: Dye[] } | null>(null);
  useEffect(() => {
    let alive = true;
    loadStats().then((s) => alive && setStats(s), () => alive && setStats({}));
    loadSets(slug).then(
      (list) => alive && setSets({ slug, list }),
      () => alive && setSets({ slug, list: [] }),
    );
    loadDyes(slug).then(
      (list) => alive && setDyeData({ slug, list }),
      () => alive && setDyeData({ slug, list: [] }),
    );
    return () => {
      alive = false;
    };
  }, [slug]);

  const classes = useMemo(() => userClasses(data, id, lv), [data, id, lv]);
  const cls = classes.includes(saved.cls[slug]) ? saved.cls[slug] : classes[0];
  const baseWit = (cls && stats?.[cls]?.wit) || 0;

  const setList = useMemo(
    () => (sets?.slug === slug ? sets.list : []).filter((x) => x.wit).sort((x, y) => y.wit! - x.wit! || x.n.localeCompare(y.n)),
    [sets, slug],
  );
  const armor = setList.find((x) => setKey(x) === saved.set[slug]);

  const dyeOptions = useMemo(
    () => dyesFor(dyeData?.slug === slug ? dyeData.list : [], "wit", new Set(cls ? [cls] : [])),
    [dyeData, slug, cls],
  );
  const dyeById = new Map(dyeOptions.map((x) => [String(x.id), x]));
  const dyes = Array.from({ length: DYE_SLOTS }, (_, i) => {
    const v = (cls && saved.dye[cls]?.[i]) || "";
    return dyeById.has(v) ? v : "";
  });
  const dyeSum = dyes.reduce((sum, v) => sum + (dyeById.get(v)?.s.wit ?? 0), 0);
  const dyeWit = Math.min(dyeSum, DYE_CAP);
  const wit = Math.min(Math.max(baseWit + (armor?.wit ?? 0) + dyeWit, MIN_WIT), MAX_WIT);

  const mul = witBonus(wit);
  const out = restorePercent(base, wit);
  const scales = base > 0 && base < 100;
  const capped = scales && base * mul > base + MAX_BONUS;
  // the lowest WIT that reaches the cap
  let capWit: number | null = null;
  if (scales) {
    for (let w = MIN_WIT; w <= MAX_WIT; w++) {
      if (restorePercent(base, w) >= Math.min(base + MAX_BONUS, 100)) {
        capWit = w;
        break;
      }
    }
  }
  const noDyes = dyeData?.slug === slug && !dyeData.list.some((x) => x.s.wit);

  return (
    <section className="panel sk-block">
      <h3>{t("res.title")}</h3>
      {!scales ? (
        <p className="hint">{base === 0 ? t("res.none") : t("res.full")}</p>
      ) : (
        <>
          <div className="cast-inputs">
            {classes.length > 0 && (
              <label className="num-field">
                <span>{t("res.cls")}</span>
                <select value={cls} onChange={(e) => setSaved((s) => ({ ...s, cls: { ...s.cls, [slug]: e.target.value } }))}>
                  {classes.map((c) => (
                    <option key={c} value={c}>
                      {data.classes[c].name}
                      {stats?.[c] ? ` (WIT ${stats[c].wit})` : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {setList.length > 0 && (
              <label className="num-field cast-set">
                <span>{t("cast.set")}</span>
                <select
                  value={armor ? setKey(armor) : ""}
                  onChange={(e) => setSaved((s) => ({ ...s, set: { ...s.set, [slug]: e.target.value } }))}
                >
                  <option value="">{t("cast.noSet")}</option>
                  {setList.map((x) => (
                    <option key={setKey(x)} value={setKey(x)}>
                      {x.n} (WIT {signed(x.wit!)})
                    </option>
                  ))}
                </select>
              </label>
            )}
            {cls &&
              dyeOptions.length > 0 &&
              dyes.map((v, i) => (
                <label key={i} className="num-field cast-dye">
                  <span>{t("cast.dye", { n: i + 1 })}</span>
                  <select
                    value={v}
                    onChange={(e) =>
                      setSaved((s) => {
                        const next = Array.from({ length: DYE_SLOTS }, (_, j) => s.dye[cls]?.[j] ?? "");
                        next[i] = e.target.value;
                        return { ...s, dye: { ...s.dye, [cls]: next } };
                      })
                    }
                  >
                    <option value="">{t("cast.noDye")}</option>
                    {dyeOptions.map((x) => (
                      <option key={x.id} value={x.id}>
                        {dyeLabel(x)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
          </div>
          <table className="sk-facts cast-result">
            <tbody>
              <tr>
                <th>{t("res.baseWit")}</th>
                <td className="n">{baseWit || "—"}</td>
              </tr>
              {armor && (
                <tr>
                  <th>{t("res.setWit")}</th>
                  <td className="n">{signed(armor.wit!)}</td>
                </tr>
              )}
              {dyeSum !== 0 && (
                <tr>
                  <th>{t("res.dyeWit")}</th>
                  <td className="n">
                    {signed(dyeWit)}
                    {dyeSum > DYE_CAP && <small className="cast-cap">{t("cast.dyeCap", { cap: DYE_CAP })}</small>}
                  </td>
                </tr>
              )}
              <tr>
                <th>{t("res.wit")}</th>
                <td className="n">
                  <b>{wit}</b>
                </td>
              </tr>
              <tr>
                <th>{t("res.base")}</th>
                <td className="n">{fmt(base)}%</td>
              </tr>
              <tr>
                <th>{t("res.mul")}</th>
                <td className="n">×{fmt(mul)}</td>
              </tr>
              <tr>
                <th>{t("res.bonus")}</th>
                <td className="n">
                  +{fmt(Math.round((out - base) * 100) / 100)}%
                  {capped && <small className="cast-cap">{t("res.capped", { cap: MAX_BONUS })}</small>}
                </td>
              </tr>
              <tr>
                <th>{t("res.result")}</th>
                <td className="n faster">
                  <b>{fmt(Math.round(out * 100) / 100)}%</b>
                </td>
              </tr>
            </tbody>
          </table>
          <ul className="lvl-list hint">
            <li>{t("res.note", { cap: MAX_BONUS })}</li>
            <li>{t("res.noteBase")}</li>
            {noDyes ? (
              <li>{t("cast.noDyeHere")}</li>
            ) : (
              cls && dyeOptions.length === 0 && <li>{t("res.noDyeForClass")}</li>
            )}
            {dyeOptions.length > 0 && <li>{t("res.noteDyes", { cap: DYE_CAP })}</li>}
            {capWit !== null && <li>{t("res.capAt", { wit: capWit, cap: MAX_BONUS })}</li>}
          </ul>
        </>
      )}
    </section>
  );
}
