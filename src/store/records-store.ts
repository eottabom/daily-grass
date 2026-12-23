import fs from "node:fs";
import path from "node:path";
import type { RecordsStoreFile, RssItem, StoredRecord, WidgetConfig } from "../types.js";
import {
  extractActivityFromDescription,
  findMatchingActivityType,
  toTimezoneDateYmd,
} from "../parser/date-parser.js";

export function createEmptyStore(blogId: string): RecordsStoreFile {
  return {
    version: 1,
    blogId,
    lastSuccessAt: null,
    earliestVerifiedDate: null,
    records: {},
  };
}

export function loadRecordsStore(storePath: string, blogId: string): RecordsStoreFile {
  if (!fs.existsSync(storePath)) {
    return createEmptyStore(blogId);
  }
  const raw = fs.readFileSync(storePath, "utf-8");
  const parsed = JSON.parse(raw) as RecordsStoreFile;
  if (!parsed || typeof parsed !== "object" || !parsed.records) {
    return createEmptyStore(blogId);
  }
  return parsed;
}

export function saveRecordsStoreAtomic(storePath: string, store: RecordsStoreFile): void {
  const dir = path.dirname(storePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${storePath}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(store, null, 2)}\n`, "utf-8");
  fs.renameSync(tmpPath, storePath);
}

export interface MergeResult {
  store: RecordsStoreFile;
  warnings: string[];
}

/**
 * Idempotently merges RSS items into the GUID-keyed store.
 * - Never stores title, body, photos, location, or companions.
 * - On parse error for an existing GUID, preserves previously validated dates and records warning.
 */
export function mergeRssItemsIntoStore(
  existingStore: RecordsStoreFile,
  items: RssItem[],
  config: WidgetConfig,
  referenceDateYmd: string,
  nowIso: string,
): MergeResult {
  const nextRecords: Record<string, StoredRecord> = { ...existingStore.records };
  const warnings: string[] = [];

  for (const item of items) {
    let pubYmd: string;
    let pubIso: string;
    try {
      const converted = toTimezoneDateYmd(item.pubDate, config.timezone);
      pubYmd = converted.ymd;
      pubIso = converted.iso;
    } catch {
      warnings.push(`[${item.guid}] Invalid pubDate: ${item.pubDate}`);
      continue;
    }

    if (pubYmd > referenceDateYmd) {
      warnings.push(`[${item.guid}] Future pubDate skipped: ${pubYmd}`);
      continue;
    }

    const prev = nextRecords[item.guid];
    const activities: Record<string, string[]> = prev ? { ...prev.activities } : {};
    const itemWarnings: string[] = [];

    const matchedType = findMatchingActivityType(item.category, config.activityTypes);
    if (matchedType) {
      const extracted = extractActivityFromDescription(
        item.description,
        matchedType,
        referenceDateYmd,
      );
      if (extracted.status === "ok") {
        activities[matchedType.id] = extracted.dates;
      } else {
        // Preserve previously validated dates on parse failure; do not guess
        if (extracted.warning) {
          const msg = `[${item.guid}] (${matchedType.id}) ${extracted.warning}`;
          itemWarnings.push(msg);
          warnings.push(msg);
        }
      }
    }

    nextRecords[item.guid] = {
      guid: item.guid,
      link: item.link,
      ...(item.title ? { title: item.title } : prev?.title ? { title: prev.title } : {}),
      publishedDate: pubYmd,
      publishedAtIso: pubIso,
      activities,
      ...(itemWarnings.length > 0 ? { warnings: itemWarnings } : {}),
    };
  }

  const allDates: string[] = [];
  for (const rec of Object.values(nextRecords)) {
    allDates.push(rec.publishedDate);
    for (const arr of Object.values(rec.activities)) {
      allDates.push(...arr);
    }
  }
  allDates.sort();

  const earliestVerifiedDate =
    allDates.length > 0
      ? existingStore.earliestVerifiedDate && existingStore.earliestVerifiedDate < allDates[0]
        ? existingStore.earliestVerifiedDate
        : allDates[0]
      : existingStore.earliestVerifiedDate;

  return {
    store: {
      version: 1,
      blogId: config.blogId,
      lastSuccessAt: nowIso,
      earliestVerifiedDate,
      records: nextRecords,
    },
    warnings,
  };
}
