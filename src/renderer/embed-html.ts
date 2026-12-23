import type { RenderResult, WidgetConfig } from "../types.js";
import { isAllowedHttpsLink } from "../aggregator/aggregate.js";

function escapeAttr(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export interface EmbedHtmlOutput {
  imageMapHtml: string;
  imageMapBytes: number;
  withinLimit: boolean;
  fallbackHtml: string;
  recommendedHtml: string;
  linkedCellCount: number;
}

export function generateEmbedHtml(
  render: RenderResult,
  config: WidgetConfig,
  imageUrl?: string,
  mapName = "dg",
): EmbedHtmlOutput {
  const baseUrl = config.pagesBaseUrl.replace(/\/+$/, "");
  const imgSrc = imageUrl ?? `${baseUrl}/widget.png`;
  const alt = escapeAttr(`${config.title}`);

  const prefix =
    `<img src="${escapeAttr(imgSrc)}" width="${render.width}" height="${render.height}" usemap="#${mapName}" alt="${alt}" style="border:0;display:block">` +
    `<map name="${mapName}">`;
  const suffix = `</map>`;
  const baseBytes = Buffer.byteLength(prefix + suffix, "utf-8");

  // Prioritize most recent dates first so code stays within maxEmbedHtmlBytes
  const sortedCells = [...render.cells]
    .filter((c) => isAllowedHttpsLink(c.link, config.allowedLinkHosts))
    .sort((a, b) => b.date.localeCompare(a.date));

  const areas: string[] = [];
  let currentBytes = baseBytes;

  for (const cell of sortedCells) {
    const x1 = Math.round(cell.x);
    const y1 = Math.round(cell.y);
    const x2 = Math.round(cell.x + cell.width);
    const y2 = Math.round(cell.y + cell.height);
    // Compact tooltip: "12/15 글제목..." (truncated to keep under 2,000 bytes)
    const shortDate = `${Number(cell.date.slice(5, 7))}/${Number(cell.date.slice(8, 10))}`;
    const rawBody = cell.label.replace(/^\d{4}-\d{2}-\d{2}\s*/, "").trim();
    const compactBody = rawBody.length > 14 ? `${rawBody.slice(0, 14)}..` : rawBody;
    const shortTitle = `${shortDate} ${compactBody}`;
    const areaTag = `<area coords="${x1},${y1},${x2},${y2}" href="${escapeAttr(cell.link!)}" target="_blank" title="${escapeAttr(shortTitle)}">`;
    const areaBytes = Buffer.byteLength(areaTag, "utf-8");
    if (currentBytes + areaBytes > config.maxEmbedHtmlBytes) {
      break;
    }
    areas.push(areaTag);
    currentBytes += areaBytes;
  }

  const imageMapHtml = `${prefix}${areas.join("")}${suffix}`;
  const fallbackHtml = `<a href="${escapeAttr(config.blogUrl)}" target="_blank" rel="noopener"><img src="${escapeAttr(imgSrc)}" width="${render.width}" height="${render.height}" alt="${alt}" style="border:0;display:block"></a>`;

  const imageMapBytes = Buffer.byteLength(imageMapHtml, "utf-8");
  const withinLimit = areas.length > 0 && imageMapBytes <= config.maxEmbedHtmlBytes;

  return {
    imageMapHtml,
    imageMapBytes,
    withinLimit,
    fallbackHtml,
    recommendedHtml: withinLimit ? imageMapHtml : fallbackHtml,
    linkedCellCount: areas.length,
  };
}

export interface SlotRedirectOutput {
  embedHtml: string;
  embedBytes: number;
  slotFiles: Array<{ filename: string; html: string; targetUrl: string }>;
}

/**
 * Generates permanent fixed-slot <map><area> HTML (<= maxEmbedHtmlBytes) pointing to
 * static redirect pages (`d/0.html` .. `d/N.html`) that auto-update on every build.
 */
export function generateAutoSlotRedirects(
  render: RenderResult,
  config: WidgetConfig,
  imageUrl?: string,
  mapName = "dga",
): SlotRedirectOutput {
  const baseUrl = config.pagesBaseUrl.replace(/\/+$/, "");
  const imgSrc = imageUrl ?? `${baseUrl}/widget.png`;
  const alt = escapeAttr(config.title);
  const weeks = config.period.weeks ?? 12;
  const padX = 10;
  const gap = 2;
  const cellSize = Math.floor(((config.outputWidth || 170) - padX * 2 - gap * (weeks - 1)) / weeks);
  const gridWidth = weeks * cellSize + (weeks - 1) * gap;
  const gridOffsetX = Math.floor(((config.outputWidth || 170) - gridWidth) / 2);
  const gridTopY = 55;

  // Map rendered cell (x,y) -> validated link
  const linkByCoord = new Map<string, string>();
  for (const c of render.cells) {
    if (isAllowedHttpsLink(c.link, config.allowedLinkHosts)) {
      linkByCoord.set(`${Math.round(c.x)},${Math.round(c.y)}`, c.link!);
    }
  }

  const prefix =
    `<img src="${escapeAttr(imgSrc)}" width="${render.width}" height="${render.height}" usemap="#${mapName}" alt="${alt}" style="border:0;display:block">` +
    `<map name="${mapName}">`;
  const defaultArea = `<area shape="default" href="${escapeAttr(`${baseUrl}/`)}" target="_blank">`;
  const suffix = `${defaultArea}</map>`;
  let currentBytes = Buffer.byteLength(prefix + suffix, "utf-8");

  const areas: string[] = [];
  const slotFiles: Array<{ filename: string; html: string; targetUrl: string }> = [];

  // Iterate fixed grid slots from rightmost column backwards (most recent weeks first)
  let slotIdx = 0;
  outer: for (let w = weeks - 1; w >= 0; w--) {
    for (let d = 6; d >= 0; d--) {
      const x1 = gridOffsetX + w * (cellSize + gap);
      const y1 = gridTopY + d * (cellSize + gap);
      const x2 = x1 + cellSize;
      const y2 = y1 + cellSize;
      const slotUrl = `${baseUrl}/d/${slotIdx}`;
      const areaTag = `<area coords="${x1},${y1},${x2},${y2}" href="${escapeAttr(slotUrl)}" target="_blank">`;
      const areaBytes = Buffer.byteLength(areaTag, "utf-8");
      if (currentBytes + areaBytes > config.maxEmbedHtmlBytes) {
        break outer;
      }

      const targetUrl = linkByCoord.get(`${x1},${y1}`) ?? `${baseUrl}/`;
      const safeTarget = escapeAttr(targetUrl);
      const redirectHtml = `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${safeTarget}"><script>location.replace(${JSON.stringify(targetUrl)})</script>`;

      areas.push(areaTag);
      slotFiles.push({ filename: `d/${slotIdx}/index.html`, html: redirectHtml, targetUrl });
      currentBytes += areaBytes;
      slotIdx++;
    }
  }

  const embedHtml = `${prefix}${areas.join("")}${suffix}`;
  return {
    embedHtml,
    embedBytes: Buffer.byteLength(embedHtml, "utf-8"),
    slotFiles,
  };
}
