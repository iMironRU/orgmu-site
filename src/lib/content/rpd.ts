import fs from "node:fs";
import path from "node:path";
import type { RpdDiscipline } from "./rpd-types";

export * from "./rpd-types";

type RpdFile = { disciplines?: Record<string, RpdDiscipline> };

let cache: Record<string, RpdDiscipline> | null = null;

function load(): Record<string, RpdDiscipline> {
  if (cache) return cache;
  const p = path.join(process.cwd(), "content", "programs", "rpd.json");
  if (!fs.existsSync(p)) {
    cache = {};
    return cache;
  }
  cache = (JSON.parse(fs.readFileSync(p, "utf8")) as RpdFile).disciplines ?? {};
  return cache;
}

export function getRpd(slug: string): RpdDiscipline | undefined {
  return load()[slug];
}

export function getRpdList(): RpdDiscipline[] {
  return Object.values(load()).sort((a, b) => a.name.localeCompare(b.name, "ru"));
}
