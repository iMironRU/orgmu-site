#!/usr/bin/env node
// Сборка content/programs/plans.json: учебные планы orgmu-up/разбор + карта
// карточек ОПОП (варианты ФИС/ДОТ/база 9–11 кл/профили/формы — отдельные страницы).
//
// Запуск из корня orgmu-site:
//   node scripts/programs/build-data.mjs --src ../orgmu-up/разбор
//
// Выход коммитится: content/programs/plans.json. Сайт при сборке в сеть и SQLite
// не ходит; учебные планы пересобираются только при новом наборе (новый разбор).

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const args = process.argv.slice(2);
const arg = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : def;
};
const SRC = path.resolve(ROOT, arg("--src", "../orgmu-up/разбор"));
const OUT = path.resolve(ROOT, arg("--out", "content/programs/plans.json"));

const txt = (v) => (typeof v === "string" ? v.trim() : v && typeof v === "object" && "text" in v ? String(v.text ?? "").trim() : "");
const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const round1 = (n) => Math.round(n * 10) / 10;

function fixText(s) {
  return clean(s)
    .replace(/Очна-заочная/gi, "Очно-заочная")
    .replace(/Медико\s*[–—-]\s*профилактическое/gi, "Медико-профилактическое")
    .replace(/Среднее профессиональное образования/gi, "Среднее профессиональное образование");
}

const slugCode = (code) => code.trim().replace(/[.\s]+/g, "-").replace(/[^0-9a-zA-Zа-яА-Я-]/g, "");

const isNumberingRow = (code, name) =>
  /^\d+$/.test(code) || /^\d+$/.test(name) || /код|шифр|наименование/i.test(code);

// ── исходники ───────────────────────────────────────────────────────────────
const svRaw = JSON.parse(fs.readFileSync(path.join(ROOT, "content/sveden/sveden.json"), "utf8"));
const edu = (svRaw.education?.groups ?? {});
const svedenRows = (edu.eduAccred || []).map((r, idx) => ({
  idx,
  code: txt(r.eduCode),
  name: txt(r.eduName),
  profile: txt(r.eduProf),
  level: txt(r.eduLevel),
  form: txt(r.eduForm),
  term: txt(r.learningTerm),
}));
const validRows = svedenRows.filter((r) => r.code && r.name && !isNumberingRow(r.code, r.name));
const svByCode = new Map();
for (const r of validRows) {
  if (!svByCode.has(r.code)) svByCode.set(r.code, []);
  svByCode.get(r.code).push(r);
}

const progSrc = JSON.parse(fs.readFileSync(path.join(SRC, "программы.json"), "utf8"));
const plxPrograms = progSrc.programs || [];
const plxByCode = new Map();
for (const p of plxPrograms) {
  if (!plxByCode.has(p.code)) plxByCode.set(p.code, []);
  plxByCode.get(p.code).push(p);
}
// код+вариант → программа из разбора
const plxByKey = new Map();
for (const p of plxPrograms) {
  const key = `${p.code}|${p.variant || ""}`;
  if (plxByKey.has(key)) console.warn("ДУБЛЬ planKey:", key);
  plxByKey.set(key, p);
}

// op-документы по коду (для новых карточек из PLX не используются)
const eduOp = edu.eduOp || [];
const opByCode = new Map();
for (const op of eduOp) {
  const code = txt(op.eduCode);
  if (code && !isNumberingRow(code, txt(op.eduName))) opByCode.set(code, op);
}

// ── учебные планы ───────────────────────────────────────────────────────────
function normalizeQualification(q, level) {
  const s = clean(q);
  if (!s || /^\d+$/.test(s)) {
    const l = (level || "").toLowerCase();
    if (l.includes("бакалавр")) return "Бакалавр";
    if (l.includes("магистр")) return "Магистр";
    if (l.includes("специалитет")) return "Специалист";
    return "";
  }
  return s;
}

function semesterHours(terms) {
  const out = [];
  for (const k of Object.keys(terms || {}).sort((a, b) => Number(a) - Number(b))) {
    let h = 0;
    for (const [wk, val] of Object.entries(terms[k] || {})) {
      const c = Number(wk);
      if (Number.isFinite(c) && c >= 1 && c <= 6) continue; // объёмные показатели/интерактив и пр.
      if (typeof val === "number" && Number.isFinite(val)) h += val;
    }
    if (h > 0) out.push({ n: Number(k), hours: h });
  }
  return out;
}

