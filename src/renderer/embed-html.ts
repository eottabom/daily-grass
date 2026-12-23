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
