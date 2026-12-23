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
): EmbedHtmlOutput {
  const baseUrl = config.pagesBaseUrl.replace(/\/+$/, "");
  const imgSrc = imageUrl ?? `${baseUrl}/widget.png`;
  const alt = escapeAttr(`${config.title} 잔디 위젯`);
  const mapName = "daily-grass-map";

  const areas: string[] = [];
  for (const cell of render.cells) {
    if (!isAllowedHttpsLink(cell.link, config.allowedLinkHosts)) continue;
    const x1 = Math.round(cell.x);
    const y1 = Math.round(cell.y);
    const x2 = Math.round(cell.x + cell.width);
    const y2 = Math.round(cell.y + cell.height);
    areas.push(
      `<area shape="rect" coords="${x1},${y1},${x2},${y2}" href="${escapeAttr(cell.link!)}" target="_blank" rel="noopener" alt="${escapeAttr(cell.label)}">`,
    );
  }

  const imageMapHtml =
    `<img src="${escapeAttr(imgSrc)}" width="${render.width}" height="${render.height}" usemap="#${mapName}" alt="${alt}" style="border:0;display:block">` +
    `<map name="${mapName}">${areas.join("")}</map>`;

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
