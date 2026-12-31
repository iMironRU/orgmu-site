"use client";

import { useEffect, useMemo, useState } from "react";
import type { RpdContext, RpdDiscipline } from "@/lib/content/rpd-types";

type Slot = { n: number; sem: number; hours: number };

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

// Слоты занятий по 2 ч: из семестрового разбиения УП (terms), иначе из итогов по типам.
function makeSlots(ctx: RpdContext) {
  const lec: Slot[] = [];
  const prac: Slot[] = [];
  const lab: Slot[] = [];
  const totals = ctx.totals || {};
  const terms = [...(ctx.terms || [])].sort((a, b) => a.n - b.n);

  if (terms.length > 0) {
    for (const t of terms) {
      addSlots(lec, t.lecture, t.n);
      addSlots(prac, t.practice, t.n);
      addSlots(lab, t.lab, t.n);
    }
  }

  const sems = [...(ctx.semesters || [])].sort((a, b) => a.n - b.n);
  const totalSemH = sems.reduce((a, s) => a + s.hours, 0) || 1;
  const addProportional = (arr: Slot[], hours: number) => {
    const total = Math.max(0, Number(hours) || 0);
    const raw: Slot[] = [];
    let n = 0;
    let h = total;
    while (h > 0) {
      const ch = Math.min(2, h);
      raw.push({ n: 0, sem: 0, hours: ch });
      h -= ch;
    }
    let cum = 0;
    for (const s of raw) {
      const mid = (cum + s.hours / 2) / total;
      const sem = sems.find((x, i) => {
        const before = sems.slice(0, i).reduce((a, z) => a + z.hours, 0) / totalSemH;
        const after = before + x.hours / totalSemH;
        return mid >= before && mid <= after + 1e-9;
      });
      arr.push({ n: 0, sem: sem?.n ?? sems[0]?.n ?? 1, hours: s.hours });
      cum += s.hours;
    }
    void n;
  };

  const needLec = Number(totals.lecture) || 0;
  const needPrac = Number(totals.practice) || 0;
  const needLab = Number(totals.lab) || 0;
  if (Math.abs(sumSlots(lec) - needLec) > 0.01 && needLec > 0) {
    lec.length = 0;
    addProportional(lec, needLec);
  }
  if (Math.abs(sumSlots(prac) - needPrac) > 0.01 && needPrac > 0) {
    prac.length = 0;
    addProportional(prac, needPrac);
  }
  if (Math.abs(sumSlots(lab) - needLab) > 0.01 && needLab > 0) {
    lab.length = 0;
    addProportional(lab, needLab);
  }

  for (const arr of [lec, prac, lab]) {
    arr.sort((a, b) => a.sem - b.sem);
    arr.forEach((s, i) => (s.n = i + 1));
  }
  return { lec, prac, lab };
}

function pickEvenly<T>(arr: T[], n: number): T[] {
  if (n >= arr.length) return arr;
  return Array.from({ length: n }, (_, i) => arr[Math.floor((i * arr.length) / n)]);
}

function numRange(nums: number[]): string {
  if (nums.length === 0) return "";
  if (nums.length === 1) return String(nums[0]);
  const contiguous = nums.every((x, i) => i === 0 || x === nums[i - 1] + 1);
  return contiguous ? `${nums[0]}–${nums[nums.length - 1]}` : nums.join(", ");
}

function lessonText(slots: Slot[]): string {
  if (slots.length === 0) return "—";
  const hours = slots.reduce((a, s) => a + s.hours, 0);
  return `${hours} ч (зан. ${numRange(slots.map((s) => s.n))})`;
}

