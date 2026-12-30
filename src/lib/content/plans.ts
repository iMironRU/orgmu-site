import fs from "node:fs";
import path from "node:path";
import type { DeptTeachingProgram, PlanYear } from "./plans-types";

export * from "./plans-types";

type Card = { id: string; code: string; name: string; planKey?: string | null };
type PlansFile = {
  cards?: Card[];
  plans?: Record<string, Record<string, PlanYear>>;
};
type KafedraMap = { departments?: Record<string, { ids?: string[] }> };

let cache: {
  cards: Card[];
  cardsById: Map<string, Card>;
  plans: Record<string, Record<string, PlanYear>>;
  kafedra: Record<string, { ids?: string[] }>;
  deptIndex: Map<string, DeptTeachingProgram[]> | null;
} | null = null;

function load() {
  if (cache) return cache;
  const root = process.cwd();
  const p = path.join(root, "content", "programs", "plans.json");
  const data: PlansFile = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : {};
  const cards = data.cards ?? [];
  const cardsById = new Map(cards.map((c) => [c.id, c]));
  const km = path.join(root, "content", "programs", "kafedra-map.json");
  const kafedra: Record<string, { ids?: string[] }> = fs.existsSync(km)
    ? (JSON.parse(fs.readFileSync(km, "utf8")) as KafedraMap).departments ?? {}
    : {};
  cache = { cards, cardsById, plans: data.plans ?? {}, kafedra, deptIndex: null };
  return cache;
}

function normDept(s: string): string {
  return (s || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[«»"]/g, "")
    .replace(/\bкафедра\b/g, " ")
    .replace(/[^а-яa-z0-9№]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Название кафедры из учебного плана → id подразделений на сайте (60/62 из kafedra-map).
// Встречаются варианты без «Кафедра»/с другим регистром — ищем и по нормализованному имени.
export function deptIdsForName(name: string): string[] {
  const { kafedra } = load();
  if (kafedra[name]) return kafedra[name].ids ?? [];
  const n = normDept(name);
  for (const [k, v] of Object.entries(kafedra)) {
    if (normDept(k) === n) return v.ids ?? [];
  }
  return [];
}

export function getProgramPlans(programId: string): PlanYear[] {
  const { cardsById, plans } = load();
  const card = cardsById.get(programId);
  if (!card?.planKey) return [];
  const byYear = plans[card.planKey] ?? {};
  return Object.keys(byYear)
    .map(Number)
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => b - a)
    .map((y) => byYear[String(y)]);
}

export function getProgramPlan(programId: string, year: number): PlanYear | undefined {
  return getProgramPlans(programId).find((p) => p.year === year);
}

// Обратный индекс «подразделение → учебная работа»: программы и дисциплины по годам.
export function getDepartmentTeaching(unitId: string): DeptTeachingProgram[] {
  const { cards, plans, kafedra, deptIndex } = load();
  if (!deptIndex) {
    // кафедра (имя в планах) → id подразделений
    const idsFor = (name: string): string[] => deptIdsForName(name);
    const index = new Map<string, Map<string, { card: Card; years: Set<number>; subjects: Map<string, Set<number>> }>>();
    for (const card of cards) {
      if (!card.planKey) continue;
      const byYear = plans[card.planKey];
      if (!byYear) continue;
      for (const [ys, plan] of Object.entries(byYear)) {
        const year = Number(ys);
        if (!Number.isFinite(year)) continue;
        for (const block of plan.blocks ?? []) {
          for (const s of block.subjects ?? []) {
            const ids = idsFor(s.department);
            if (!ids || ids.length === 0) continue;
            for (const uid of ids) {
              let byProgram = index.get(uid);
              if (!byProgram) {
                byProgram = new Map();
                index.set(uid, byProgram);
              }
              let rec = byProgram.get(card.id);
              if (!rec) {
                rec = { card, years: new Set(), subjects: new Map() };
                byProgram.set(card.id, rec);
              }
              rec.years.add(year);
              if (s.name) {
                if (!rec.subjects.has(s.name)) rec.subjects.set(s.name, new Set());
                rec.subjects.get(s.name)!.add(year);
              }
            }
          }
        }
      }
    }
    const out = new Map<string, DeptTeachingProgram[]>();
    for (const [uid, byProgram] of index) {
      const arr: DeptTeachingProgram[] = [...byProgram.values()].map((r) => ({
        id: r.card.id,
        code: r.card.code,
        name: r.card.name,
        years: [...r.years].sort((a, b) => b - a),
        subjects: [...r.subjects.entries()]
          .map(([name, ys]) => ({ name, years: [...ys].sort((a, b) => b - a) }))
          .sort((a, b) => a.name.localeCompare(b.name, "ru")),
      }));
      arr.sort((a, b) => a.code.localeCompare(b.code, "ru") || a.name.localeCompare(b.name, "ru"));
      out.set(uid, arr);
    }
    cache!.deptIndex = out;
  }
  return cache!.deptIndex?.get(unitId) ?? [];
}
