import { XMLParser } from "fast-xml-parser";
import type { RssItem } from "../types.js";

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  trimValues: true,
  parseTagValue: false,
  cdataPropName: "__cdata",
});

function extractText(val: unknown): string {
  if (val == null) return "";
  if (typeof val === "string") return val;
  if (typeof val === "number") return String(val);
  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    if ("__cdata" in obj) return extractText(obj.__cdata);
    if ("#text" in obj) return extractText(obj["#text"]);
  }
  return "";
}

export function normalizeNaverLink(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  try {
    const u = new URL(trimmed);
    u.searchParams.delete("fromRss");
    u.searchParams.delete("trackingCode");
    return u.toString();
  } catch {
    return trimmed;
  }
}

export function parseNaverRssXml(xml: string): RssItem[] {
  const parsed = xmlParser.parse(xml) as {
    rss?: { channel?: { item?: unknown } };
  };
  const rawItems = parsed?.rss?.channel?.item;
  if (!rawItems) return [];

  const list = Array.isArray(rawItems) ? rawItems : [rawItems];
  const items: RssItem[] = [];

  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const rawLink = extractText(obj.link);
    const rawGuid = extractText(obj.guid) || rawLink;
    const title = extractText(obj.title).trim();
    const pubDate = extractText(obj.pubDate);
    const category = extractText(obj.category);
    const description = extractText(obj.description);

    if (!rawGuid || !pubDate) continue;
    items.push({
      guid: normalizeNaverLink(rawGuid),
      link: normalizeNaverLink(rawLink || rawGuid),
      ...(title ? { title } : {}),
      pubDate,
      category,
      description,
    });
  }

  return items;
}

export async function fetchNaverRss(blogId: string, timeoutMs = 15000): Promise<RssItem[]> {
  const url = `https://rss.blog.naver.com/${encodeURIComponent(blogId)}.xml`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "daily-grass/0.1 (+https://github.com/eottabom/daily-grass)",
        Accept: "application/rss+xml, application/xml, text/xml",
      },
    });
    if (!res.ok) {
      throw new Error(`RSS fetch failed: HTTP ${res.status} for ${url}`);
    }
    const xml = await res.text();
    return parseNaverRssXml(xml);
  } finally {
    clearTimeout(timer);
  }
}
