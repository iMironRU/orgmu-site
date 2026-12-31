"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import type { CostRow, DocYear } from "@/lib/content/program-page-types";
import type { DisciplineInfoView, PlanYearView } from "@/lib/content/plans-types";
import { normSubjectName } from "@/lib/content/plans-types";
import { Link } from "@/components/Link";
import { DocCards } from "@/components/sveden/DocCards";
import type { DocItem } from "@/lib/sveden/documents";
import { encodeFileHref, fileExt } from "@/lib/content/pages-types";

// Вкладки по годам — как в макете ProgramPage: подчёркнутая активная,
// граница снизу по всей полосе.
function TabBar({
  tabs,
  active,
  onPick,
}: {
  tabs: string[];
  active: string;
  onPick: (t: string) => void;
}) {
  // Одна строка, никогда не переносим (две строки путают). Не влезло по ширине
  // — не показываем полосу прокрутки, а даём кнопки-стрелки по краям; они
  // появляются только когда есть куда листать.
  const ref = useRef<HTMLDivElement>(null);
  const [ov, setOv] = useState({ l: false, r: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () =>
      setOv({
        l: el.scrollLeft > 2,
        r: el.scrollLeft + el.clientWidth < el.scrollWidth - 2,
      });
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      ro.disconnect();
    };
  }, [tabs]);

  const nudge = (dx: number) => ref.current?.scrollBy({ left: dx, behavior: "smooth" });

  return (
    <div className="relative">
      <div
        ref={ref}
        className="flex flex-nowrap gap-x-[2px] overflow-x-auto border-b-2 border-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((t) => {
          const on = t === active;
          return (
            <button
              key={t}
              type="button"
              onClick={() => onPick(t)}
              className="shrink-0 whitespace-nowrap font-ui font-bold text-[16px] px-4 py-[10px] bg-none border-none cursor-pointer -mb-[2px] transition-colors"
              style={{
                color: on ? "var(--c-brand)" : "var(--c-steel)",
                borderBottom: `2px solid ${on ? "var(--c-accent)" : "transparent"}`,
              }}
            >
              {t}
            </button>
          );
        })}
      </div>

      {ov.l && <ScrollArrow dir="left" onClick={() => nudge(-220)} />}
      {ov.r && <ScrollArrow dir="right" onClick={() => nudge(220)} />}
    </div>
  );
}

