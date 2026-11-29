import { useTranslation } from "react-i18next";
import type { SkillLevel } from "../types";
import { fmt } from "../lib/format";
import { usePersistentState } from "../lib/storage";
import { NumberField } from "./NumberField";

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

/** Calculator of the experience a resurrection restores with the caster's WIT. */
export function ResurrectCalc({ base }: { base: number }) {
  const { t } = useTranslation();
  const [wit, setWit] = usePersistentState<number>("spcalc:wit", 30);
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
  return (
    <section className="panel sk-block">
      <h3>{t("res.title")}</h3>
      {scales ? (
        <>
          <div className="cast-inputs">
            <NumberField label={t("res.wit")} value={wit} min={MIN_WIT} max={MAX_WIT} onChange={setWit} />
          </div>
          <table className="sk-facts cast-result">
            <tbody>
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
            {capWit !== null && <li>{t("res.capAt", { wit: capWit, cap: MAX_BONUS })}</li>}
          </ul>
        </>
      ) : (
        <p className="hint">{base === 0 ? t("res.none") : t("res.full")}</p>
      )}
    </section>
  );
}
