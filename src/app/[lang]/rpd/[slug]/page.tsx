import type { Metadata } from "next";
import { notFound } from "next/navigation";
import RuPage, { generateStaticParams as ruParams } from "@/app/rpd/[slug]/page";
import { TARGET_LOCALES, isTargetLocale } from "@/lib/i18n/config";
import { alternatesFor } from "@/lib/i18n/alternates";

// Зеркало русской страницы под языковым адресом (как programmy/[id]).
export const dynamicParams = false;
export function generateStaticParams() {
  return TARGET_LOCALES.flatMap((lang) => ruParams().map((p) => ({ lang, ...p })));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>;
}): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isTargetLocale(lang)) return {};
  const ru = `/rpd/${slug}`;
  return { alternates: { ...alternatesFor(ru, lang), canonical: ru } };
}

export default async function Mirror({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>;
}) {
  const { lang, slug } = await params;
  if (!isTargetLocale(lang)) notFound();
  return <RuPage params={Promise.resolve({ slug })} />;
}
