// Типы демо-РПД (чистые, для клиентского компонента).
export type RpdTerm = {
  n: number;
  lecture: number;
  practice: number;
  lab: number;
  srs: number;
  control: number;
};

export type RpdTotals = {
  lecture?: number;
  practice?: number;
  lab?: number;
  srs?: number;
  control?: number;
  other?: number;
};

export type RpdSemester = { n: number; hours: number };

export type RpdContext = {
  key: string;
  programId: string;
  programName: string;
  code: string;
  year: number;
  form: string;
  credits: number | null;
  hours: number | null;
  totals: RpdTotals;
  semesters: RpdSemester[];
  terms?: RpdTerm[];
  subjectCode?: string;
  blockCode?: string;
  blockName?: string;
  variantTitle?: string;
};

export type RpdSection = { name: string; topics: string[] };

export type RpdKind = "discipline" | "practice" | "gia" | "elective";

export type RpdTopicsSource = {
  type: "analog" | "none";
  vuz?: string;
  year?: string | number;
  sourcesCount?: number;
};

export type RpdDiscipline = {
  slug: string;
  name: string;
  section: string;
  group: string;
  kind: RpdKind;
  competencies: string[];
  hasThematicPlan: boolean;
  noTopicsReason?: "practice" | "gia" | "no_analog" | null;
  topicsCount: number;
  sectionsCount: number;
  defaultContextKey?: string;
  topicsSource?: RpdTopicsSource;
  sections: RpdSection[];
  contexts: RpdContext[];
};