function buildPlanYear(plan) {
  const subjects = plan.subjects || [];
  const blocksMap = new Map();
  for (const s of subjects) {
    const bcode = clean(s.block) || "—";
    if (!blocksMap.has(bcode)) {
      blocksMap.set(bcode, {
        code: bcode,
        name: fixText(s.blockName || (plan.blocks || []).find((b) => b.id === bcode)?.name || bcode),
        subjects: [],
      });
    }
    const t = s.totals || {};
    blocksMap.get(bcode).subjects.push({
      code: clean(s.code),
      name: fixText(s.name),
      credits: num(s.credits),
      hours: num(s.hours),
      department: fixText(s.department?.name || ""),
      semesters: semesterHours(s.terms || {}),
      totals: {
        lecture: num(t.lecture) || 0,
        practice: num(t.practice) || 0,
        lab: num(t.lab) || 0,
        srs: num(t.srs) || 0,
        control: num(t.control) || 0,
      },
    });
  }
  const order = [];
  for (const b of plan.blocks || []) {
    const id = clean(b.id);
    if (blocksMap.has(id) && !order.includes(id)) order.push(id);
  }
  for (const id of blocksMap.keys()) if (!order.includes(id)) order.push(id);
  const blockKey = (c) => {
    const part = /\.О$/.test(c) ? 0 : /\.В$/.test(c) ? 1 : 2;
    if (c.startsWith("Б1")) return [1, part];
    if (c.startsWith("Б2")) return [2, part];
    if (c.startsWith("Б3")) return [3, part];
    if (c.startsWith("ФТД")) return [4, part];
    const spo = ["СОО", "ОП", "ОГСЭ", "ЕН", "ОПЦ", "ГИА", "ПЦ", "ПП"];
    const i = spo.indexOf(c);
    return [5, i >= 0 ? i : 90];
  };
  order.sort((a, b) => {
    const ka = blockKey(a), kb = blockKey(b);
    return ka[0] - kb[0] || ka[1] - kb[1];
  });
  const blocks = order.map((id) => blocksMap.get(id));

  const allSubjects = blocks.flatMap((b) => b.subjects);
  const credits = round1(allSubjects.reduce((a, s) => a + (s.credits || 0), 0));
  const hours = allSubjects.reduce((a, s) => a + (s.hours || 0), 0);
  const depts = new Set(allSubjects.map((s) => s.department).filter(Boolean));

  return {
    year: Number(plan.year),
    komplekt: plan.komplekt || "",
    form: clean(plan.form),
    term: clean(plan.term),
    qualification: normalizeQualification(plan.qualification, plan.level),
    credits: credits > 0 ? credits : null,
    hours: hours > 0 ? hours : null,
    subjectsCount: allSubjects.length,
    departmentsCount: depts.size,
    blocks,
  };
}

const plans = {};
for (const p of plxPrograms) {
  const key = `${p.code}|${p.variant || ""}`;
  const years = {};
  for (const y of p.years || []) {
    const file = path.join(SRC, y.file);
    if (!fs.existsSync(file)) {
      console.warn("НЕТ ФАЙЛА ПЛАНА:", y.file, "для", key);
      continue;
    }
    const plan = JSON.parse(fs.readFileSync(file, "utf8"));
    years[String(y.year)] = buildPlanYear(plan);
  }
  if (Object.keys(years).length) plans[key] = years;
}

