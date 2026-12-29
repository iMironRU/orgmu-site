#!/usr/bin/env node
/**
 * Забирает Inter и Roboto Condensed с Google Fonts в репозиторий и генерирует
 * src/app/fonts.css.
 *
 * Зачем не next/font/google
 * ------------------------
 * next/font/google скачивает CSS и файлы шрифтов с fonts.googleapis.com прямо
 * во время сборки. Google периодически отвечает ссылками без расширения
 * (https://fonts.gstatic.com/l/font?kit=...) — лоадер Next ждёт .woff2 и падает
 * с `TypeError: Cannot read properties of null (reading '1')` в loader.js.
 * Upstream: vercel/next.js#99114, исправление — PR #99132 (в 16.2.10 его нет).
 * Из-за этого сборка в CI краснела через раз, а вместе с ней встал деплой
 * новостей.
 *
 * Теперь шрифты лежат в src/app/fonts/ и подключаются обычными @font-face
 * (с теми же сабсетами и unicode-range, что отдаёт Google). Сборка в сеть не
 * ходит — как и всё остальное в проекте.
 *
 *   node scripts/fonts/fetch-fonts.mjs
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const FONTS_DIR = path.join(ROOT, "src", "app", "fonts");
const CSS_OUT = path.join(ROOT, "src", "app", "fonts.css");

// Современный User-Agent: без него Google отдаёт woff (v1 API) вместо woff2.
const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

// Те же шрифты и начертания, что стояли в layout.tsx до перехода.
const FAMILIES = [
  { slug: "inter", name: "Inter", query: "Inter:wght@400;700" },
  { slug: "roboto-condensed", name: "Roboto Condensed", query: "Roboto+Condensed:wght@400;500;700" },
];

const url = (query) => `https://fonts.googleapis.com/css2?family=${query}&display=swap`;

async function get(u, as) {
  const res = await fetch(u, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${u}`);
  return as === "buffer" ? Buffer.from(await res.arrayBuffer()) : res.text();
}

/** Разбирает ответ css2 на блоки @font-face: сабсет из комментария над блоком. */
function parseCss(css) {
  const faces = [];
  const re = /\/\*\s*([a-z-]+)\s*\*\/\s*@font-face\s*\{([^}]+)\}/g;
  let m;
  while ((m = re.exec(css))) {
    const [, subset, body] = m;
    const pick = (prop) => (new RegExp(`${prop}:\\s*([^;]+);`).exec(body) || [])[1]?.trim();
    faces.push({
      subset,
      family: pick("font-family").replace(/^['"]|['"]$/g, ""),
      weight: pick("font-weight"),
      style: pick("font-style"),
      display: pick("font-display"),
      src: /url\(([^)]+)\)/.exec(body)[1],
      range: pick("unicode-range"),
    });
  }
  return faces;
}

fs.mkdirSync(FONTS_DIR, { recursive: true });
// Прежние файлы могли остаться от прошлой версии скрипта — сносим, чтобы не копить хвосты.
for (const f of fs.readdirSync(FONTS_DIR)) fs.rmSync(path.join(FONTS_DIR, f));

const blocks = [];
const seen = new Map(); // исходный url → имя локального файла

for (const fam of FAMILIES) {
  const css = await get(url(fam.query));
  for (const face of parseCss(css)) {
    let file = seen.get(face.src);
    if (!file) {
      const base = `${fam.slug}-${face.subset}`;
      file = `${base}.woff2`;
      // Один и тот же файл (variable font) может идти под несколькими весами —
      // тогда имя без веса, а если файлы различаются — с весом.
      const clash = [...seen.values()].includes(file);
      if (clash) file = `${base}-${face.weight}.woff2`;
      seen.set(face.src, file);
      fs.writeFileSync(path.join(FONTS_DIR, file), await get(face.src, "buffer"));
    }
    blocks.push({ ...face, file });
  }
}

const cssOut = `/* Файл сгенерирован: node scripts/fonts/fetch-fonts.mjs — вручную не править.
   Inter и Roboto Condensed (Google Fonts, лицензия OFL) лежат рядом, в
   src/app/fonts/. Почему не next/font/google — см. шапку scripts/fonts/fetch-fonts.mjs. */
${blocks
  .map(
    (b) => `/* ${b.subset} */
@font-face {
  font-family: "${b.family}";
  font-style: ${b.style};
  font-weight: ${b.weight};
  font-display: ${b.display};
  src: url("./fonts/${b.file}") format("woff2");
  unicode-range: ${b.range};
}`,
  )
  .join("\n")}

:root {
  --font-inter: "Inter";
  --font-rc: "Roboto Condensed";
}
`;

fs.writeFileSync(CSS_OUT, cssOut);
console.log(`fonts: ${blocks.length} @font-face, файлов: ${seen.size} → src/app/fonts/`);
