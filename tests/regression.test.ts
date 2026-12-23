import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { createEmptyStore, mergeRssItemsIntoStore } from "../src/store/records-store.js";
import { aggregateRecords } from "../src/aggregator/aggregate.js";
import type { RssItem } from "../src/types.js";

/**
 * Reproduces the 2026-12-22 KST RSS verification baseline from issue #1145:
 * - 19 published posts across 9 unique publish days (2026-12-05..2026-12-20)
 * - Travel (`✈️  어디든 가보자`, 2 spaces): 7 posts -> 9 unique travel days (4/30..5/3, 10/3..10/4, 12/13..12/15)
 * - Food (`먹는 일상`): 10 posts -> 9 with explicit visit dates (6 unique days: 12/6, 10, 13, 14, 15, 19), 1 without date
 * - Shopping (`소소한 소비`): 1 post -> 1 day (12/9)
 * - Baseball (`야구 한 페이지`): 1 post -> published only
 * - 2026-12-15 overlaps travel + food + published -> travel color, union = 18 active days
 */
function buildSynthetic20261222Items(): RssItem[] {
  const mk = (id: number, pubDate: string, category: string, description: string): RssItem => ({
    guid: `https://blog.naver.com/nullnull-day/${224500000000 + id}`,
    link: `https://blog.naver.com/nullnull-day/${224500000000 + id}`,
    pubDate,
    category,
    description,
  });

  return [
    // Travel (7 posts, 9 unique days: 4/30~5/3, 10/3~10/4, 12/13~12/15)
    mk(1, "Sat, 05 Dec 2026 10:00:00 +0900", "✈️  어디든 가보자", "[오늘의 널널한 메모] 여행일: 2026년 4월 30일, 5월 1일"),
    mk(2, "Sat, 05 Dec 2026 12:00:00 +0900", "✈️  어디든 가보자", "[오늘의 널널한 메모] 여행일: 2026년 5월 2일, 5월 3일 새벽"),
    mk(3, "Sun, 06 Dec 2026 11:00:00 +0900", "✈️  어디든 가보자", "[오늘의 널널한 메모] 여행일: 2026년 10월 3일, 10월 4일 (1박 2일)"),
    mk(4, "Tue, 15 Dec 2026 14:00:00 +0900", "✈️  어디든 가보자", "[오늘의 널널한 메모] 여행일: 2026년 12월 13일 (1일차)"),
    mk(5, "Wed, 16 Dec 2026 14:00:00 +0900", "✈️  어디든 가보자", "[오늘의 널널한 메모] 방문일: 2026년 12월 14일 (2일차)"),
    mk(6, "Thu, 17 Dec 2026 14:00:00 +0900", "✈️  어디든 가보자", "[오늘의 널널한 메모] 여행일: 2026년 12월 15일 (3일차)"),
    mk(7, "Fri, 18 Dec 2026 14:00:00 +0900", "✈️  어디든 가보자", "[오늘의 널널한 메모] 여행일: 2026년 12월 13일 ~ 12월 15일"),

    // Food (10 posts: 9 with explicit dates -> 12/6, 10, 13, 14, 15, 19; 1 without date)
    mk(8, "Sun, 06 Dec 2026 18:00:00 +0900", "먹는 일상", "[오늘의 널널한 메모] 방문일: 2026년 12월 6일"),
    mk(9, "Tue, 15 Dec 2026 17:00:00 +0900", "먹는 일상", "[오늘의 널널한 메모] 방문일: 2026년 12월 10일"),
    mk(10, "Tue, 15 Dec 2026 18:00:00 +0900", "먹는 일상", "[오늘의 널널한 메모] 방문일: 2026년 12월 13일"),
    mk(11, "Wed, 16 Dec 2026 18:00:00 +0900", "먹는 일상", "[오늘의 널널한 메모] 방문일: 2026년 12월 13일"),
    mk(12, "Thu, 17 Dec 2026 18:00:00 +0900", "먹는 일상", "[오늘의 널널한 메모] 방문일: 2026년 12월 14일"),
    mk(13, "Fri, 18 Dec 2026 18:00:00 +0900", "먹는 일상", "[오늘의 널널한 메모] 방문일: 2026년 12월 15일"),
    mk(14, "Sat, 19 Dec 2026 18:00:00 +0900", "먹는 일상", "[오늘의 널널한 메모] 방문일: 2026년 12월 15일"),
    mk(15, "Sat, 19 Dec 2026 20:00:00 +0900", "먹는 일상", "[오늘의 널널한 메모] 방문일: 2026년 12월 19일"),
    mk(16, "Sun, 20 Dec 2026 12:00:00 +0900", "먹는 일상", "[오늘의 널널한 메모] 방문일: 2026년 12월 19일"),
    mk(17, "Sun, 20 Dec 2026 15:00:00 +0900", "먹는 일상", "날짜 메모가 없는 맛집 후기입니다."),

    // Shopping (1 post -> 12/9)
    mk(18, "Wed, 09 Dec 2026 21:00:00 +0900", "소소한 소비", "[오늘의 널널한 메모] 기록일: 2026년 12월 9일"),

    // Baseball (1 post -> published only, pubDate 12/6)
    mk(19, "Sun, 06 Dec 2026 22:00:00 +0900", "야구 한 페이지", "[오늘의 널널한 메모] 기록일: 2026년 12월 6일"),
  ];
}

describe("2026-12-22 synthetic regression baseline", () => {
  it("reproduces exact counts, priorities, and idempotency", () => {
    const config = loadConfig();
    const items = buildSynthetic20261222Items();
    const ref = "2026-12-22";
    const nowIso = "2026-12-22T12:00:00.000Z";

    const merged1 = mergeRssItemsIntoStore(createEmptyStore(config.blogId), items, config, ref, nowIso);
    const merged2 = mergeRssItemsIntoStore(merged1.store, items, config, ref, nowIso);

    // Idempotent merge
    expect(merged2.store).toEqual(merged1.store);

    const agg = aggregateRecords(merged1.store, config, ref);

    const byId = new Map(agg.stats.map((s) => [s.id, s]));
    expect(byId.get("travel")?.uniqueDays).toBe(9);
    expect(byId.get("food")?.uniqueDays).toBe(6);
    expect(byId.get("shopping")?.uniqueDays).toBe(1);
    expect(byId.get("published")?.uniqueDays).toBe(9);
    expect(agg.totalPublishedPosts).toBe(19);
    expect(agg.totalActiveDays).toBe(18);

    // 2026-12-15 has travel + food + published -> primary is travel
    expect(agg.days["2026-12-15"]?.activities).toEqual(["travel", "food", "published"]);
    expect(agg.days["2026-12-15"]?.primaryActivityId).toBe("travel");
    expect(agg.days["2026-12-15"]?.primaryColor).toBe("#A5CCE7");

    // 2026-12-06 has food + published (baseball is published only) -> primary is food
    expect(agg.days["2026-12-06"]?.primaryActivityId).toBe("food");
    expect(agg.days["2026-12-06"]?.primaryColor).toBe("#F2CB9D");

    // 2026-12-09 has shopping + published -> primary is shopping
    expect(agg.days["2026-12-09"]?.primaryActivityId).toBe("shopping");
    expect(agg.days["2026-12-09"]?.primaryColor).toBe("#8ABFBE");
  });
});
