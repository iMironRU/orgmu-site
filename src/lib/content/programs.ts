import fs from "node:fs";
import path from "node:path";
import { load as parseYaml } from "js-yaml";
import { makeDocItem } from "@/lib/sveden/documents";
import { levelCat, slugCode, type Program, type ProgramDoc } from "@/lib/content/programs-types";

export * from "@/lib/content/programs-types";

type Raw = Record<string, unknown>;
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : v ? [v as T] : []);
const asText = (v: unknown): string =>
  typeof v === "string" ? v.trim() : v && typeof v === "object" && "text" in v ? String((v as Raw).text ?? "").trim() : "";
const hrefOf = (v: unknown): string | undefined =>
  v && typeof v === "object" && "href" in v ? String((v as Raw).href) : undefined;

// Значение поля -> карточка документа (если это ссылка на файл), иначе null.
function toDoc(label: string, value: unknown): ProgramDoc | null {
  const href = hrefOf(value);
  const item = makeDocItem("", asText(value) || label, href);
  if (!item) return null;
  return { label, href: item.href!, fmt: item.fmt, date: item.date, size: item.size };
}

const isNumberingRow = (code: string, name: string) => /^\d+$/.test(code) || /^\d+$/.test(name) || /код|шифр|наименование/i.test(code);

let cache: { list: Program[]; byId: Map<string, Program> } | null = null;

// Нормализация опечаток исходного sveden-парсинга.
function fixText(s: string): string {
  return s
    .replace(/Очна-заочная/gi, "Очно-заочная")
    .replace(/Медико\s*[–—-]\s*профилактическое/gi, "Медико-профилактическое")
    .replace(/Среднее профессиональное образования/gi, "Среднее профессиональное образование")
    .replace(/\s+/g, " ")
    .trim();
}

function build() {
  if (cache) return cache;
  const p = path.join(process.cwd(), "content", "sveden", "sveden.json");
  const d = JSON.parse(fs.readFileSync(p, "utf8")) as Raw;
  const edu = (d.education as Raw)?.groups as Raw;
  const vac = ((d.vacant as Raw)?.groups as Raw)?.vacant;
  const eduAccred = arr<Raw>(edu?.eduAccred);

  // Карта карточек и учебных планов (orgmu-up/разбор → scripts/programs/build-data.mjs)
  const plansPath = path.join(process.cwd(), "content", "programs", "plans.json");
  const plansData = (fs.existsSync(plansPath) ? JSON.parse(fs.readFileSync(plansPath, "utf8")) : {}) as {
    cards?: Record<string, unknown>[];
    plans?: Record<string, Record<string, unknown>>;
  };
  const cards = (plansData.cards ?? []) as {
    id?: string;
    code?: string;
    name?: string;
    profile?: string;
    level?: string;
    form?: string;
    term?: string;
    qualification?: string;
    variant?: string;
    variantTitle?: string;
    planKey?: string | null;
    svedenIndex?: number | null;
    source?: string;
  }[];
  const plans = plansData.plans ?? {};

  const extraPath = path.join(process.cwd(), "content", "programs", "programs-extra.yml");
  const extra = fs.existsSync(extraPath)
    ? ((parseYaml(fs.readFileSync(extraPath, "utf8")) as Record<string, Partial<Program>>) ?? {})
    : {};

  // индексы по коду
  const opByCode = new Map<string, Raw>();
  for (const op of arr<Raw>(edu?.eduOp)) {
    const code = asText(op.eduCode);
    if (code && !isNumberingRow(code, asText(op.eduName))) opByCode.set(code, op);
  }
  const gjByCode = new Map<string, Raw>();
  for (const gj of arr<Raw>(edu?.graduateJob)) {
    const code = asText(gj.eduCode);
    if (code && !isNumberingRow(code, asText(gj.eduName))) gjByCode.set(code, gj);
  }
  const vacByCode = new Map<string, Raw>();
  for (const v of arr<Raw>(vac)) {
    const code = asText(v.eduCode);
    if (code && !isNumberingRow(code, asText(v.eduName))) vacByCode.set(code, v);
  }

  const list: Program[] = [];
  for (const c of cards) {
    const id = asText(c.id);
    const code = asText(c.code);
    if (!id || !code) continue;
    const rawRow = c.svedenIndex != null ? eduAccred[Number(c.svedenIndex)] : undefined;

    const name = fixText(asText(rawRow?.eduName) || asText(c.name));
    if (!name) continue;
    const profile = fixText(asText(rawRow?.eduProf) || asText(c.profile));
    const level = fixText(asText(rawRow?.eduLevel) || asText(c.level));
    const form = fixText(asText(rawRow?.eduForm) || asText(c.form));
    const term = fixText(asText(rawRow?.learningTerm) || asText(c.term));

    const op = opByCode.get(code);
    const opDocs: ProgramDoc[] = [];
    if (op) {
      const push = (label: string, key: string) => {
        const doc = toDoc(label, op[key]);
        if (doc) opDocs.push(doc);
      };
      push("Описание образовательной программы", "opMain");
      push("Учебный план", "educationPlan");
      push("Рабочие программы дисциплин", "educationRpd");
      push("Календарный учебный график", "educationShedule");
      push("Рабочие программы практик", "eduPr");
      push("Методические документы", "methodology");
    }

    const gj = gjByCode.get(code);
    const v = vacByCode.get(code);
    const e = extra[slugCode(code)] ?? {};
    const planKey = c.planKey || null;
    const years = planKey
      ? Object.keys(plans[planKey] ?? {})
          .map(Number)
          .filter((n) => Number.isFinite(n))
          .sort((a, b) => b - a)
      : [];

    list.push({
      id,
      code,
      name,
      profile,
      variant: asText(c.variant),
      variantTitle: asText(c.variantTitle),
      years,
      level,
      levelCat: levelCat(level),
      form,
      term,
      disciplinesDoc: rawRow ? toDoc("Перечень дисциплин", rawRow.eduPred) ?? undefined : undefined,
      practicesDoc: rawRow ? toDoc("Практики", rawRow.eduPrac) ?? undefined : undefined,
      opDocs,
      vacant: v
        ? {
            bf: asText(v.numberBFVacant),
            br: asText(v.numberBRVacant),
            bm: asText(v.numberBMVacant),
            paid: asText(v.numberPVacant),
          }
        : undefined,
      graduates: gj ? { total: asText(gj.v1), employed: asText(gj.t1) } : undefined,
      description: e.description,
      faculty: e.faculty,
      qualification: e.qualification,
      exams: e.exams,
      price: e.price,
      kcpBudget: e.kcpBudget,
      kcpTarget: e.kcpTarget,
      kcpPaid: e.kcpPaid,
      score: e.score,
      basis: e.basis,
    });
  }

  const byId = new Map<string, Program>();
  for (const x of list) {
    if (byId.has(x.id)) throw new Error(`Программа с id «${x.id}» встречается дважды — проверьте plans.json`);
    byId.set(x.id, x);
  }
  cache = { list, byId };
  return cache;
}

export function getPrograms(): Program[] {
  return build().list;
}
export function getProgram(id: string): Program | undefined {
  return build().byId.get(id);
}
