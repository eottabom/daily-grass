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
import { renderTwoRowYearSvg, renderWidgetSvg } from "./renderer/svg-renderer.js";
import { renderSvgToPng } from "./renderer/png-renderer.js";
import { generateAutoSlotRedirects, generateEmbedHtml } from "./renderer/embed-html.js";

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

  // 52-week horizontal scrollable widget
  const scrollRendered = renderWidgetSvg(aggregated, config, store.earliestVerifiedDate, {
    weeks: 52,
  });
  const scrollPngBuffer = renderSvgToPng(
    scrollRendered.svg,
    scrollRendered.width,
    config.renderScale || 2,
  );
  const baseUrl = config.pagesBaseUrl.replace(/\/+$/, "");
  const scrollEmbedHtml = `<div style="width:${config.outputWidth}px;overflow-x:auto;-webkit-overflow-scrolling:touch"><a href="${config.blogUrl}" target="_blank" rel="noopener"><img src="${baseUrl}/widget-scroll.png" width="${scrollRendered.width}" height="${scrollRendered.height}" alt="${config.title} 1년 가로 잔디 위젯" style="border:0;display:block;max-width:none"></a></div>`;

  // 2-row full-year (52w = 26w + 26w) compact 170px widget without scrollbars
  const twoRowRendered = renderTwoRowYearSvg(aggregated, config, store.earliestVerifiedDate);
  const twoRowPngBuffer = renderSvgToPng(
    twoRowRendered.svg,
    twoRowRendered.width,
    config.renderScale || 2,
  );
  const twoRowEmbed = generateEmbedHtml(
    twoRowRendered,
    config,
    `${baseUrl}/widget-2row.png`,
    "dg2",
  );

  // Fixed-slot auto-redirect HTML (1-time Naver widget paste, targets update automatically)
  const autoSlots = generateAutoSlotRedirects(rendered, config);
  for (const sf of autoSlots.slotFiles) {
    writeAtomic(path.join(outDir, sf.filename), sf.html);
  }
  writeAtomic(path.join(outDir, "embed-auto.html"), `${autoSlots.embedHtml}\n`);

  writeAtomic(path.join(outDir, "widget.svg"), rendered.svg);
  writeAtomic(path.join(outDir, "widget.png"), pngBuffer);
  writeAtomic(path.join(outDir, "widget-scroll.svg"), scrollRendered.svg);
  writeAtomic(path.join(outDir, "widget-scroll.png"), scrollPngBuffer);
  writeAtomic(path.join(outDir, "widget-2row.svg"), twoRowRendered.svg);
  writeAtomic(path.join(outDir, "widget-2row.png"), twoRowPngBuffer);
  writeAtomic(path.join(outDir, "embed.html"), `${embed.imageMapHtml}\n`);
  writeAtomic(path.join(outDir, "embed-fallback.html"), `${embed.fallbackHtml}\n`);
  writeAtomic(path.join(outDir, "embed-scroll.html"), `${scrollEmbedHtml}\n`);
  writeAtomic(path.join(outDir, "embed-2row.html"), `${twoRowEmbed.imageMapHtml}\n`);

  const scrollFullMap = generateEmbedHtml(
    scrollRendered,
    { ...config, maxEmbedHtmlBytes: 20000 },
    `${baseUrl}/widget-scroll.png`,
    "dg-year",
  );
  const twoRowAutoHtml = `<a href="${baseUrl}/" target="_blank" rel="noopener" title="${config.title} 전체 보기"><img src="${baseUrl}/widget-2row.png" width="${twoRowRendered.width}" height="${twoRowRendered.height}" alt="${config.title}" style="border:0;display:block"></a>`;
  const twelveWeekAutoHtml = `<a href="${baseUrl}/" target="_blank" rel="noopener" title="${config.title} 전체 보기"><img src="${baseUrl}/widget.png" width="${rendered.width}" height="${rendered.height}" alt="${config.title}" style="border:0;display:block"></a>`;

  const adsenseId = (process.env.ADSENSE_CLIENT_ID ?? "").trim();
  const adsenseTag = /^ca-pub-\d+$/.test(adsenseId)
    ? `\n  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseId}" crossorigin="anonymous"></script>`
    : "";

  const previewHtml = `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${config.title} — Daily Grass</title>${adsenseTag}
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', sans-serif; background: #f6f4ef; color: #2f3430; padding: 32px; max-width: 720px; margin: 0 auto; }
    .card { background: #fff; border: 1px solid #e5e0d8; border-radius: 12px; padding: 20px; margin-bottom: 20px; overflow-x: auto; }
    pre { background: #f3f1ec; padding: 12px; border-radius: 8px; overflow-x: auto; font-size: 12px; white-space: pre-wrap; word-break: break-all; }
  </style>
</head>
<body>
  <h1>🌱 ${config.title}</h1>
  <div class="card">
    <h2>1년(52주) 전체 기록 (날짜별 글 제목 툴팁 · 클릭 이동)</h2>
    ${scrollFullMap.imageMapHtml}
    <p><small>마지막 갱신: ${store.lastSuccessAt ?? "N/A"} | 전체 활동일 ${aggregated.totalActiveDays}일 | 발행 ${aggregated.totalPublishedPosts}건</small></p>
  </div>
  <div class="card">
    <h2>네이버 블로그 위젯 퍼가기 코드 (완전 자동 추천)</h2>
    <h3>A. 최근 12주 기본형 (170px · 클릭 시 이 페이지로 이동)</h3>
    ${twelveWeekAutoHtml}
    <pre>${twelveWeekAutoHtml.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</pre>
    <h3>B. 1년 2단 가로형 (170px · 클릭 시 이 페이지로 이동)</h3>
    ${twoRowAutoHtml}
    <pre>${twoRowAutoHtml.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</pre>
  </div>
</body>
</html>
`;
  writeAtomic(path.join(outDir, "index.html"), previewHtml);

  console.log(
    `[render] Generated widget.png (${pngBuffer.length}B), widget-scroll.png (${scrollPngBuffer.length}B, ${scrollRendered.width}px), embed-scroll.html in ${outDir}`,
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
