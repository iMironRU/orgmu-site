// Типы учебных планов (чистые, без node:fs) — для клиентских компонентов.
export type PlanSemester = { n: number; hours: number };
export type PlanTotals = { lecture: number; practice: number; lab: number; srs: number; control: number };

export type PlanSubject = {
  code: string;
  name: string;
  credits: number | null;
  hours: number | null;
  department: string;
  semesters: PlanSemester[];
  totals: PlanTotals;
};

export type PlanBlock = {
  code: string;
  name: string;
  subjects: PlanSubject[];
};

export type PlanYear = {
  year: number;
  komplekt: string;
  form: string;
  term: string;
  qualification: string;
  credits: number | null;
  hours: number | null;
  subjectsCount: number;
  departmentsCount: number;
  blocks: PlanBlock[];
};

export type DeptTeachingSubject = { name: string; years: number[] };
export type DeptTeachingProgram = {
  id: string;
  code: string;
  name: string;
  years: number[];
  subjects: DeptTeachingSubject[];
};

// Представление для клиентской таблицы: ссылки на кафедры уже разрешены в id/имя.
export type PlanDeptLink = { id: string; name: string };
export type PlanSubjectView = {
  code: string;
  name: string;
  credits: string;
  hours: string;
  detail: string;
  semesters: string;
  deptLinks: PlanDeptLink[];
  deptText: string;
};
export type PlanBlockView = { code: string; name: string; subjects: PlanSubjectView[] };
export type PlanYearView = {
  year: number;
  form: string;
  qualification: string;
  credits: string;
  hours: string;
  subjectsCount: number;
  departmentsCount: number;
  blocks: PlanBlockView[];
};

// Справочная карточка дисциплины из справочника РПД (medvuz-classifier, аналоги).
export type DisciplineInfoView = {
  slug: string;
  name: string;
  medvuzName: string;
  section: string;
  group: string;
  rpdCount: number;
  vuzCount: number;
  hours: string | null;
  topics: string[];
  competencies: string[];
};

// Нормализация названия дисциплины — должна совпадать с build_discipline_info.py.
export function normSubjectName(s: string): string {
  return (s || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[«»"]/g, " ")
    .replace(/\(.*?\)/g, " ")
    .replace(/\bдисциплины по выбору.*/g, "")
    .replace(/[^а-яa-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
