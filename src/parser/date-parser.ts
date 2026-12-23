import type { ActivityExtraction, ActivityTypeConfig } from "../types.js";

export function normalizeCategory(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

export function findMatchingActivityType(
  rawCategory: string,
  activityTypes: ActivityTypeConfig[],
): ActivityTypeConfig | null {
  const normalized = normalizeCategory(rawCategory);
  if (!normalized) return null;

  for (const act of activityTypes) {
    if (!act.enabled) continue;
    for (const candidate of act.categories) {
      if (normalizeCategory(candidate) === normalized) {
        return act;
      }
    }
  }
  return null;
}

export function formatDateYmd(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

export function toTimezoneDateYmd(dateInput: string | Date, timeZone = "Asia/Seoul"): {
  ymd: string;
  iso: string;
} {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid date: ${String(dateInput)}`);
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return {
    ymd: `${year}-${month}-${day}`,
    iso: d.toISOString(),
  };
}

function stripHtml(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

interface ParsedToken {
  year: number | null;
  month: number;
  day: number;
}

function parseSingleDateToken(segment: string): ParsedToken | null {
  const cleaned = segment.trim();
  // ISO: 2026-12-15 or 2026.12.15 or 2026/12/15
  const isoMatch = cleaned.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?!\d)/);
  if (isoMatch) {
    return {
      year: Number(isoMatch[1]),
      month: Number(isoMatch[2]),
      day: Number(isoMatch[3]),
    };
  }
  // Korean full: 2026년 12월 13일
  const koFull = cleaned.match(/^(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (koFull) {
    return {
      year: Number(koFull[1]),
      month: Number(koFull[2]),
      day: Number(koFull[3]),
    };
  }
  // Korean month/day without year: 10월 4일
  const koMd = cleaned.match(/^(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (koMd) {
    return {
      year: null,
      month: Number(koMd[1]),
      day: Number(koMd[2]),
    };
  }
  return null;
}

function expandRange(startYmd: string, endYmd: string): string[] | null {
  const start = new Date(`${startYmd}T00:00:00Z`);
  const end = new Date(`${endYmd}T00:00:00Z`);
  if (end.getTime() < start.getTime()) return null;
  const diffDays = Math.round((end.getTime() - start.getTime()) / 86400000);
  if (diffDays > 60) return null; // guard against unreasonable spans
  const result: string[] = [];
  for (let i = 0; i <= diffDays; i++) {
    const cur = new Date(start.getTime() + i * 86400000);
    const ymd = formatDateYmd(cur.getUTCFullYear(), cur.getUTCMonth() + 1, cur.getUTCDate());
    if (ymd) result.push(ymd);
  }
  return result;
}

export interface ParseDateValueResult {
  dates: string[];
  error?: string;
}

/**
 * Parses a date expression extracted after a date label (e.g. `방문일: ...`, `여행일: ...`).
 * Supports:
 * - Single date: `2026년 12월 13일 (1일차)`, `2026-12-15`
 * - Comma-separated multiple dates: `2026년 10월 3일, 10월 4일 (1박 2일)`, `2026년 5월 2일, 5월 3일 새벽`
 * - Explicit range: `2026년 4월 30일 ~ 5월 3일`, `2026-04-30 ~ 2026-05-03`
 * Rejects ambiguous year-end/year-start boundaries and future dates (> referenceDateYmd).
 */
export function parseDateExpression(
  rawValue: string,
  referenceDateYmd: string,
): ParseDateValueResult {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { dates: [], error: "Empty date expression" };
  }

  // Stop before trailing parenthetical/noise only after parsing tokens;
  // Split by comma for multiple dates
  const parts = trimmed.split(",").map((s) => s.trim()).filter(Boolean);
  const dates: string[] = [];
  let lastYear: number | null = null;
  let lastMonth: number | null = null;

  for (const part of parts) {
    // Check explicit range with ~ or - (when separated by spaces or Korean일)
    const rangeMatch = part.match(/^(.+?)\s*[~～]\s*(.+)$/);
    if (rangeMatch) {
      const startTok = parseSingleDateToken(rangeMatch[1]);
      const endTok = parseSingleDateToken(rangeMatch[2]);
      if (!startTok || !endTok) {
        return { dates: [], error: `Unparseable date range: "${part}"` };
      }
      const startYear: number | null = startTok.year ?? lastYear;
      if (startYear == null) {
        return { dates: [], error: `Missing year in range start: "${part}"` };
      }
      let endYear: number;
      if (endTok.year == null) {
        // Ambiguous year-end/year-start boundary (e.g. Dec -> Jan without explicit year)
        if (endTok.month < startTok.month) {
          return {
            dates: [],
            error: `Ambiguous year boundary in range: "${part}"`,
          };
        }
        endYear = startYear;
      } else {
        endYear = endTok.year;
      }
      const startYmd = formatDateYmd(startYear, startTok.month, startTok.day);
      const endYmd = formatDateYmd(endYear, endTok.month, endTok.day);
      if (!startYmd || !endYmd) {
        return { dates: [], error: `Invalid calendar date in range: "${part}"` };
      }
      const expanded = expandRange(startYmd, endYmd);
      if (!expanded) {
        return { dates: [], error: `Invalid range order/span: "${part}"` };
      }
      for (const ymd of expanded) {
        if (ymd > referenceDateYmd) {
          return { dates: [], error: `Future date rejected: ${ymd}` };
        }
        dates.push(ymd);
      }
      lastYear = endYear;
      lastMonth = endTok.month;
      continue;
    }

    const tok = parseSingleDateToken(part);
    if (!tok) {
      // Ignore trailing non-date clause after valid dates were already parsed
      if (dates.length > 0) break;
      return { dates: [], error: `Unparseable date token: "${part}"` };
    }
    let year = tok.year;
    if (year == null) {
      if (lastYear == null) {
        return { dates: [], error: `Missing year in date: "${part}"` };
      }
      if (lastMonth != null && tok.month < lastMonth) {
        return {
          dates: [],
          error: `Ambiguous year boundary in comma list: "${part}"`,
        };
      }
      year = lastYear;
    }
    const ymd = formatDateYmd(year, tok.month, tok.day);
    if (!ymd) {
      return { dates: [], error: `Invalid calendar date: "${part}"` };
    }
    if (ymd > referenceDateYmd) {
      return { dates: [], error: `Future date rejected: ${ymd}` };
    }
    dates.push(ymd);
    lastYear = year;
    lastMonth = tok.month;
  }

  const unique = Array.from(new Set(dates)).sort();
  if (unique.length === 0) {
    return { dates: [], error: `No valid dates found in: "${rawValue}"` };
  }
  return { dates: unique };
}

/**
 * Extracts activity dates from an RSS item's description using configured dateLabels.
 */
export function extractActivityFromDescription(
  description: string,
  activityType: ActivityTypeConfig,
  referenceDateYmd: string,
): ActivityExtraction {
  const plain = stripHtml(description);
  const escapedLabels = activityType.dateLabels
    .map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");

  if (!escapedLabels) {
    return { activityId: activityType.id, dates: [], status: "missing" };
  }

  // Match `여행일: ...` or `방문일 : ...` up to newline or next memo field/delimiter
  const regex = new RegExp(
    `(?:^|[\\s\\[\\(•·|/])(${escapedLabels})\\s*[:：]\\s*([^\\n\\r|]+)`,
    "m",
  );
  const match = plain.match(regex);
  if (!match) {
    return {
      activityId: activityType.id,
      dates: [],
      status: "missing",
      warning: `No matching date label (${activityType.dateLabels.join("/")}) found`,
    };
  }

  // Trim at next Korean label like `위치:`, `장소:`, `숙소:`, `한줄평:` if on same line
  let candidate = match[2].trim();
  const nextFieldIdx = candidate.search(
    /\s+(?:위치|장소|숙소|동행|메뉴|가격|한줄평|주소|영업시간|메모|기록일|방문일|여행일|구매일)\s*[:：]/,
  );
  if (nextFieldIdx !== -1) {
    candidate = candidate.slice(0, nextFieldIdx).trim();
  }

  const parsed = parseDateExpression(candidate, referenceDateYmd);
  if (parsed.error) {
    return {
      activityId: activityType.id,
      dates: [],
      status: "error",
      warning: parsed.error,
    };
  }

  return {
    activityId: activityType.id,
    dates: parsed.dates,
    status: "ok",
  };
}
