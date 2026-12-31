"use client";

import { useEffect, useMemo, useState } from "react";
import { Link } from "@/components/Link";
import type { RpdContext, RpdDiscipline, RpdTerm } from "@/lib/content/rpd-types";

type Slot = { n: number; sem: number; hours: number };

type TopicRow = {
  num: string;
  title: string;
  sectionIndex: number;
  sectionName: string;
  semester: number;
  lec: Slot[];
  prac: Slot[];
  lab: Slot[];
  total: number;
};

type SectionPlan = {
  index: number;
  name: string;
  semester: number;
  topics: TopicRow[];
  total: number;
};

type SemesterPlan = {
  n: number;
  sections: SectionPlan[];
  topicsCount: number;
  lecCount: number;
  pracCount: number;
  labCount: number;
};

type SectionInfo = {
  index: number;
  name: string;
  topicsCount: number;
  semester: number;
  total: number;
};

function addSlots(arr: Slot[], hours: number, sem: number) {
  let h = Math.max(0, Number(hours) || 0);
  while (h > 0) {
    const ch = Math.min(2, h);
    arr.push({ n: 0, sem, hours: ch });
    h -= ch;
  }
}

function sumSlots(arr: Slot[]): number {
  return arr.reduce((a, s) => a + s.hours, 0);
}

function sumTerm(t: RpdTerm): number {
  return (
    (Number(t.lecture) || 0) +
    (Number(t.practice) || 0) +
    (Number(t.lab) || 0) +
    (Number(t.srs) || 0) +
    (Number(t.control) || 0)
  );
}

function effectiveTerms(ctx: RpdContext): RpdTerm[] {
  const raw = [...(ctx.terms || [])]
    .filter((t) => sumTerm(t) > 0)
    .sort((a, b) => a.n - b.n);
  if (raw.length > 0) return raw;

  const totals = ctx.totals || {};
  const sems = [...(ctx.semesters || [])].sort((a, b) => a.n - b.n);
  const list = sems.length > 0 ? sems : [{ n: 1, hours: 0 }];
  const totalSemH = list.reduce((a, s) => a + (Number(s.hours) || 0), 0);
  const weights = list.map((s) =>
    totalSemH > 0 ? (Number(s.hours) || 0) / totalSemH : 1 / list.length,
  );
  const spread = (value: number): number[] => {
    const v = Math.max(0, Number(value) || 0);
    const out: number[] = [];
    let acc = 0;
    let prev = 0;
    for (let i = 0; i < list.length; i++) {
      acc += weights[i] * v;
      const cur = i === list.length - 1 ? v : Math.round(acc);
      out.push(Math.max(0, cur - prev));
      prev = Math.max(prev, cur);
    }
    return out;
  };
  const parts = {
    lecture: spread(Number(totals.lecture) || 0),
    practice: spread(Number(totals.practice) || 0),
    lab: spread(Number(totals.lab) || 0),
    srs: spread(Number(totals.srs) || 0),
    control: spread(Number(totals.control) || 0),
  };
  return list.map((s, i) => ({
    n: s.n,
    lecture: parts.lecture[i],
    practice: parts.practice[i],
    lab: parts.lab[i],
    srs: parts.srs[i],
    control: parts.control[i],
  }));
}

function makeSlots(ctx: RpdContext): { lec: Slot[]; prac: Slot[]; lab: Slot[] } {
  const lec: Slot[] = [];
  const prac: Slot[] = [];
  const lab: Slot[] = [];
  const terms = effectiveTerms(ctx);
  for (const t of terms) {
    addSlots(lec, t.lecture, t.n);
    addSlots(prac, t.practice, t.n);
    addSlots(lab, t.lab, t.n);
  }
  for (const arr of [lec, prac, lab]) {
    arr.sort((a, b) => a.sem - b.sem);
    arr.forEach((s, i) => (s.n = i + 1));
  }
  return { lec, prac, lab };
}