export function RpdView({ rpd }: { rpd: RpdDiscipline }) {
  const [ctxKey, setCtxKey] = useState(rpd.contexts[0]?.key ?? "");
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get("ctx");
    if (p && rpd.contexts.some((c) => c.key === p)) setCtxKey(p);
  }, [rpd]);

  const ctx = rpd.contexts.find((c) => c.key === ctxKey) ?? rpd.contexts[0];
  const flat = useMemo(
    () => rpd.sections.flatMap((s) => s.topics.map((t) => ({ section: s.name, topic: t }))),
    [rpd],
  );
  const { lec, prac, lab } = useMemo(
    () => (ctx ? makeSlots(ctx) : { lec: [], prac: [], lab: [] }),
    [ctx],
  );

  const rows = useMemo(() => {
    if (!ctx) return [];
    const maxSlots = Math.max(lec.length, prac.length, lab.length);
    if (flat.length === 0) return [];
    const n = maxSlots > 0 ? Math.min(flat.length, maxSlots) : Math.min(flat.length, 20);
    const topics = pickEvenly(flat, n);
    const slice = (arr: Slot[], i: number) =>
      arr.slice(Math.floor((i * arr.length) / n), Math.floor(((i + 1) * arr.length) / n));
    return topics.map((t, i) => {
      const ls = slice(lec, i);
      const ps = slice(prac, i);
      const bs = slice(lab, i);
      const sems = [...new Set([...ls, ...ps, ...bs].map((s) => s.sem))].sort((a, b) => a - b);
      const hours = [...ls, ...ps, ...bs].reduce((a, s) => a + s.hours, 0);
      return { ...t, ls, ps, bs, sems, hours };
    });
  }, [ctx, flat, lec, prac, lab]);

  if (!ctx) {
    return <p className="m-0 text-[17px] text-ink-3">Учебные планы для дисциплины не найдены.</p>;
  }

  const t = ctx.totals || {};
  const totalH = Number(ctx.hours) || 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-white border border-line rounded-2xl p-[18px] flex flex-col gap-4">
        <label className="flex flex-col gap-[6px]">
          <span className="font-bold text-[14px] text-ink-2">Учебный план ОрГМУ (программа и год набора)</span>
          <select
            value={ctx.key}
            onChange={(e) => setCtxKey(e.target.value)}
            className="text-[16px] text-ink px-[14px] py-[11px] border border-line-strong rounded-[9px] outline-none focus:border-accent bg-white"
          >
            {rpd.contexts.map((c) => (
              <option key={c.key} value={c.key}>
                {c.code} {c.programName}
                {c.variantTitle ? ` — ${c.variantTitle}` : ""} · {c.year} · {c.form}
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-wrap gap-2 text-[14px]">
          {[
            ctx.credits != null && `З.е.: ${ctx.credits}`,
            totalH > 0 && `Всего: ${totalH} ч`,
            ctx.form && `Форма: ${ctx.form}`,
            t.lecture ? `Лекции: ${t.lecture} ч` : "",
            t.practice ? `Практика: ${t.practice} ч` : "",
            t.lab ? `Лаб.: ${t.lab} ч` : "",
            t.srs ? `СРС: ${t.srs} ч` : "",
            t.control ? `Контроль: ${t.control} ч` : "",
            ctx.blockCode && `Блок: ${ctx.blockCode}${ctx.blockName ? " · " + ctx.blockName : ""}`,
          ]
            .filter(Boolean)
            .map((x) => (
              <span
                key={String(x)}
                className="text-[14px] font-bold text-steel bg-bg-muted border border-[rgb(228,232,236)] rounded-full px-[13px] py-[5px]"
              >
                {x}
              </span>
            ))}
        </div>
        <div className="text-[13px] text-ink-3">
          Занятия: лекций — {lec.length} (по 2 ч), практик — {prac.length}
          {lab.length ? `, лабораторных — ${lab.length}` : ""}. Темы взяты из справочника РПД-аналогов,
          часы и семестры — из выбранного УП ОрГМУ.
        </div>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="m-0 font-display font-bold text-[24px] text-brand">Тематический план занятий</h2>
        {rows.length === 0 ? (
          <p className="m-0 text-[16px] text-ink-3">Темы не найдены.</p>
        ) : (
          <div className="overflow-x-auto border border-line rounded-xl">
            <table className="w-full border-collapse text-[15px] leading-[1.4]">
              <thead>
                <tr className="bg-bg-muted">
                  {["№", "Раздел · тема", "Сем.", "Лекции", "Практика", "Лаб.", "Всего"].map((h) => (
                    <th
                      key={h}
                      className="text-left px-[14px] py-[11px] font-bold text-brand border-b-2 border-sky-soft whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td className="px-[14px] py-[10px] border-b border-line align-top text-ink-3">{i + 1}</td>
                    <td className="px-[14px] py-[10px] border-b border-line align-top text-ink">
                      {r.section && <div className="text-[12px] text-ink-3">{r.section}</div>}
                      <div>{r.topic}</div>
                    </td>
                    <td className="px-[14px] py-[10px] border-b border-line align-top text-steel whitespace-nowrap">
                      {r.sems.length ? r.sems.join(", ") : "—"}
                    </td>
                    <td className="px-[14px] py-[10px] border-b border-line align-top text-steel whitespace-nowrap">
                      {lessonText(r.ls)}
                    </td>
                    <td className="px-[14px] py-[10px] border-b border-line align-top text-steel whitespace-nowrap">
                      {lessonText(r.ps)}
                    </td>
                    <td className="px-[14px] py-[10px] border-b border-line align-top text-steel whitespace-nowrap">
                      {lessonText(r.bs)}
                    </td>
                    <td className="px-[14px] py-[10px] border-b border-line align-top text-steel whitespace-nowrap">
                      {r.hours ? `${r.hours} ч` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="m-0 font-display font-bold text-[24px] text-brand">Содержание по разделам</h2>
        <div className="flex flex-col gap-3">
          {rpd.sections.map((s, i) => (
            <div key={i} className="bg-white border border-line rounded-xl px-[18px] py-[14px]">
              <div className="font-bold text-[17px] text-brand">{s.name || `Раздел ${i + 1}`}</div>
              <ul className="m-0 mt-2 pl-[20px] list-disc flex flex-col gap-[4px] text-[15px] text-ink">
                {s.topics.map((topic, j) => (
                  <li key={j}>{topic}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {rpd.competencies.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="m-0 font-display font-bold text-[24px] text-brand">Компетенции (в аналогах)</h2>
          <div className="flex flex-wrap gap-2">
            {rpd.competencies.map((c) => (
              <span
                key={c}
                className="text-[14px] font-bold text-steel bg-bg-muted border border-[rgb(228,232,236)] rounded-full px-[13px] py-[5px]"
              >
                {c}
              </span>
            ))}
          </div>
        </section>
      )}

      <div className="text-[13px] text-ink-3 border-t border-line pt-4">
        Не официальная РПД ОрГМУ: темы и компетенции собраны из справочника РПД других медвузов
        (medvuz-classifier) по точному совпадению названия дисциплины; часы, семестры и блоки — из
        учебного плана ОрГМУ. Демонстрационный прототип.
      </div>
    </div>
  );
}