// ── карточки ОПОП ───────────────────────────────────────────────────────────
// Особые случаи: один код sveden — несколько вариантов ОПОП или несколько строк
// sveden под одну программу PLX. Варианты — отдельные страницы.
const SPECIAL = {
  // код: [{ id, variant, variantTitle, row (индекс внутри svByCode[code]), planKey }]
  "31.05.01": [
    { id: "31-05-01", variant: "", variantTitle: "", row: 0, planKey: "31.05.01|" },
    { id: "31-05-01-fis", variant: "fis", variantTitle: "Для иностранных студентов", row: 0, planKey: "31.05.01|fis" },
  ],
  "33.05.01": [
    { id: "33-05-01", variant: "", variantTitle: "", row: 0, planKey: "33.05.01|" },
    { id: "33-05-01-dot", variant: "dot", variantTitle: "С применением ДОТ", row: 0, planKey: "33.05.01|dot" },
  ],
  "37.05.01": [
    { id: "37-05-01", variant: "", variantTitle: "", row: 0, planKey: "37.05.01|" },
    { id: "37-05-01-dot", variant: "dot", variantTitle: "С применением ДОТ", row: 0, planKey: "37.05.01|dot" },
  ],
  "34.03.01": [
    { id: "34-03-01", variant: "ozfo", variantTitle: "", row: 0, planKey: "34.03.01|ozfo" },
    { id: "34-03-01-ofo", variant: "ofo", variantTitle: "Очная форма", row: 0, planKey: "34.03.01|ofo" },
  ],
  // строка sveden — «на базе среднего общего» (11 кл, 2г10м) — основной слаг
  "33.02.01": [
    { id: "33-02-01", variant: "11kl", variantTitle: "На базе 11 классов", row: 0, planKey: "33.02.01|11kl" },
    { id: "33-02-01-9kl", variant: "9kl", variantTitle: "На базе 9 классов", row: 0, planKey: "33.02.01|9kl" },
  ],
  // 2 строки sveden (9кл — 2г10м, 11кл — 1г10м)
  "34.02.01": [
    { id: "34-02-01", variant: "9kl", variantTitle: "На базе 9 классов", row: 0, planKey: "34.02.01|9kl" },
    { id: "34-02-01-11kl", variant: "11kl", variantTitle: "На базе 11 классов", row: 1, planKey: "34.02.01|11kl" },
  ],
  // 3 профиля в sveden — один учебный план PLX
  "32.04.01": [
    { id: "32-04-01", variant: "ozfo", variantTitle: "", row: 0, planKey: "32.04.01|ozfo" },
    { id: "32-04-01-organizaciya", variant: "ozfo", variantTitle: "", row: 1, planKey: "32.04.01|ozfo" },
    { id: "32-04-01-analiz", variant: "ozfo", variantTitle: "", row: 2, planKey: "32.04.01|ozfo" },
  ],
};

const PLX_LEVEL = (lvl) => {
  const l = String(lvl || "").toLowerCase();
  if (l.includes("спо")) return "Среднее профессиональное образование";
  if (l.includes("бакалавр")) return "Высшее образование - бакалавриат";
  if (l.includes("специалитет")) return "Высшее образование - специалитет";
  if (l.includes("магистратур")) return "Высшее образование - магистратура";
  if (l.includes("ординатур")) return "Высшее образование – подготовка кадров высшей квалификации – ординатура";
  if (l.includes("аспирантур")) return "Высшее образование - подготовка кадров высшей квалификации-Аспирантура";
  return lvl || "";
};
const TERM_TEXT = (t) => {
  const s = clean(t);
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    const w = n % 10 === 1 && n % 100 !== 11 ? "год" : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? "года" : "лет";
    return `${n} ${w}`;
  }
  return s;
};

const cards = [];
const usedRows = new Set();
const usedIds = new Set();
function addCard(c) {
  if (usedIds.has(c.id)) throw new Error("ДУБЛЬ id карточки: " + c.id);
  usedIds.add(c.id);
  cards.push(c);
}

// 1) карточки по строкам sveden в исходном порядке
const codesDone = new Set();
for (const row of validRows) {
  if (codesDone.has(row.code)) continue;
  codesDone.add(row.code);
  const rows = svByCode.get(row.code) || [];
  const plxList = plxByCode.get(row.code) || [];

  if (SPECIAL[row.code]) {
    for (const spec of SPECIAL[row.code]) {
      const r = rows[spec.row] ?? rows[0];
      if (r) usedRows.add(r.idx);
      addCard({
        id: spec.id,
        code: row.code,
        name: fixText(r ? r.name : row.name),
        variant: spec.variant || "",
        variantTitle: spec.variantTitle || "",
        planKey: plans[spec.planKey] ? spec.planKey : null,
        svedenIndex: r ? r.idx : null,
        source: "sveden",
      });
    }
    continue;
  }

  if (!plxList.length) {
    // sveden-код без учебных планов (нет набора / не загружены): оставляем карточку
    for (const r of rows) {
      usedRows.add(r.idx);
      addCard({
        id: slugCode(row.code),
        code: row.code,
        name: fixText(r.name),
        variant: "",
        variantTitle: "",
        planKey: null,
        svedenIndex: r.idx,
        source: "sveden",
      });
    }
    continue;
  }

  // одна строка sveden; один или несколько вариантов PLX (не описанные в SPECIAL)
  const main = plxList.find((p) => !p.variant) || plxList[0];
  for (const p of plxList) {
    const isMain = p === main;
    const variant = p.variant || "";
    const id = isMain ? slugCode(row.code) : `${slugCode(row.code)}-${variant}`;
    const r = rows[0];
    usedRows.add(r.idx);
    addCard({
      id,
      code: row.code,
      name: fixText(r.name),
      variant,
      variantTitle: isMain ? "" : clean(p.variantTitle) || variant,
      planKey: plans[`${p.code}|${p.variant || ""}`] ? `${p.code}|${p.variant || ""}` : null,
      svedenIndex: r.idx,
      source: "sveden",
    });
  }
}

