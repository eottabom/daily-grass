import type { AggregatedData, CellCoord, RenderResult, WidgetConfig } from "../types.js";
import { formatDateYmd } from "../parser/date-parser.js";

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function addDaysUtc(ymd: string, deltaDays: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return formatDateYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())!;
}

function getDayOfWeekUtc(ymd: string): number {
  return new Date(`${ymd}T00:00:00Z`).getUTCDay(); // 0=Sun..6=Sat
}

function getMonthNumber(ymd: string): number {
  return Number(ymd.slice(5, 7));
}

export function renderWidgetSvg(
  data: AggregatedData,
  config: WidgetConfig,
  earliestVerifiedDate: string | null = null,
  options?: { weeks?: number; width?: number },
): RenderResult {
  const weeks = options?.weeks ?? config.period.weeks ?? 12;
  const padX = 10;
  const padTop = 12;
  const padBottom = 10;
  const gap = 2;

  // For wide scrollable widgets (e.g. 52 weeks), compute width from fixed readable cellSize (10px)
  const cellSize =
    options?.width != null
      ? Math.floor((options.width - padX * 2 - gap * (weeks - 1)) / weeks)
      : weeks > 16
        ? 10
        : Math.floor(((config.outputWidth || 170) - padX * 2 - gap * (weeks - 1)) / weeks);
  const gridWidth = weeks * cellSize + (weeks - 1) * gap;
  const width = options?.width ?? Math.max(config.outputWidth || 170, gridWidth + padX * 2);
  const innerWidth = width - padX * 2;
  const gridOffsetX = Math.floor((width - gridWidth) / 2);

  // Calculate grid ending on the Saturday of referenceDate's week
  const refDow = getDayOfWeekUtc(data.referenceDate);
  const gridEnd = addDaysUtc(data.referenceDate, 6 - refDow);
  const gridStart = addDaysUtc(gridEnd, -(weeks * 7 - 1));

  const titleY = padTop + 11;
  const subtitleY = titleY + 13;
  const monthLabelY = subtitleY + 14;
  const gridTopY = monthLabelY + 5;
  const gridHeight = 7 * cellSize + 6 * gap;

  const legendStartY = gridTopY + gridHeight + 14;
  const legendCols = 2;
  const legendRowH = 16;
  const legendRows = Math.ceil(data.stats.length / legendCols);
  const footerY = legendStartY + legendRows * legendRowH + 8;
  const height = footerY + padBottom;

  const cells: CellCoord[] = [];
  const svgParts: string[] = [];

  const fontStack =
    "'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', -apple-system, BlinkMacSystemFont, sans-serif";

  svgParts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(config.title)}">`,
  );
  svgParts.push(
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="10" fill="${config.palette.background}" stroke="${config.palette.border}" stroke-width="1"/>`,
  );

  // Title & total summary
  svgParts.push(
    `<text x="${padX}" y="${titleY}" font-family="${fontStack}" font-size="11" font-weight="700" fill="${config.palette.textPrimary}">${escapeXml(config.title)}</text>`,
  );
  svgParts.push(
    `<text x="${width - padX}" y="${titleY}" text-anchor="end" font-family="${fontStack}" font-size="9" font-weight="600" fill="${config.palette.textSecondary}">활동 ${data.totalActiveDays}일</text>`,
  );
  svgParts.push(
    `<text x="${padX}" y="${subtitleY}" font-family="${fontStack}" font-size="8" fill="${config.palette.textSecondary}">최근 ${weeks}주 기준 · ${data.referenceDate}</text>`,
  );

  // Month labels
  let lastMonth = -1;
  for (let w = 0; w < weeks; w++) {
    const colStart = addDaysUtc(gridStart, w * 7);
    const m = getMonthNumber(colStart);
    if (m !== lastMonth) {
      const x = gridOffsetX + w * (cellSize + gap);
      svgParts.push(
        `<text x="${x}" y="${monthLabelY}" font-family="${fontStack}" font-size="7.5" fill="${config.palette.textSecondary}">${m}월</text>`,
      );
      lastMonth = m;
    }
  }

  // Cells
  const labelMap = new Map(data.stats.map((s) => [s.id, s.label]));
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const date = addDaysUtc(gridStart, w * 7 + d);
      const x = gridOffsetX + w * (cellSize + gap);
      const y = gridTopY + d * (cellSize + gap);
      const summary = data.days[date];
      const isFuture = date > data.referenceDate;
      const isUnknown =
        !summary &&
        !isFuture &&
        earliestVerifiedDate !== null &&
        date < earliestVerifiedDate;

      if (summary) {
        svgParts.push(
          `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="2.5" fill="${summary.primaryColor}"/>`,
        );
        const actLabel = summary.primaryActivityId
          ? (labelMap.get(summary.primaryActivityId) ?? summary.primaryActivityId)
          : "";
        cells.push({
          date,
          x,
          y,
          width: cellSize,
          height: cellSize,
          activityId: summary.primaryActivityId,
          link: summary.primaryLink,
          label: summary.primaryTitle ? `${date} ${summary.primaryTitle}` : `${date} ${actLabel}`,
        });
      } else if (isFuture || isUnknown) {
        svgParts.push(
          `<rect x="${x + 0.5}" y="${y + 0.5}" width="${cellSize - 1}" height="${cellSize - 1}" rx="2.5" fill="none" stroke="${config.palette.unknownBorder}" stroke-width="0.8" stroke-dasharray="1.5 1.2"/>`,
        );
      } else {
        svgParts.push(
          `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="2.5" fill="${config.palette.empty}"/>`,
        );
      }
    }
  }

  // Legend & per-activity stats
  const colW = Math.floor(innerWidth / legendCols);
  for (let i = 0; i < data.stats.length; i++) {
    const st = data.stats[i];
    const row = Math.floor(i / legendCols);
    const col = i % legendCols;
    const lx = padX + col * colW;
    const ly = legendStartY + row * legendRowH;
    svgParts.push(
      `<rect x="${lx}" y="${ly - 8}" width="8" height="8" rx="2" fill="${st.color}"/>`,
    );
    svgParts.push(
      `<text x="${lx + 11}" y="${ly}" font-family="${fontStack}" font-size="10" font-weight="600" fill="${config.palette.textPrimary}">${escapeXml(st.label)} ${st.uniqueDays}일</text>`,
    );
  }

  // Footer note
  svgParts.push(
    `<text x="${padX}" y="${footerY}" font-family="${fontStack}" font-size="7.5" fill="${config.palette.textSecondary}">발행 ${data.totalPublishedPosts}건 · 점선 미확인/예정</text>`,
  );

  svgParts.push("</svg>");

  return {
    svg: svgParts.join(""),
    width,
    height,
    cells,
  };
}

/**
 * Renders a compact 2-row full-year (52 weeks = 26w top + 26w bottom) widget inside 170px width without scrollbars.
 */
export function renderTwoRowYearSvg(
  data: AggregatedData,
  config: WidgetConfig,
  earliestVerifiedDate: string | null = null,
): RenderResult {
  const width = config.outputWidth || 170;
  const padX = 8;
  const padTop = 12;
  const padBottom = 10;
  const colsPerRow = 26;
  const cellSize = 5;
  const gap = 1;
  const gridWidth = colsPerRow * cellSize + (colsPerRow - 1) * gap; // 155px
  const gridOffsetX = Math.floor((width - gridWidth) / 2);
  const blockHeight = 7 * cellSize + 6 * gap; // 41px

  const refDow = getDayOfWeekUtc(data.referenceDate);
  const gridEnd = addDaysUtc(data.referenceDate, 6 - refDow);
  const gridStart = addDaysUtc(gridEnd, -(52 * 7 - 1));

  const titleY = padTop + 11;
  const subtitleY = titleY + 13;
  const row1MonthY = subtitleY + 13;
  const row1GridY = row1MonthY + 4;
  const row2MonthY = row1GridY + blockHeight + 13;
  const row2GridY = row2MonthY + 4;

  const legendStartY = row2GridY + blockHeight + 15;
  const legendCols = 2;
  const legendRowH = 16;
  const legendRows = Math.ceil(data.stats.length / legendCols);
  const footerY = legendStartY + legendRows * legendRowH + 8;
  const height = footerY + padBottom;

  const fontStack =
    "'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', -apple-system, BlinkMacSystemFont, sans-serif";
  const svgParts: string[] = [];
  const cells: CellCoord[] = [];
  const labelMap = new Map(data.stats.map((s) => [s.id, s.label]));

  svgParts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(config.title)}">`,
  );
  svgParts.push(
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="10" fill="${config.palette.background}" stroke="${config.palette.border}" stroke-width="1"/>`,
  );
  svgParts.push(
    `<text x="${padX}" y="${titleY}" font-family="${fontStack}" font-size="11" font-weight="700" fill="${config.palette.textPrimary}">${escapeXml(config.title)}</text>`,
  );
  svgParts.push(
    `<text x="${width - padX}" y="${titleY}" text-anchor="end" font-family="${fontStack}" font-size="9" font-weight="600" fill="${config.palette.textSecondary}">활동 ${data.totalActiveDays}일</text>`,
  );
  svgParts.push(
    `<text x="${padX}" y="${subtitleY}" font-family="${fontStack}" font-size="8" fill="${config.palette.textSecondary}">최근 1년 (52주) | ${data.referenceDate}</text>`,
  );

  for (let half = 0; half < 2; half++) {
    const monthY = half === 0 ? row1MonthY : row2MonthY;
    const gridY = half === 0 ? row1GridY : row2GridY;
    let lastMonth = -1;
    let lastLabelX = -100;

    for (let c = 0; c < colsPerRow; c++) {
      const w = half * colsPerRow + c;
      const colStart = addDaysUtc(gridStart, w * 7);
      const m = getMonthNumber(colStart);
      const x = gridOffsetX + c * (cellSize + gap);
      if (m !== lastMonth && x - lastLabelX >= 18) {
        svgParts.push(
          `<text x="${x}" y="${monthY}" font-family="${fontStack}" font-size="7" fill="${config.palette.textSecondary}">${m}월</text>`,
        );
        lastLabelX = x;
      }
      lastMonth = m;

      for (let d = 0; d < 7; d++) {
        const date = addDaysUtc(gridStart, w * 7 + d);
        const y = gridY + d * (cellSize + gap);
        const summary = data.days[date];
        const isFuture = date > data.referenceDate;
        const isUnknown =
          !summary &&
          !isFuture &&
          earliestVerifiedDate !== null &&
          date < earliestVerifiedDate;

        if (summary) {
          svgParts.push(
            `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="1.2" fill="${summary.primaryColor}"/>`,
          );
          const actLabel = summary.primaryActivityId
            ? (labelMap.get(summary.primaryActivityId) ?? summary.primaryActivityId)
            : "";
          cells.push({
            date,
            x,
            y,
            width: cellSize,
            height: cellSize,
            activityId: summary.primaryActivityId,
            link: summary.primaryLink,
            label: summary.primaryTitle ? `${date} ${summary.primaryTitle}` : `${date} ${actLabel}`,
          });
        } else if (isFuture || isUnknown) {
          svgParts.push(
            `<rect x="${x + 0.3}" y="${y + 0.3}" width="${cellSize - 0.6}" height="${cellSize - 0.6}" rx="1.2" fill="none" stroke="${config.palette.unknownBorder}" stroke-width="0.6" stroke-dasharray="1.2 1"/>`,
          );
        } else {
          svgParts.push(
            `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="1.2" fill="${config.palette.empty}"/>`,
          );
        }
      }
    }
  }

  const colW = Math.floor((width - padX * 2) / legendCols);
  for (let i = 0; i < data.stats.length; i++) {
    const st = data.stats[i];
    const row = Math.floor(i / legendCols);
    const col = i % legendCols;
    const lx = padX + col * colW;
    const ly = legendStartY + row * legendRowH;
    svgParts.push(
      `<rect x="${lx}" y="${ly - 8}" width="8" height="8" rx="2" fill="${st.color}"/>`,
    );
    svgParts.push(
      `<text x="${lx + 11}" y="${ly}" font-family="${fontStack}" font-size="10" font-weight="600" fill="${config.palette.textPrimary}">${escapeXml(st.label)} ${st.uniqueDays}일</text>`,
    );
  }

  svgParts.push(
    `<text x="${padX}" y="${footerY}" font-family="${fontStack}" font-size="7.5" fill="${config.palette.textSecondary}">발행 ${data.totalPublishedPosts}건 | 점선 미확인/예정</text>`,
  );
  svgParts.push("</svg>");

  return { svg: svgParts.join(""), width, height, cells };
}
