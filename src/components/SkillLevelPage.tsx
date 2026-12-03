import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { ChronicleData, SkillInfo, SkillLevel } from "../types";
import { chronicleLabel, loadSkillLevels } from "../lib/data";
import { traitLabel } from "../lib/debuff";
import { duration, fmt } from "../lib/format";
import { skillHref } from "../lib/route";
import { skillDescription, skillEffect } from "../lib/skillText";
import { BookLink, SkillIcon } from "./ClassIcon";
import { CastTimer } from "./CastTimer";
import { ResurrectCalc, resurrectBase } from "./ResurrectCalc";
import { BuffStats } from "./BuffStats";

/** Character level, SP and spellbook of one skill level, with every class that learns it on those terms. */
export interface Learn {
  l: number;
  sp: number;
  book: number;
  classes: string[];
}

interface Props {
  data: ChronicleData;
  id: string;
  sk: SkillInfo;
  lv: number;
  levels: number[];
  learn: Learn[] | undefined;
}

/** crystal_d -> Crystal (D-Grade), spirit_ore -> Spirit Ore */
function itemName(code: string) {
  const m = code.match(/^crystal_([a-z])$/);
  if (m) return `Crystal (${m[1].toUpperCase()}-Grade)`;
  return code.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/** One row of a definition table; nothing when there is no value. */
function Row({ label, title, children }: { label: string; title?: string; children: ReactNode }) {
  if (children === null || children === undefined || children === false || children === "") return null;
  return (
    <tr>
      <th title={title}>{label}</th>
      <td>{children}</td>
    </tr>
  );
}

const seconds = (s?: number) => (s ? duration(s) : null);
/** The wiki and the server write some effects differently only in case and hyphens ("Shield-block rate"). */
const sameText = (s: string) => s.toLowerCase().replace(/[\s-]+/g, " ").trim();


/** Page of one skill level: everything the server data says about it. */
export function SkillLevelPage({ data, id, sk, lv, levels, learn }: Props) {
  const { t } = useTranslation();
  const [state, setState] = useState<{ key: string; d: SkillLevel | null; failed?: boolean } | null>(null);
  const key = `${data.slug}/${id}/${lv}`;
  useEffect(() => {
    let alive = true;
    loadSkillLevels(data.slug, id).then(
      (all) => alive && setState({ key, d: all[lv] ?? null }),
      () => alive && setState({ key, d: null, failed: true }),
    );
    return () => {
      alive = false;
    };
  }, [data.slug, id, lv, key]);
  const d = state?.key === key ? state.d : undefined;
  const i = levels.indexOf(lv);
  const prev = i > 0 ? levels[i - 1] : null;
  const next = i >= 0 && i < levels.length - 1 ? levels[i + 1] : null;
  const effect = sk.e?.[lv] ?? d?.ef;

  const cond = (c: [string, ...unknown[]]) => {
    const [k, ...a] = c;
    const list = (v: unknown) => (Array.isArray(v) ? v.map((w) => t(`weapon.${w as "bow"}`, { defaultValue: String(w) })).join(", ") : String(v ?? ""));
    switch (k) {
      case "equip_weapon":
        return t("lvl.cond.weapon", { list: list(a[0]) });
      case "op_2h_weapon":
        return t("lvl.cond.twoHanded", { list: list(a[0]) });
      case "remain_hp_per":
      case "remain_mp_per":
      case "remain_cp_per":
        return t(a[1] === "up" ? "lvl.cond.statUp" : "lvl.cond.statDown", { stat: k.split("_")[1].toUpperCase(), value: a[0] });
      case "energy_saved":
        return t("lvl.cond.energy", { count: Number(a[0]) });
      case "soul_saved":
        return t("lvl.cond.souls", { count: Number(a[0]) });
      case "op_energy_max":
        return t("lvl.cond.energyMax", { count: Number(a[0]) });
      case "target_race":
        return t("lvl.cond.race", { race: String(a[0]).replace(/^race_/, "") });
      case "op_check_abnormal":
        return t("lvl.cond.abnormal", { type: a[0], level: a[1] ?? 1 });
      case "can_transform":
        return t("lvl.cond.transform");
      case "op_exist_npc":
        return t("lvl.cond.npc", { list: (a[0] as string[]).join(", "), range: a[1] });
      case "op_check_cast_range":
        return t("lvl.cond.castRange", { range: a[0] });
      case "op_skill_acquire":
        return t("lvl.cond.skill", { id: a[0] });
      case "op_blink":
        return t(a[0] === "_back" ? "lvl.cond.blinkBack" : "lvl.cond.blinkFront", { range: a[1] });
      case "op_not_territory":
        return t("lvl.cond.territory");
      case "target_my_party":
        return t("lvl.cond.party");
      default: {
        const known = t(`lvl.cond.${k as "consume_body"}`, { defaultValue: "" });
        return known || <code>{[k, ...a.map((x) => JSON.stringify(x))].join(" ")}</code>;
      }
    }
  };

  /** ride states from the server data ("none" = on foot) */
  const mounts = (rs?: string[]) => {
    if (!rs) return null;
    const ride = rs.filter((r) => r !== "none");
    return ride.length ? ride.map((r) => t(`lvl.ride.${r as "strider"}`, { defaultValue: r })).join(", ") : t("lvl.onFoot");
  };

  const nav = (to: number | null, label: string) =>
    to === null ? (
      <span className="lvl-nav off">{label}</span>
    ) : (
      <a className="lvl-nav" href={skillHref(data.slug, id, to)}>
        {label}
      </a>
    );

  return (
    <main className="skill-page">
      <a className="back" href={skillHref(data.slug, id)}>
        ← {t("lvl.allLevels", { name: sk.n })}
      </a>
      <section className="panel sk-head">
        <SkillIcon file={sk.i} />
        <div className="grow">
          <h2>
            {sk.n} <span className="lvl-badge">Lv {lv}</span>
          </h2>
          <div className="line1">
            <span className={`tag ${sk.p ? "p" : "a"}`}>
              {d?.o === "t" ? t("meta.toggle") : sk.p ? t("common.passive") : t("common.active")}
            </span>
            {d?.g !== undefined && !sk.p && <span className="tag">{d.g ? t("skill.magic") : t("skill.physical")}</span>}
            {d?.db && <span className="tag">{t("skill.debuff")}</span>}
            <span className="lvl-meta">
              {chronicleLabel(data.slug)} · {t("lvl.position", { n: i + 1, of: levels.length })}
            </span>
          </div>
        </div>
        <div className="lvl-navs">
          {nav(prev, `← Lv ${prev ?? ""}`.trim())}
          {nav(next, `Lv ${next ?? ""} →`.trim())}
        </div>
      </section>

      <section className="panel sk-block">
        <h3>{t("lvl.description")}</h3>
        <p>{skillDescription(sk.d[lv])}</p>
        {effect && <p className="effect">{skillEffect(effect)}</p>}
        {sk.e?.[lv] && d?.ef && sameText(skillEffect(d.ef)) !== sameText(skillEffect(sk.e[lv])) && (
          <p className="effect">{skillEffect(d.ef)}</p>
        )}
      </section>

      <section className="panel sk-block">
        <h3>{t("skill.learn")}</h3>
        {learn?.length ? (
          <ul className="lvl-learn">
            {learn.map((x) => (
              <li key={`${x.l}-${x.sp}-${x.book}`}>
                <b>{t("skill.learnLevel", { level: x.l })}</b> · {fmt(x.sp)} SP
                <small>{x.classes.join(", ")}</small>
                {x.book > 0 && <BookLink data={data} id={x.book} />}
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">{t("skill.notLearned")}</p>
        )}
      </section>

      {d === undefined && <div className="loading">{t("app.loading")}</div>}
      {d === null && <p className="hint">{state?.failed ? t("lvl.failed") : t("lvl.noData")}</p>}
      {d && (
        <>
          {!sk.p && (
            <section className="panel sk-block">
              <h3>{t("lvl.usage")}</h3>
              <table className="sk-facts">
                <tbody>
                  <Row label={t("lvl.mp")}>{d.mp ? `${fmt(d.mp)} MP` : null}</Row>
                  <Row label={t("lvl.hp")}>{d.hp ? `${fmt(d.hp)} HP` : null}</Row>
                  <Row label={t("lvl.items")}>
                    {d.ic?.length ? d.ic.map(([code, n]) => `${itemName(code)} ×${n}`).join(", ") : null}
                  </Row>
                  <Row label={t("lvl.castTime")} title={t("lvl.castTimeTitle")}>
                    {d.ht !== undefined ? duration(d.ht) : null}
                  </Row>
                  <Row label={t("lvl.coolTime")} title={t("lvl.coolTimeTitle")}>{seconds(d.ct)}</Row>
                  <Row label={t("lvl.cancelTime")} title={t("lvl.cancelTimeTitle")}>{seconds(d.hc)}</Row>
                  <Row label={t("lvl.reuse")}>{seconds(d.rd)}</Row>
                  <Row label={t("lvl.castRange")}>{d.cr ? fmt(d.cr) : null}</Row>
                  <Row label={t("lvl.effectiveRange")} title={t("lvl.effectiveRangeTitle")}>{d.er ? fmt(d.er) : null}</Row>
                  <Row label={t("lvl.target")}>{d.tt ? t(`lvl.tt.${d.tt as "enemy"}`, { defaultValue: d.tt }) : null}</Row>
                  <Row label={t("lvl.scope")}>
                    {d.as ? (d.as === "single" ? t("lvl.single") : t(`area.${d.as as "party"}`, { defaultValue: d.as })) : null}
                  </Row>
                  <Row label={t("lvl.radius")}>{d.ar ? fmt(d.ar) : null}</Row>
                  <Row label={t("lvl.limit")} title={t("lvl.limitTitle")}>
                    {d.al ? (d.al[1] ? t("lvl.limitValue", { min: d.al[0], rand: d.al[1] }) : String(d.al[0])) : null}
                  </Row>
                  <Row label={t("skill.aggro")} title={t("skill.aggroTitle")}>
                    {d.ep ? `${fmt(Math.abs(d.ep))} (${d.ep < 0 ? t("lvl.aggroHostile") : t("lvl.aggroFriendly")})` : null}
                  </Row>
                  <Row label={t("lvl.nextAction")}>{d.na ? t(`lvl.na.${d.na as "attack"}`, { defaultValue: d.na }) : null}</Row>
                  <Row label={t("lvl.mounted")} title={t("lvl.mountedTitle")}>
                    {mounts(d.rs)}
                  </Row>
                  <Row label={t("lvl.olympiad")}>{d.ol === undefined ? null : d.ol ? t("lvl.yes") : t("lvl.no")}</Row>
                </tbody>
              </table>
              {(d.ht || d.ct) && <p className="hint">{d.g ? t("lvl.speedMagic") : t("lvl.speedPhysical")}</p>}
            </section>
          )}

          {resurrectBase(d) !== null && <ResurrectCalc data={data} id={Number(id)} lv={lv} base={resurrectBase(d)!} />}

          {!sk.p && !d.db && (d.at || d.o === "t") ? <BuffStats data={data} d={d} /> : null}

          {!sk.p && (d.ht || d.rd) ? <CastTimer data={data} id={Number(id)} d={d} /> : null}

          {(d.at || d.ab || d.rt || d.bp || d.tr || d.db) && (
            <section className="panel sk-block">
              <h3>{t("lvl.effectData")}</h3>
              <table className="sk-facts">
                <tbody>
                  <Row label={t("lvl.duration")}>{seconds(d.at)}</Row>
                  <Row label={t("lvl.rate")}>{d.rt === undefined ? null : d.rt < 0 ? t("skill.always") : `${d.rt}%`}</Row>
                  <Row label={t("lvl.resistStat")}>{d.bp ? d.bp.toUpperCase() : null}</Row>
                  <Row label={t("lvl.trait")}>{d.tr ? traitLabel(d.tr.split(":")[0].trim()) + (d.tr.includes(":") ? ` (${d.tr.split(":")[1].trim()})` : "") : null}</Row>
                  <Row label={t("lvl.levelBonus")} title={t("lvl.levelBonusTitle")}>{d.lb ?? null}</Row>
                  <Row label={t("lvl.abnormalType")} title={t("lvl.abnormalTypeTitle")}>
                    {d.ab ? (
                      <>
                        <code>{d.ab}</code>
                        {d.alv !== undefined && ` · ${t("lvl.abnormalLevel", { level: d.alv })}`}
                      </>
                    ) : null}
                  </Row>
                  <Row label={t("lvl.visual")}>{d.av?.length ? d.av.join(", ") : null}</Row>
                  <Row label={t("lvl.debuff")}>{d.db ? t("lvl.yes") : null}</Row>
                </tbody>
              </table>
              {sk.r?.v[lv] && (
                <p className="hint">
                  <a href={skillHref(data.slug, id)}>{t("lvl.toCalc")}</a>
                </p>
              )}
            </section>
          )}

          {!!d.oc?.length && (
            <section className="panel sk-block">
              <h3>{t("lvl.conditions")}</h3>
              <ul className="lvl-list">
                {d.oc.map((c, n) => (
                  <li key={n}>{cond(c)}</li>
                ))}
              </ul>
            </section>
          )}

          <section className="panel sk-block">
            <h3>{t("lvl.server")}</h3>
            <table className="sk-facts">
              <tbody>
                <Row label={t("lvl.magicLevel")} title={t("skill.magicLevelTitle")}>{d.ml ?? null}</Row>
                <Row label={t("lvl.internalName")}>{d.in ? <code>{d.in}</code> : null}</Row>
                <Row label={t("lvl.skillId")}>
                  <code>
                    {id}-{lv}
                  </code>
                </Row>
              </tbody>
            </table>
            {!!d.fx?.length && (
              <div className="sk-scroll">
                <table className="sk-levels lvl-fx">
                  <thead>
                    <tr>
                      <th>{t("lvl.fxName")}</th>
                      <th>{t("lvl.fxValues")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.fx.map((row, n) => (
                      <tr key={n}>
                        <td>
                          <code>{row[0]}</code>
                        </td>
                        <td className="n">{row.slice(1).filter((c) => c && c !== "-").join(" · ")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
