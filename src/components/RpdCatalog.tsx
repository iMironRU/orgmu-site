"use client";

import { useMemo, useState } from "react";
import { Link } from "@/components/Link";

export type RpdCatalogItem = {
  slug: string;
  name: string;
  group: string;
  section: string;
};

export function RpdCatalog({ items }: { items: RpdCatalogItem[] }) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items;
    return items.filter(
      (x) =>
        x.name.toLowerCase().includes(s) ||
        x.group.toLowerCase().includes(s) ||
        x.section.toLowerCase().includes(s),
    );
  }, [items, q]);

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
        <div className="mt-3 text-[15px] text-ink-2">
          Найдено: <b className="text-brand">{list.length}</b> из {items.length}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {list.map((x) => (
          <Link
            key={x.slug}
            href={`/rpd/${x.slug}`}
            className="block bg-white border border-line rounded-xl px-[18px] py-[12px] no-underline hover:border-accent transition-colors"
          >
            <div className="font-bold text-[16px] text-brand">{x.name}</div>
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
