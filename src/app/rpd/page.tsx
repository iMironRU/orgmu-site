import type { Metadata } from "next";
import { getRpdList } from "@/lib/content/rpd";
import { RpdCatalog } from "@/components/RpdCatalog";
import { Link } from "@/components/Link";

export const metadata: Metadata = {
  title: "Рабочие программы дисциплин (демо)",
};

export default function RpdIndexPage() {
  const items = getRpdList().map((r) => ({
    slug: r.slug,
    name: r.name,
    group: r.group,
    section: r.section,
    kind: r.kind,
    hasThematicPlan: r.hasThematicPlan,
    topicsCount: r.topicsCount,
  }));

  return (
    <>
      <div className="bg-brand text-white">
        <div className="mx-auto max-w-[1146px] px-10 py-8 box-border max-[768px]:px-5">
          <div className="flex items-center gap-2 text-[15px] text-white/70 mb-[14px] font-ui flex-wrap">
            <Link href="/" className="text-white/90 no-underline">Главная</Link>
            <span>/</span>
            <Link href="/programmy" className="text-white/90 no-underline">Образовательные программы</Link>
            <span>/</span>
            <span>РПД</span>
          </div>
          <h1 className="m-0 mb-[6px] font-display font-bold text-[40px] leading-[1.1] max-[768px]:text-[28px]">
            Рабочие программы дисциплин (демо)
          </h1>
          <div className="font-ui text-[17px] text-white/85">
            {items.length} дисциплин с точным совпадением в справочнике РПД ·{" "}
            {items.filter((x) => x.hasThematicPlan).length} с тематическим планом
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1146px] w-full px-10 pt-9 pb-16 box-border max-[768px]:px-5 font-ui">
        <RpdCatalog items={items} />
        <div className="mt-6 text-[13px] text-ink-3 border-t border-line pt-4">
          Не официальные РПД ОрГМУ: темы и компетенции собраны из справочника РПД других медвузов
          (medvuz-classifier), часы и семестры — из учебных планов ОрГМУ. Демонстрационный прототип.
        </div>
      </div>
    </>
  );
}
