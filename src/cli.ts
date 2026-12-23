import fs from "node:fs";
import path from "node:path";
import { loadConfig, loadOverrides } from "./config.js";
import { fetchNaverRss } from "./adapters/naver-rss.js";
import { toTimezoneDateYmd } from "./parser/date-parser.js";
import {
  loadRecordsStore,
  mergeRssItemsIntoStore,
  saveRecordsStoreAtomic,
} from "./store/records-store.js";
import { aggregateRecords } from "./aggregator/aggregate.js";
import { renderWidgetSvg } from "./renderer/svg-renderer.js";
import { renderSvgToPng } from "./renderer/png-renderer.js";
import { generateEmbedHtml } from "./renderer/embed-html.js";

function writeAtomic(filePath: string, content: string | Buffer): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, filePath);
}

async function runFetch(storePath: string, configPath?: string): Promise<void> {
  const config = loadConfig(configPath);
  const now = new Date();
  const { ymd: referenceDateYmd, iso: nowIso } = toTimezoneDateYmd(now, config.timezone);

  console.log(`[fetch] Fetching RSS for blogId="${config.blogId}" (${referenceDateYmd})...`);
  const items = await fetchNaverRss(config.blogId);
  console.log(`[fetch] Received ${items.length} RSS items.`);

  const existing = loadRecordsStore(storePath, config.blogId);
  const { store, warnings } = mergeRssItemsIntoStore(
    existing,
    items,
    config,
    referenceDateYmd,
    nowIso,
  );
  saveRecordsStoreAtomic(storePath, store);
  console.log(
    `[fetch] Saved ${Object.keys(store.records).length} records to ${storePath}. Warnings: ${warnings.length}`,
  );
  for (const w of warnings) {
    console.warn(`  [warn] ${w}`);
  }
}

function runRender(storePath: string, outDir: string, configPath?: string): void {
  const config = loadConfig(configPath);
  const overrides = loadOverrides();
  const store = loadRecordsStore(storePath, config.blogId);
  const { ymd: referenceDateYmd } = toTimezoneDateYmd(new Date(), config.timezone);

  const aggregated = aggregateRecords(store, config, referenceDateYmd, overrides);
  const rendered = renderWidgetSvg(aggregated, config, store.earliestVerifiedDate);
  const pngBuffer = renderSvgToPng(rendered.svg, rendered.width, config.renderScale || 2);
  const embed = generateEmbedHtml(rendered, config);

  writeAtomic(path.join(outDir, "widget.svg"), rendered.svg);
  writeAtomic(path.join(outDir, "widget.png"), pngBuffer);
  writeAtomic(path.join(outDir, "embed.html"), `${embed.imageMapHtml}\n`);
  writeAtomic(path.join(outDir, "embed-fallback.html"), `${embed.fallbackHtml}\n`);

  const previewHtml = `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${config.title} — Daily Grass</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', sans-serif; background: #f6f4ef; color: #2f3430; padding: 32px; max-width: 680px; margin: 0 auto; }
    .card { background: #fff; border: 1px solid #e5e0d8; border-radius: 12px; padding: 20px; margin-bottom: 20px; }
    pre { background: #f3f1ec; padding: 12px; border-radius: 8px; overflow-x: auto; font-size: 12px; }
  </style>
</head>
<body>
  <h1>🌱 ${config.title}</h1>
  <div class="card">
    <h2>위젯 미리보기 (170px)</h2>
    ${embed.recommendedHtml}
    <p><small>마지막 갱신: ${store.lastSuccessAt ?? "N/A"} · 전체 활동일 ${aggregated.totalActiveDays}일 · 발행 ${aggregated.totalPublishedPosts}건</small></p>
  </div>
  <div class="card">
    <h2>네이버 블로그 위젯 퍼가기 코드 (이미지 맵 · ${embed.imageMapBytes} bytes)</h2>
    <pre>${embed.imageMapHtml.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</pre>
    <h3>단일 링크 폴백 코드</h3>
    <pre>${embed.fallbackHtml.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</pre>
  </div>
</body>
</html>
`;
  writeAtomic(path.join(outDir, "index.html"), previewHtml);

  console.log(
    `[render] Generated widget.png (${pngBuffer.length} bytes), widget.svg, embed.html (${embed.imageMapBytes} bytes, linked=${embed.linkedCellCount}) in ${outDir}`,
  );
}

async function main(): Promise<void> {
  const cmd = process.argv[2] ?? "build";
  const storePath = path.resolve(process.cwd(), "data/records.json");
  const outDir = path.resolve(process.cwd(), "docs");

  if (cmd === "fetch") {
    await runFetch(storePath);
  } else if (cmd === "render") {
    runRender(storePath, outDir);
  } else if (cmd === "build") {
    await runFetch(storePath);
    runRender(storePath, outDir);
  } else {
    console.error(`Unknown command: ${cmd}. Use fetch | render | build.`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("[daily-grass] Error:", err);
  process.exit(1);
});
