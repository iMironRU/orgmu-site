"use client";

import { useMemo, useState } from "react";
import { Link } from "@/components/Link";

export type RpdCatalogItem = {
  slug: string;
  name: string;
  group: string;
  section: string;
  kind: "discipline" | "practice" | "gia" | "elective";
  hasThematicPlan: boolean;
  topicsCount: number;
};

const KIND_LABEL: Record<RpdCatalogItem["kind"], string> = {
  discipline: "",
  practice: "практика",
  gia: "ГИА",
  elective: "факультатив",
};

export function RpdCatalog({ items }: { items: RpdCatalogItem[] }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "with" | "without">("all");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter((x) => {
      if (filter === "with" && !x.hasThematicPlan) return false;
      if (filter === "without" && x.hasThematicPlan) return false;
      if (!s) return true;
      return (
        x.name.toLowerCase().includes(s) ||
        x.group.toLowerCase().includes(s) ||
        x.section.toLowerCase().includes(s)
      );
    });
  }, [items, q, filter]);
  const counts = useMemo(
    () => ({
      all: items.length,
      with: items.filter((x) => x.hasThematicPlan).length,
      without: items.filter((x) => !x.hasThematicPlan).length,
    }),
    [items],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-white border border-line rounded-2xl p-[18px] shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
        <label className="flex flex-col gap-[6px]">
          <span className="font-bold text-[14px] text-ink-2">Поиск по дисциплинам</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Название дисциплины или раздел"
            className="text-[16px] text-ink px-[14px] py-[11px] border border-line-strong rounded-[9px] outline-none focus:border-accent"
          />
        </label>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {(
            [
              ["all", `Все (${counts.all})`],
              ["with", `С тематическим планом (${counts.with})`],
              ["without", `Без тем (${counts.without})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`text-[13px] font-bold rounded-full px-[12px] py-[6px] border cursor-pointer ${
                filter === key
                  ? "bg-brand text-white border-brand"
                  : "bg-white text-ink-2 border-line hover:border-accent"
              }`}
            >
              {label}
            </button>
          ))}
          <span className="ml-auto text-[14px] text-ink-3">
            Найдено: <b className="text-brand">{list.length}</b>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {list.map((x) => (
          <Link
            key={x.slug}
            href={`/rpd/${x.slug}`}
            className="block bg-white border border-line rounded-xl px-[18px] py-[12px] no-underline hover:border-accent transition-colors"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="font-bold text-[16px] text-brand">{x.name}</div>
              {x.hasThematicPlan ? (
                <span className="shrink-0 text-[11px] font-bold text-[#1f7a4d] bg-[#e6f4ec] border border-[#b9e0c9] rounded-full px-[9px] py-[3px] whitespace-nowrap">
                  тематический план · {x.topicsCount} тем
                </span>
              ) : (
                <span className="shrink-0 text-[11px] font-bold text-ink-3 bg-bg-muted border border-line rounded-full px-[9px] py-[3px] whitespace-nowrap">
                  без тем{KIND_LABEL[x.kind] ? ` · ${KIND_LABEL[x.kind]}` : ""}
                </span>
              )}
            </div>
            {(x.group || x.section) && (
              <div className="text-[13px] text-ink-3 mt-[2px]">
                {[x.group, x.section].filter(Boolean).join(" · ")}
              </div>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