function buildPlan(rpd: RpdDiscipline, ctx: RpdContext) {
  const slots = makeSlots(ctx);
  const terms = effectiveTerms(ctx);
  const sections = rpd.sections
    .map((s, i) => ({
      index: i + 1,
      name: s.name || "",
      topics: (s.topics || []).filter(Boolean),
    }))
    .filter((s) => s.topics.length > 0);

  const totalTopics = sections.reduce((a, s) => a + s.topics.length, 0);
  if (totalTopics === 0) {
    return { slots, terms, semesters: [] as SemesterPlan[], sectionInfo: [] as SectionInfo[] };
  }

  const weights = terms.map((t) => {
    const audit = (Number(t.lecture) || 0) + (Number(t.practice) || 0) + (Number(t.lab) || 0);
    return { n: t.n, w: audit > 0 ? audit : Math.max(sumTerm(t), 1) };
  });
  const totalW = weights.reduce((a, x) => a + x.w, 0) || 1;
  let acc = 0;
  const cum = weights.map((x) => {
    acc += x.w / totalW;
    return acc;
  });
  const semByFraction = (f: number): number => {
    for (let i = 0; i < weights.length; i++) {
      if (f <= cum[i] + 1e-9) return weights[i].n;
    }
    return weights[weights.length - 1]?.n ?? 1;
  };

  // Каждый раздел целиком попадает в один семестр (по середине раздела).
  const sectionSemester = new Map<number, number>();
  let pos = 0;
  for (const sec of sections) {
    const mid = (pos + sec.topics.length / 2) / totalTopics;
    sectionSemester.set(sec.index, semByFraction(mid));
    pos += sec.topics.length;
  }

  const semNums = Array.from(
    new Set([
      ...terms.map((t) => t.n),
      ...slots.lec.map((s) => s.sem),
      ...slots.prac.map((s) => s.sem),
      ...slots.lab.map((s) => s.sem),
      ...Array.from(sectionSemester.values()),
    ]),
  ).sort((a, b) => a - b);

  const semesters: SemesterPlan[] = [];
  for (const n of semNums) {
    const secs = sections.filter((s) => sectionSemester.get(s.index) === n);
    if (secs.length === 0) continue;

    const refs: {
      num: string;
      title: string;
      sectionIndex: number;
      sectionName: string;
    }[] = [];
    for (const sec of secs) {
      sec.topics.forEach((title, ti) => {
        refs.push({
          num: `${sec.index}.${ti + 1}`,
          title,
          sectionIndex: sec.index,
          sectionName: sec.name,
        });
      });
    }
    const T = refs.length;
    const lecSem = slots.lec.filter((s) => s.sem === n);
    const pracSem = slots.prac.filter((s) => s.sem === n);
    const labSem = slots.lab.filter((s) => s.sem === n);
    const slice = (arr: Slot[], i: number) =>
      arr.slice(Math.floor((i * arr.length) / T), Math.floor(((i + 1) * arr.length) / T));

    const rows: TopicRow[] = refs.map((r, i) => {
      const ls = slice(lecSem, i);
      const ps = slice(pracSem, i);
      const bs = slice(labSem, i);
      return {
        ...r,
        semester: n,
        lec: ls,
        prac: ps,
        lab: bs,
        total: sumSlots(ls) + sumSlots(ps) + sumSlots(bs),
      };
    });

    const secPlans: SectionPlan[] = secs
      .map((sec) => {
        const topics = rows.filter((r) => r.sectionIndex === sec.index);
        return {
          index: sec.index,
          name: sec.name,
          semester: n,
          topics,
          total: topics.reduce((a, r) => a + r.total, 0),
        };
      })
      .filter((s) => s.topics.length > 0);

    semesters.push({
      n,
      sections: secPlans,
      topicsCount: rows.length,
      lecCount: lecSem.length,
      pracCount: pracSem.length,
      labCount: labSem.length,
    });
  }

  const allSecPlans = semesters.flatMap((s) => s.sections);
  const sectionInfo: SectionInfo[] = sections.map((sec) => {
    const sp = allSecPlans.find((x) => x.index === sec.index);
    return {
      index: sec.index,
      name: sec.name,
      topicsCount: sec.topics.length,
      semester: sectionSemester.get(sec.index) ?? 1,
      total: sp?.total ?? 0,
    };
  });

  return { slots, terms, semesters, sectionInfo };
}