// Кнопка-стрелка прокрутки вкладок. Плашка с белым градиентом, чтобы вкладки
// не обрывались резко под кнопкой; сама кнопка кликабельна, градиент — нет.
function ScrollArrow({ dir, onClick }: { dir: "left" | "right"; onClick: () => void }) {
  const left = dir === "left";
  return (
    <div
      className={`pointer-events-none absolute top-0 bottom-[2px] flex items-center ${
        left ? "left-0 pr-8 bg-gradient-to-r" : "right-0 pl-8 bg-gradient-to-l"
      } from-white via-white to-transparent`}
    >
      <button
        type="button"
        aria-label={left ? "Прокрутить вкладки влево" : "Прокрутить вкладки вправо"}
        onClick={onClick}
        className="pointer-events-auto w-8 h-8 flex items-center justify-center rounded-full bg-white border border-line-strong text-brand shadow-[0_1px_6px_rgba(0,0,0,0.14)] hover:bg-bg-muted cursor-pointer"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d={left ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
        </svg>
      </button>
    </div>
  );
}

// Стоимость: вкладка на год набора, внутри — таблица по курсам и итог.
export function CostTabs({ cost }: { cost: Record<string, CostRow[]> }) {
  const years = Object.keys(cost);
  const [year, setYear] = useState(years[0] ?? "");
  const rows = cost[year] ?? [];

  if (years.length === 0) {
    return <p className="m-0 text-[17px] text-ink-3">Стоимость обучения не заполнена.</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <TabBar tabs={years} active={year} onPick={setYear} />
      <div className="overflow-x-auto border border-line rounded-xl">
        <table className="w-full border-collapse text-[17px]">
          <thead>
            <tr className="bg-bg-muted">
              <th className="text-left px-[18px] py-[14px] font-bold text-brand border-b-2 border-sky-soft">Курс</th>
              <th className="text-left px-[18px] py-[14px] font-bold text-brand border-b-2 border-sky-soft">Стоимость</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td className="px-[18px] py-[13px] border-b border-line text-ink">{r.course}</td>
                <td className="px-[18px] py-[13px] border-b border-line text-steel">{r.price}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Учебные планы и документы: вкладка на год набора, внутри — карточки DocCards
// (единое правило вывода файлов, см. AGENTS.md).
export function DocTabs({ docs }: { docs: DocYear[] }) {
  const [year, setYear] = useState(docs[0]?.year ?? "");
  const cur = docs.find((d) => d.year === year) ?? docs[0];

  if (docs.length === 0) {
    return <p className="m-0 text-[17px] text-ink-3">Учебные планы и документы не заполнены.</p>;
  }

  const items: DocItem[] = (cur?.files ?? []).map((f) => ({
    itemprop: "",
    title: f.name,
    href: f.href && f.href !== "#" ? encodeFileHref(f.href) : undefined,
    fmt: fileExt({ name: f.name, href: f.href }),
    date: f.date ?? "",
    size: f.size ?? "",
    missing: !f.href || f.href === "#",
  }));

  return (
    <div className="flex flex-col gap-4">
      <TabBar tabs={docs.map((d) => d.year)} active={year} onPick={setYear} />
      <DocCards docs={items} />
    </div>
  );
}

// Учебный план: вкладка на фактический год набора, внутри — дисциплины по блокам
// с кафедрами (ссылки на структуру), з.е., часами и семестрами.
export function PlanTabs({
  plans,
  info,
  programId,
}: {
  plans: PlanYearView[];
  info?: Record<string, DisciplineInfoView>;
  programId: string;
}) {
  const [year, setYear] = useState(String(plans[0]?.year ?? ""));
  const [open, setOpen] = useState("");
  const cur = plans.find((p) => String(p.year) === year) ?? plans[0];

  if (plans.length === 0 || !cur) {
    return <p className="m-0 text-[17px] text-ink-3">Учебный план по этой программе не загружен.</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <TabBar
        tabs={plans.map((p) => String(p.year))}
        active={String(cur.year)}
        onPick={setYear}
      />
      <div className="flex flex-wrap gap-2 text-[14px]">
        {[
          cur.form && `Форма: ${cur.form}`,
          cur.qualification && `Квалификация: ${cur.qualification}`,
          `Дисциплин: ${cur.subjectsCount}`,
          `Кафедр: ${cur.departmentsCount}`,
          cur.credits !== "—" && `З.е.: ${cur.credits}`,
          cur.hours !== "—" && `Часов: ${cur.hours}`,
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

      {info && Object.keys(info).length > 0 && (
        <div className="text-[13px] text-ink-3">
          Нажмите на название дисциплины с пометкой ⓘ — откроется справочная карточка из
          справочника РПД (аналоги других медвузов, не официальная аннотация ОрГМУ).
        </div>
      )}

      {cur.blocks.map((b) => (
        <div key={b.code} className="flex flex-col gap-2">
          <div className="font-bold text-[18px] text-brand">
            {b.code} <span className="font-ui font-normal text-[16px] text-ink-2">· {b.name}</span>
          </div>
          <div className="overflow-x-auto border border-line rounded-xl">
            <table className="w-full border-collapse text-[15px] leading-[1.4]">
              <thead>
                <tr className="bg-bg-muted">
                  {["Код", "Дисциплина", "Кафедра", "З.е.", "Часы", "Семестры"].map((h) => (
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
                {b.subjects.map((s, i) => {
                  const infoKey = normSubjectName(s.name);
                  const dInfo = info?.[infoKey];
                  const rowKey = `${cur.year}|${b.code}|${s.code}|${s.name}`;
                  const isOpen = open === rowKey;
                  return (
                    <Fragment key={`${s.code}-${i}`}>
                      <tr>
                        <td className="px-[14px] py-[10px] border-b border-line align-top text-ink-3 whitespace-nowrap">
                          {s.code || "—"}
                        </td>
                        <td className="px-[14px] py-[10px] border-b border-line align-top text-ink">
                          {dInfo ? (
                            <button
                              type="button"
                              onClick={() => setOpen(isOpen ? "" : rowKey)}
                              aria-expanded={isOpen}
                              className="text-left bg-none border-none p-0 cursor-pointer text-ink hover:text-accent"
                              title="Справочная карточка из справочника РПД"
                            >
                              {s.name}
                              <span className="ml-[5px] text-[13px] text-accent no-underline">ⓘ</span>
                            </button>
                          ) : (
                            s.name || "—"
                          )}
                        </td>
                        <td className="px-[14px] py-[10px] border-b border-line align-top text-steel">
                          {s.deptLinks.length > 0 ? (
                            <span className="flex flex-col gap-[2px]">
                              {s.deptLinks.map((d) => (
                                <Link key={d.id} href={`/struktura/${d.id}`} className="text-accent no-underline hover:underline">
                                  {d.name}
                                </Link>
                              ))}
                            </span>
                          ) : (
                            s.deptText || "—"
                          )}
                        </td>
                        <td className="px-[14px] py-[10px] border-b border-line align-top text-steel whitespace-nowrap">
                          {s.credits}
                        </td>
                        <td className="px-[14px] py-[10px] border-b border-line align-top text-steel whitespace-nowrap">
                          <div>{s.hours}</div>
                          {s.detail && <div className="text-[12px] text-ink-3 mt-[2px]">{s.detail}</div>}
                        </td>
                        <td className="px-[14px] py-[10px] border-b border-line align-top text-steel">
                          {s.semesters}
                        </td>
                      </tr>
                      {dInfo && isOpen && (
                        <tr>
                          <td colSpan={6} className="p-0 border-b border-line bg-bg-muted/60">
                            <div className="px-[18px] py-[14px] flex flex-col gap-2 text-[14px] leading-[1.5] text-ink">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-brand">Справочно из РПД-аналогов</span>
                                {dInfo.group && (
                                  <span className="text-[12px] font-bold text-steel bg-white border border-line rounded-full px-[10px] py-[3px]">
                                    {dInfo.group}
                                  </span>
                                )}
                              </div>
                              <div>
                                <b>Ключевые темы:</b>{" "}
                                {dInfo.topics.length ? dInfo.topics.join("; ") : "—"}
                              </div>
                              <div>
                                <b>Компетенции в аналогах:</b>{" "}
                                {dInfo.competencies.length ? dInfo.competencies.join(", ") : "—"}
                              </div>
                              <div>
                                <Link
                                  href={`/rpd/${dInfo.slug}?ctx=${encodeURIComponent(`${programId}|${cur.year}`)}`}
                                  className="text-[14px] font-bold text-accent no-underline hover:underline"
                                >
                                  Открыть РПД (демо) с занятиями →
                                </Link>
                              </div>
                              <div className="text-[12px] text-ink-3">
                                Не официальная аннотация ОрГМУ: собрано по точному совпадению названия
                                дисциплины в справочнике РПД других медвузов (medvuz-classifier).
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
