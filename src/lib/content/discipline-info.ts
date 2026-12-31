import fs from "node:fs";
import path from "node:path";
import { normSubjectName, type DisciplineInfoView } from "./plans-types";

let cache: Record<string, DisciplineInfoView> | null = null;

function load(): Record<string, DisciplineInfoView> {
  if (cache) return cache;
  const p = path.join(process.cwd(), "content", "programs", "discipline-info.json");
  if (!fs.existsSync(p)) {
    cache = {};
    return cache;
  }
  const data = JSON.parse(fs.readFileSync(p, "utf8")) as { items?: Record<string, DisciplineInfoView> };
  cache = data.items ?? {};
  return cache;
}

export function getDisciplineInfo(name: string): DisciplineInfoView | undefined {
  return load()[normSubjectName(name)];
}

export function getDisciplineInfoMap(names: string[]): Record<string, DisciplineInfoView> {
  const all = load();
  const out: Record<string, DisciplineInfoView> = {};
  for (const n of names) {
    const k = normSubjectName(n);
    if (k && !out[k] && all[k]) out[k] = all[k];
  }
  return out;
}
