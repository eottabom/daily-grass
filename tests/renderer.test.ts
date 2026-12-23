import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { createEmptyStore, mergeRssItemsIntoStore } from "../src/store/records-store.js";
import { aggregateRecords } from "../src/aggregator/aggregate.js";
import { renderWidgetSvg } from "../src/renderer/svg-renderer.js";
import { renderSvgToPng } from "../src/renderer/png-renderer.js";
import { generateEmbedHtml } from "../src/renderer/embed-html.js";

describe("renderer & embed-html", () => {
  it("supports adding a new activity type via config only and renders valid PNG + embed HTML", () => {
    const baseConfig = loadConfig();
    const extendedConfig = {
      ...baseConfig,
      activityTypes: [
        ...baseConfig.activityTypes,
        {
          id: "reading",
          label: "독서",
          categories: ["책 읽는 날"],
          dateLabels: ["완독일"],
          color: "#E8D5A8",
          enabled: true,
          order: 4,
        },
      ],
    };

    const items = [
      {
        guid: "https://blog.naver.com/nullnull-day/224599999999",
        link: "https://blog.naver.com/nullnull-day/224599999999",
        pubDate: "Mon, 21 Dec 2026 10:00:00 +0900",
        category: "책 읽는 날",
        description: "[오늘의 널널한 메모] 완독일: 2026년 12월 20일",
      },
    ];

    const { store } = mergeRssItemsIntoStore(
      createEmptyStore(extendedConfig.blogId),
      items,
      extendedConfig,
      "2026-12-22",
      "2026-12-22T12:00:00.000Z",
    );
    const agg = aggregateRecords(store, extendedConfig, "2026-12-22");
    expect(agg.stats.find((s) => s.id === "reading")?.uniqueDays).toBe(1);

    const rendered = renderWidgetSvg(agg, extendedConfig, store.earliestVerifiedDate);
    expect(rendered.width).toBe(170);
    expect(rendered.height).toBeLessThanOrEqual(600);
    expect(rendered.svg).toContain("독서 1일");
    expect(rendered.svg).toContain("#E8D5A8");

    const png = renderSvgToPng(rendered.svg, rendered.width, 2);
    // PNG magic bytes: 89 50 4E 47
    expect(png[0]).toBe(0x89);
    expect(png[1]).toBe(0x50);
    expect(png[2]).toBe(0x4e);
    expect(png[3]).toBe(0x47);

    const embed = generateEmbedHtml(rendered, extendedConfig);
    expect(embed.linkedCellCount).toBe(2); // 12/20 reading + 12/21 published
    expect(embed.withinLimit).toBe(true);
    expect(embed.imageMapHtml).toContain('usemap="#dg"');
    expect(embed.imageMapHtml).toContain('title="12/20 독서"');
    expect(embed.fallbackHtml).toContain('width="170"');
  });
});
