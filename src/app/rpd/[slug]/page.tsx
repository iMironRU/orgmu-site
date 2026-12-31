import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Link } from "@/components/Link";
import { getRpd, getRpdList } from "@/lib/content/rpd";
import { RpdView } from "@/components/RpdView";

export const dynamicParams = false;

export function generateStaticParams() {
  return getRpdList().map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const r = getRpd(slug);
  return r ? { title: `${r.name} — РПД (демо)` } : {};
}

export default async function RpdPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const rpd = getRpd(slug);
  if (!rpd) notFound();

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
          <div className="flex items-center gap-3 flex-wrap mb-2">
            <span className="font-ui font-bold text-[13px] uppercase tracking-[0.04em] text-white rounded-md px-[10px] py-1 bg-[rgb(48,176,199)]">
              РПД · демо
            </span>
            <span className="font-ui font-bold text-[12px] tracking-[0.04em] text-white/90 rounded-md px-[10px] py-1 border border-white/40">
              {rpd.hasThematicPlan
                ? `тематический план · ${rpd.topicsCount} тем`
                : `без тем${rpd.kind === "practice" ? " · практика" : rpd.kind === "gia" ? " · ГИА" : rpd.kind === "elective" ? " · факультатив" : ""}`}
            </span>
            <span className="font-ui font-bold text-[12px] tracking-[0.04em] text-white/90 rounded-md px-[10px] py-1 border border-white/40">
              демо · не официальная РПД
            </span>
          </div>
          <h1 className="m-0 mb-[6px] font-display font-bold text-[40px] leading-[1.1] max-[768px]:text-[28px]">
            {rpd.name}
          </h1>
          {(rpd.section || rpd.group) && (
            <div className="font-ui text-[17px] text-white/85">
              {[rpd.group, rpd.section].filter(Boolean).join(" · ")}
            </div>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-[1146px] w-full px-10 pt-9 pb-16 box-border max-[768px]:px-5 font-ui">
        <RpdView
          rpd={rpd}
          similar={getRpdList()
            .filter((x) => x.slug !== rpd.slug && x.hasThematicPlan && x.group === rpd.group)
            .slice(0, 4)
            .map((x) => ({ slug: x.slug, name: x.name }))}
        />
      </div>
    </>
  );
}