// 2) PLX-коды, которых нет в sveden (добавляем карточки)
for (const [code, list] of plxByCode.entries()) {
  if (svByCode.has(code)) continue;
  for (const p of list) {
    const key = `${p.code}|${p.variant || ""}`;
    if (!plans[key]) continue;
    const years = Object.keys(plans[key]).map(Number);
    const latest = plans[key][String(Math.max(...years))];
    const r = null;
    addCard({
      id: slugCode(code),
      code,
      name: fixText(p.name || p.oopName || ""),
      level: PLX_LEVEL(p.level),
      form: latest.form || clean(p.years?.[0]?.form),
      term: TERM_TEXT(latest.term || p.years?.[0]?.term),
      qualification: latest.qualification || "",
      profile: "",
      variant: p.variant || "",
      variantTitle: "",
      planKey: key,
      svedenIndex: null,
      source: "plx",
      nameHint: p.name,
    });
    void r;
  }
}

// 3) Пульмонология 31.08.45: есть в sveden.eduOp, нет в eduAccred
if (!svByCode.has("31.08.45") && opByCode.has("31.08.45")) {
  const op = opByCode.get("31.08.45");
  addCard({
    id: "31-08-45",
    code: "31.08.45",
    name: fixText(txt(op.eduName) || "Пульмонология"),
    level: fixText(txt(op.eduLevel)),
    form: fixText(txt(op.eduForm)),
    term: "2 года",
    qualification: "",
    profile: fixText(txt(op.eduProf)),
    variant: "",
    variantTitle: "",
    planKey: null,
    svedenIndex: null,
    source: "eduOp",
  });
}

// ── проверки ────────────────────────────────────────────────────────────────
const unused = validRows.filter((r) => !usedRows.has(r.idx));
const noPlan = cards.filter((c) => !c.planKey);
const plxKeysUsed = new Set(cards.map((c) => c.planKey).filter(Boolean));
const orphanPlans = Object.keys(plans).filter((k) => !plxKeysUsed.has(k));
console.log("sveden строк (валидных):", validRows.length);
console.log("PLX вариантов:", plxPrograms.length, "| планов:", Object.keys(plans).length);
console.log("карточек:", cards.length, "| с планом:", cards.length - noPlan.length, "| без плана:", noPlan.length);
if (unused.length) console.log("НЕ ИСПОЛЬЗОВАНЫ строки sveden:", unused.map((r) => `${r.code} ${r.name}`));
if (orphanPlans.length) console.log("ПЛАНЫ БЕЗ КАРТОЧКИ:", orphanPlans);
const missingPlanCards = cards
  .filter((c) => c.planKey && !plans[c.planKey])
  .map((c) => c.id);
if (missingPlanCards.length) console.log("КАРТОЧКИ С НЕСУЩЕСТВУЮЩИМ ПЛАНОМ:", missingPlanCards);
if (unused.length || orphanPlans.length || missingPlanCards.length) {
  console.error("ЕСТЬ РАСХОЖДЕНИЯ — проверьте вывод выше");
}

const outData = {
  generated: new Date().toISOString().slice(0, 10),
  source: "orgmu-up/разбор",
  cards,
  plans,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(outData), "utf8");
console.log("записано:", path.relative(ROOT, OUT), (fs.statSync(OUT).size / 1024).toFixed(0) + " КБ");