function lessonRange(slots: Slot[], prefix: string): string {
  if (slots.length === 0) return "—";
  const nums = slots.map((s) => s.n);
  const contiguous = nums.every((x, i) => i === 0 || x === nums[i - 1] + 1);
  if (nums.length === 1) return `${prefix}${nums[0]}`;
  return contiguous
    ? `${prefix}${nums[0]}–${prefix}${nums[nums.length - 1]}`
    : nums.map((n) => `${prefix}${n}`).join(", ");
}

function LessonCell({ slots, prefix }: { slots: Slot[]; prefix: string }) {
  if (slots.length === 0) return <span className="text-ink-3">—</span>;
  return (
    <div>
      <div className="font-bold text-steel whitespace-nowrap">{lessonRange(slots, prefix)}</div>
      <div className="text-[12px] text-ink-3">{sumSlots(slots)} ч</div>
    </div>
  );
}

function semPhrase(nums: number[]): string {
  if (nums.length === 0) return "";
  if (nums.length === 1) return `${nums[0]}-м семестре`;
  return `${nums[0]}–${nums[nums.length - 1]} семестрах`;
}

function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

function WorkloadBar({ rows, showLab }: { rows: RpdTerm[]; showLab: boolean }) {
  const keys = [
    ["lecture", "Лекции", "#2f8798"],
    ["practice", "Практика", "#38b0c7"],
    ["lab", "Лаб.", "#7cc7d6"],
    ["srs", "СРС", "#b7dce4"],
    ["control", "Контроль", "#d7edf1"],
  ] as const;
  const items = keys.filter(([k]) => (k === "lab" ? showLab : true));
  const grand = rows.reduce((a, t) => a + sumTerm(t), 0);
  if (grand <= 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-[12px] rounded-full overflow-hidden bg-bg-muted">
        {items.map(([k, label, color]) => {
          const v = rows.reduce((a, t) => a + (Number(t[k]) || 0), 0);
          if (v <= 0) return null;
          return (
            <div
              key={k}
              title={`${label}: ${v} ч`}
              style={{ width: `${(v / grand) * 100}%`, backgroundColor: color }}
            />
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-3">
        {items.map(([k, label, color]) => {
          const v = rows.reduce((a, t) => a + (Number(t[k]) || 0), 0);
          if (v <= 0) return null;
          return (
            <span key={k} className="inline-flex items-center gap-[5px]">
              <span
                className="inline-block w-[9px] h-[9px] rounded-full"
                style={{ backgroundColor: color }}
              />
              {label}: {v} ч
            </span>
          );
        })}
      </div>
    </div>
  );
}

function NoTopicsPanel({
  rpd,
  similar,
}: {
  rpd: RpdDiscipline;
  similar: { slug: string; name: string }[];
}) {
  const reason =
    rpd.noTopicsReason ?? (rpd.kind === "practice" ? "practice" : rpd.kind === "gia" ? "gia" : "no_analog");
  const title =
    reason === "practice" || reason === "gia"
      ? "Тематический план не формируется"
      : "Тематический план не найден";
  const text =
    reason === "practice"
      ? "Это практика: её содержание задаётся программой практики (виды работ, разделы, отчётность), а не перечнем тем занятий. В справочнике РПД-аналогов программы практик не собраны, поэтому здесь показаны только объём и семестры по учебному плану ОрГМУ."
      : reason === "gia"
        ? "Государственная итоговая аттестация не имеет перечня тем занятий; здесь показаны объём и организация по учебному плану ОрГМУ."
        : "В РПД других медвузов не нашлось дисциплины с таким же названием. Объём и семестры взяты из учебного плана ОрГМУ; тематический план в справочнике отсутствует.";
  return (
    <div className="flex flex-col gap-3">
      <div className="bg-bg-muted border border-line rounded-2xl p-[20px]">
        <div className="font-bold text-[18px] text-brand mb-1">{title}</div>
        <p className="m-0 text-[15px] leading-[1.55] text-ink">{text}</p>
      </div>
      {similar.length > 0 && (
        <div className="text-[14px] text-ink-2">
          Похожие дисциплины с тематическим планом:{" "}
          {similar.map((x, i) => (
            <span key={x.slug}>
              {i > 0 && ", "}
              <Link href={`/rpd/${x.slug}`} className="text-accent no-underline hover:underline">
                {x.name}
              </Link>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function RpdView({
  rpd,
  similar = [],
}: {
  rpd: RpdDiscipline;
  similar?: { slug: string; name: string }[];
}) {
  const [ctxKey, setCtxKey] = useState(
    rpd.defaultContextKey && rpd.contexts.some((c) => c.key === rpd.defaultContextKey)
      ? rpd.defaultContextKey
      : rpd.contexts[0]?.key ?? "",
  );
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get("ctx");
    if (p && rpd.contexts.some((c) => c.key === p)) setCtxKey(p);
  }, [rpd]);

  const ctx = rpd.contexts.find((c) => c.key === ctxKey) ?? rpd.contexts[0];
  const plan = useMemo(() => (ctx ? buildPlan(rpd, ctx) : null), [rpd, ctx]);
  const termRows = useMemo(() => (ctx ? effectiveTerms(ctx) : []), [ctx]);

  const programs = useMemo(() => {
    const seen = new Map<string, string>();
    for (const c of rpd.contexts) {
      if (!seen.has(c.code)) seen.set(c.code, c.programName);
    }
    return [...seen.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [rpd.contexts]);

  if (!ctx || !plan) {
    return <p className="m-0 text-[17px] text-ink-3">Учебные планы для дисциплины не найдены.</p>;
  }

  const { slots, semesters, sectionInfo } = plan;
  const termCtxs = rpd.contexts
    .filter((c) => c.code === ctx.code)
    .sort((a, b) => b.year - a.year || a.form.localeCompare(b.form));

  const semNums = Array.from(
    new Set([...termRows.map((t) => t.n), ...semesters.map((s) => s.n)]),
  ).sort((a, b) => a - b);

  const totals = ctx.totals || {};
  const totalHours =
    Number(ctx.hours) ||
    termRows.reduce((a, t) => a + sumTerm(t), 0) ||
    (Number(totals.lecture) || 0) +
      (Number(totals.practice) || 0) +
      (Number(totals.lab) || 0) +
      (Number(totals.srs) || 0) +
      (Number(totals.control) || 0);
  const lessonsTotal = slots.lec.length + slots.prac.length + slots.lab.length;
  const showLab = slots.lab.length > 0 || termRows.some((t) => (Number(t.lab) || 0) > 0);

  const aboutProgram = `«${rpd.name}»${rpd.group ? ` входит в группу «${rpd.group}»` : ""}.`;
  const studyWhere = semNums.length > 0 ? `в ${semPhrase(semNums)}` : "";
  const volume = `${ctx.credits != null ? `${ctx.credits} з.е.` : ""}${totalHours ? `${ctx.credits != null ? " " : ""}(${totalHours} ч)` : ""}`;
  const aboutStudy =
    rpd.kind === "practice" && !rpd.hasThematicPlan
      ? `В учебном плане «${ctx.programName}» (${ctx.year}, ${ctx.form.toLowerCase()}) практика проводится ${studyWhere}; объём — ${volume}${ctx.credits ? `, это примерно ${Math.round((ctx.credits / 1.5) * 10) / 10} недель` : ""}.`
      : `В учебном плане «${ctx.programName}» (${ctx.year}, ${ctx.form.toLowerCase()}) дисциплина изучается ${studyWhere}; объём — ${volume}${lessonsTotal ? `, из них ${lessonsTotal} ${plural(lessonsTotal, "занятие", "занятия", "занятий")} с преподавателем` : ""}.`;
  const aboutCourse =
    rpd.hasThematicPlan && sectionInfo.length > 0
      ? `Курс состоит из ${sectionInfo.length} ${plural(sectionInfo.length, "раздела", "разделов", "разделов")} и ${rpd.topicsCount} ${plural(rpd.topicsCount, "темы", "тем", "тем")}.`
      : rpd.hasThematicPlan
        ? `В курсе ${rpd.topicsCount} ${plural(rpd.topicsCount, "тема", "темы", "тем")}.`
        : rpd.kind === "practice"
          ? "Содержание практики задаётся программой практики; тематический план занятий в справочнике отсутствует."
          : "Тематический план в справочнике РПД-аналогов отсутствует.";

  const compGroups = (() => {
    const map = new Map<string, string[]>();
    for (const code of rpd.competencies || []) {
      const key = /^УК/.test(code) ? "УК" : /^ОПК/.test(code) ? "ОПК" : /^ПК/.test(code) ? "ПК" : "Прочие";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(code);
    }
    const order = ["УК", "ОПК", "ПК", "Прочие"];
    return order.filter((k) => map.has(k)).map((k) => ({ key: k, codes: map.get(k)! }));
  })();

  return (
    <div className="flex flex-col gap-8">
      {/* 1. О дисциплине */}
      <section className="bg-white border border-line rounded-2xl p-[20px] flex flex-col gap-4">
        <h2 className="m-0 font-display font-bold text-[24px] text-brand">О дисциплине</h2>
        <p className="m-0 text-[17px] leading-[1.55] text-ink">
          {aboutProgram} {aboutStudy} {aboutCourse}
        </p>
        {sectionInfo.length > 0 && (
          <div>
            <div className="font-bold text-[15px] text-ink-2 mb-2">Разделы курса</div>
            <ol className="m-0 pl-[22px] list-decimal flex flex-col gap-[5px] text-[15px] text-ink">
              {sectionInfo.map((s) => (
                <li key={s.index}>
                  <a href={`#s-${s.index}`} className="text-accent no-underline hover:underline">
                    {s.name || `Раздел ${s.index}`}
                  </a>{" "}
                  <span className="text-ink-3">
                    — {s.topicsCount} {plural(s.topicsCount, "тема", "темы", "тем")} · {s.semester} сем.
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      {/* 2. Учебный план */}
      <section id="plan" className="bg-white border border-line rounded-2xl p-[20px] flex flex-col gap-3">
        <h2 className="m-0 font-display font-bold text-[24px] text-brand">Учебный план ОрГМУ</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="flex flex-col gap-[6px]">
            <span className="font-bold text-[13px] text-ink-2">Программа</span>
            <select
              value={ctx.code}
              onChange={(e) => {
                const cand = rpd.contexts.filter((c) => c.code === e.target.value);
                const next =
                  cand.find((c) => c.key === rpd.defaultContextKey) ??
                  [...cand].sort((a, b) => b.year - a.year)[0];
                if (next) setCtxKey(next.key);
              }}
              className="text-[15px] text-ink px-[12px] py-[10px] border border-line-strong rounded-[9px] outline-none focus:border-accent bg-white"
            >
              {programs.map(([code, name]) => (
                <option key={code} value={code}>
                  {code} {name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-[6px]">
            <span className="font-bold text-[13px] text-ink-2">Год набора · форма · вариант</span>
            <select
              value={ctx.key}
              onChange={(e) => setCtxKey(e.target.value)}
              className="text-[15px] text-ink px-[12px] py-[10px] border border-line-strong rounded-[9px] outline-none focus:border-accent bg-white"
            >
              {termCtxs.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.year} · {c.form}
                  {c.variantTitle ? ` · ${c.variantTitle}` : ""}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="text-[13px] text-ink-3">
          Часы, семестры и виды занятий ниже рассчитаны по этому плану. Темы одинаковы для всех планов.
        </div>
      </section>

      {/* 3. Объём и организация обучения */}
      <section id="organization" className="bg-white border border-line rounded-2xl p-[20px] flex flex-col gap-3">
        <h2 className="m-0 font-display font-bold text-[24px] text-brand">Объём и организация обучения</h2>
        <WorkloadBar rows={termRows} showLab={showLab} />
        <div className="md:hidden flex flex-col gap-2">
          {termRows.map((t) => {
            const rowTotal = sumTerm(t);
            const lc = slots.lec.filter((s) => s.sem === t.n).length;
            const pc = slots.prac.filter((s) => s.sem === t.n).length;
            const bc = slots.lab.filter((s) => s.sem === t.n).length;
            return (
              <div key={t.n} className="border border-line rounded-xl px-[14px] py-[10px]">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-bold text-[16px] text-brand">{t.n} семестр</span>
                  <span className="font-bold text-[15px] text-brand">{rowTotal} ч</span>
                </div>
                <div className="mt-[6px] flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-steel">
                  {t.lecture ? <span>Лекции: {t.lecture} ч</span> : null}
                  {t.practice ? <span>Практика: {t.practice} ч</span> : null}
                  {showLab && t.lab ? <span>Лаб.: {t.lab} ч</span> : null}
                  {t.srs ? <span>СРС: {t.srs} ч</span> : null}
                  {t.control ? <span>Контроль: {t.control} ч</span> : null}
                </div>
                <div className="mt-[4px] text-[12px] text-ink-3">
                  Занятий: {lc} / {pc}{showLab ? ` / ${bc}` : ""}
                </div>
              </div>
            );
          })}
          <div className="border border-line rounded-xl px-[14px] py-[10px] bg-bg-muted">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-bold text-[16px] text-brand">Итого</span>
              <span className="font-bold text-[15px] text-brand">
                {termRows.reduce((a, t) => a + sumTerm(t), 0)} ч
              </span>
            </div>
            <div className="mt-[6px] flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-steel">
              <span>Лекции: {termRows.reduce((a, t) => a + (Number(t.lecture) || 0), 0)} ч</span>
              <span>Практика: {termRows.reduce((a, t) => a + (Number(t.practice) || 0), 0)} ч</span>
              {showLab && <span>Лаб.: {termRows.reduce((a, t) => a + (Number(t.lab) || 0), 0)} ч</span>}
              <span>СРС: {termRows.reduce((a, t) => a + (Number(t.srs) || 0), 0)} ч</span>
              <span>Контроль: {termRows.reduce((a, t) => a + (Number(t.control) || 0), 0)} ч</span>
            </div>
            <div className="mt-[4px] text-[12px] text-ink-3">
              Занятий: {slots.lec.length} / {slots.prac.length}{showLab ? ` / ${slots.lab.length}` : ""}
            </div>
          </div>
        </div>
        <div className="hidden md:block overflow-x-auto border border-line rounded-xl">
          <table className="w-full border-collapse text-[15px] leading-[1.4]">
            <thead>
              <tr className="bg-bg-muted">
                {[
                  "Семестр",
                  "Лекции",
                  "Практика",
                  ...(showLab ? ["Лаб."] : []),
                  "СРС",
                  "Контроль",
                  "Всего",
                  "Занятий",
                ].map((h) => (
                  <th
                    key={h}
                    className="text-left px-[14px] py-[10px] font-bold text-brand border-b-2 border-sky-soft whitespace-nowrap"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {termRows.map((t) => {
                const rowTotal = sumTerm(t);
                const lc = slots.lec.filter((s) => s.sem === t.n).length;
                const pc = slots.prac.filter((s) => s.sem === t.n).length;
                const bc = slots.lab.filter((s) => s.sem === t.n).length;
                const lessons = showLab ? `${lc} / ${pc} / ${bc}` : `${lc} / ${pc}`;
                return (
                  <tr key={t.n}>
                    <td className="px-[14px] py-[9px] border-b border-line font-bold text-brand whitespace-nowrap">
                      {t.n}
                    </td>
                    <td className="px-[14px] py-[9px] border-b border-line text-steel whitespace-nowrap">{t.lecture || "—"}</td>
                    <td className="px-[14px] py-[9px] border-b border-line text-steel whitespace-nowrap">{t.practice || "—"}</td>
                    {showLab && (
                      <td className="px-[14px] py-[9px] border-b border-line text-steel whitespace-nowrap">{t.lab || "—"}</td>
                    )}
                    <td className="px-[14px] py-[9px] border-b border-line text-steel whitespace-nowrap">{t.srs || "—"}</td>
                    <td className="px-[14px] py-[9px] border-b border-line text-steel whitespace-nowrap">{t.control || "—"}</td>
                    <td className="px-[14px] py-[9px] border-b border-line font-bold text-brand whitespace-nowrap">{rowTotal}</td>
                    <td className="px-[14px] py-[9px] border-b border-line text-ink-3 whitespace-nowrap">{lessons}</td>
                  </tr>
                );
              })}
              <tr className="bg-bg-muted font-bold text-brand">
                <td className="px-[14px] py-[9px]">Итого</td>
                <td className="px-[14px] py-[9px]">{termRows.reduce((a, t) => a + (Number(t.lecture) || 0), 0)}</td>
                <td className="px-[14px] py-[9px]">{termRows.reduce((a, t) => a + (Number(t.practice) || 0), 0)}</td>
                {showLab && (
                  <td className="px-[14px] py-[9px]">{termRows.reduce((a, t) => a + (Number(t.lab) || 0), 0)}</td>
                )}
                <td className="px-[14px] py-[9px]">{termRows.reduce((a, t) => a + (Number(t.srs) || 0), 0)}</td>
                <td className="px-[14px] py-[9px]">{termRows.reduce((a, t) => a + (Number(t.control) || 0), 0)}</td>
                <td className="px-[14px] py-[9px]">{termRows.reduce((a, t) => a + sumTerm(t), 0)}</td>
                <td className="px-[14px] py-[9px]">
                  {showLab
                    ? `${slots.lec.length} / ${slots.prac.length} / ${slots.lab.length}`
                    : `${slots.lec.length} / ${slots.prac.length}`}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="text-[13px] text-ink-3">
          Занятие = 2 академических часа; количество занятий расчётное (часы вида работы ÷ 2).
          {ctx.terms && ctx.terms.length === 0
            ? " Разбивка по семестрам — ориентировочная: в учебном плане не было семестровых видов работ."
            : ""}
        </div>
      </section>

      {/* 4. Тематический план */}
      <section id="topics" className="flex flex-col gap-3">
        <h2 className="m-0 font-display font-bold text-[24px] text-brand">Тематический план</h2>
        {semesters.length === 0 ? (
          <NoTopicsPanel rpd={rpd} similar={similar} />
        ) : (
          <>
            <div className="text-[13px] text-ink-3 bg-bg-muted border border-line rounded-xl px-[14px] py-[10px]">
              Темы — из РПД-аналогов других медвузов. Привязка тем к семестрам и номерам занятий
              рассчитана автоматически равномерно по часам выбранного учебного плана и служит
              ориентиром, а не расписанием.
            </div>
            {semesters.map((sem) => (
              <div key={sem.n} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h3 className="m-0 font-display font-bold text-[21px] text-brand">{sem.n} семестр</h3>
                  <span className="text-[14px] text-ink-3">
                    {sem.topicsCount} {plural(sem.topicsCount, "тема", "темы", "тем")}
                    {sem.lecCount ? ` · лекций ${sem.lecCount}` : ""}
                    {sem.pracCount ? ` · практик ${sem.pracCount}` : ""}
                    {sem.labCount ? ` · лаб. ${sem.labCount}` : ""}
                  </span>
                </div>
                {sem.sections.map((sec) => (
                  <div key={sec.index} id={`s-${sec.index}`} className="border border-line rounded-xl overflow-hidden bg-white">
                    <div className="bg-bg-muted px-[14px] py-[10px] flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line">
                      <div className="font-bold text-[16px] text-brand">
                        Раздел {sec.index}. {sec.name}
                      </div>
                      <div className="text-[13px] text-ink-3">
                        {sec.topics.length} {plural(sec.topics.length, "тема", "темы", "тем")} · {sec.total} ч ауд.
                      </div>
                    </div>
                    <div className="md:hidden">
                      {sec.topics.map((t) => (
                        <div key={t.num} className="px-[14px] py-[11px] border-b border-line last:border-b-0">
                          <div className="flex gap-[10px]">
                            <div className="shrink-0 w-[38px] text-[13px] font-bold text-ink-3">{t.num}</div>
                            <div className="min-w-0 flex-1">
                              <div className="text-[15px] leading-[1.4] text-ink">{t.title}</div>
                              <div className="mt-[5px] flex flex-wrap gap-x-[12px] gap-y-[3px] text-[13px] text-steel">
                                {t.lec.length > 0 && (
                                  <span>
                                    Лекции: <b>{lessonRange(t.lec, "Л")}</b> · {sumSlots(t.lec)} ч
                                  </span>
                                )}
                                {t.prac.length > 0 && (
                                  <span>
                                    Практика: <b>{lessonRange(t.prac, "П")}</b> · {sumSlots(t.prac)} ч
                                  </span>
                                )}
                                {showLab && t.lab.length > 0 && (
                                  <span>
                                    Лаб.: <b>{lessonRange(t.lab, "Лб")}</b> · {sumSlots(t.lab)} ч
                                  </span>
                                )}
                                <span className="text-ink-3">
                                  {t.total > 0 ? `Ауд.: ${t.total} ч` : "—"}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full border-collapse text-[15px] leading-[1.4]">
                        <thead>
                          <tr className="bg-[#fbfcfd]">
                            {[
                              "№",
                              "Тема",
                              "Лекции",
                              "Практика",
                              ...(showLab ? ["Лаб."] : []),
                              "Ауд.",
                            ].map((h) => (
                              <th
                                key={h}
                                className="text-left px-[14px] py-[9px] font-bold text-brand border-b border-line whitespace-nowrap"
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {sec.topics.map((t) => (
                            <tr key={t.num}>
                              <td className="px-[14px] py-[9px] border-b border-line align-top text-ink-3 whitespace-nowrap">
                                {t.num}
                              </td>
                              <td className="px-[14px] py-[9px] border-b border-line align-top text-ink">
                                {t.title}
                              </td>
                              <td className="px-[14px] py-[9px] border-b border-line align-top">
                                <LessonCell slots={t.lec} prefix="Л" />
                              </td>
                              <td className="px-[14px] py-[9px] border-b border-line align-top">
                                <LessonCell slots={t.prac} prefix="П" />
                              </td>
                              {showLab && (
                                <td className="px-[14px] py-[9px] border-b border-line align-top">
                                  <LessonCell slots={t.lab} prefix="Лб" />
                                </td>
                              )}
                              <td className="px-[14px] py-[9px] border-b border-line align-top text-steel whitespace-nowrap">
                                {t.total ? `${t.total} ч` : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </>
        )}
      </section>

      {/* 5. Компетенции */}
      {compGroups.length > 0 && (
        <section className="bg-white border border-line rounded-2xl p-[20px] flex flex-col gap-3">
          <h2 className="m-0 font-display font-bold text-[24px] text-brand">Компетенции</h2>
          {compGroups.map((g) => (
            <div key={g.key} className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-[14px] text-ink-2 w-[46px]">{g.key}</span>
              {g.codes.map((c) => (
                <span
                  key={c}
                  className="text-[14px] font-bold text-steel bg-bg-muted border border-line rounded-full px-[12px] py-[4px]"
                >
                  {c}
                </span>
              ))}
            </div>
          ))}
          <div className="text-[13px] text-ink-3">
            Компетенции приведены из РПД-аналогов. Формулировки ПК каждый вуз устанавливает самостоятельно.
          </div>
        </section>
      )}

      {/* 6. Откуда данные */}
      <details className="bg-white border border-line rounded-2xl p-[20px]">
        <summary className="cursor-pointer font-display font-bold text-[20px] text-brand">
          Откуда эти данные
        </summary>
        <ul className="mt-3 mb-0 pl-[20px] list-disc flex flex-col gap-[5px] text-[15px] text-ink">
          <li>
            {rpd.topicsSource?.type === "analog"
              ? `Темы и разделы — из РПД других медвузов (${rpd.topicsSource.sourcesCount ?? 1} источников; выбран наиболее представительный: ${rpd.topicsSource.vuz ?? "—"}, ${rpd.topicsSource.year ?? "—"}).`
              : "Темы и разделы в справочнике РПД-аналогов отсутствуют."}
          </li>
          <li>
            Часы, семестры, блок и код дисциплины — из учебного плана ОрГМУ «{ctx.programName}» ({ctx.year}, {ctx.form}).
          </li>
          <li>
            Привязка тем к семестрам и номерам занятий — расчётная, равномерная по часам выбранного
            учебного плана; это ориентир, а не расписание.
          </li>
          <li>Компетенции — из РПД-аналогов.</li>
        </ul>
      </details>

      <div className="text-[13px] text-ink-3 border-t border-line pt-4">
        Не официальная РПД ОрГМУ: это демонстрационный прототип. Темы и компетенции собраны из
        справочника РПД других медвузов (medvuz-classifier), часы, семестры и блоки — из учебного
        плана ОрГМУ.
      </div>
    </div>
  );
}
