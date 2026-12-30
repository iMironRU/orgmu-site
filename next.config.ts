import type { NextConfig } from "next";

// Идентификатор сборки — постоянный. Next зашивает его в RSC-payload каждой
// страницы; при меняющемся id любая пересборка кода меняла все 27+ тыс. файлов
// (~630 МБ), а выкладка на сервер вуза упирается в ~1.2 Мбит/с. При постоянном
// id на сервер уходят только реально изменившиеся страницы (у чанков свои
// content-хеши). Метка версии для подвала живёт отдельно, в public/build.json
// (scripts/build-stamp.mjs).
function staticBuildId(): string {
  return "orgmu";
}

// basePath задаётся в GitHub Actions (NEXT_PUBLIC_BASE_PATH=/orgmu-site),
// локально пусто — сайт работает по http://localhost:3000.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  // Статический экспорт в out/ — то, что раздаёт GitHub Pages.
  output: "export",
  basePath,
  assetPrefix: basePath || undefined,
  generateBuildId: async () => staticBuildId(),
  // На Pages нет сервера оптимизации картинок.
  images: { unoptimized: true },
  // Каждый маршрут выгружается как каталог с index.html.
  trailingSlash: true,
};

export default nextConfig;
