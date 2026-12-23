import type {
  ActivityStat,
  AggregatedData,
  DaySourceRef,
  DaySummary,
  OverridesFile,
  RecordsStoreFile,
  WidgetConfig,
} from "../types.js";

export function isAllowedHttpsLink(rawUrl: string | null | undefined, allowedHosts: string[]): boolean {
  if (!rawUrl) return false;
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:") return false;
    if (allowedHosts.length === 0) return true;
    return allowedHosts.includes(u.hostname);
  } catch {
    return false;
  }
}

export function aggregateRecords(
  store: RecordsStoreFile,
  config: WidgetConfig,
  referenceDateYmd: string,
  overrides: OverridesFile | null = null,
): AggregatedData {
  const enabledActivities = [...config.activityTypes]
    .filter((a) => a.enabled)
    .sort((a, b) => a.order - b.order);

  const activityById = new Map(enabledActivities.map((a) => [a.id, a]));
  const warnings: string[] = [];

  // Map: date -> Map<activityId, DaySourceRef[]>
  const dayActivitySources = new Map<string, Map<string, DaySourceRef[]>>();
  const publishedCountByDate = new Map<string, number>();
  const postCountByActivity = new Map<string, Set<string>>();
  for (const act of enabledActivities) {
    postCountByActivity.set(act.id, new Set());
  }
  const publishedGuids = new Set<string>();

  const isExcluded = (guid: string, activityId: string, date: string): boolean => {
    if (!overrides?.exclude) return false;
    for (const ex of overrides.exclude) {
      const guidMatch = !ex.guid || ex.guid === guid;
      const actMatch = !ex.activityId || ex.activityId === activityId;
      const dateMatch = !ex.dates || ex.dates.includes(date);
      if (guidMatch && actMatch && dateMatch) return true;
    }
    return false;
  };

  const addSource = (date: string, activityId: string, ref: DaySourceRef) => {
    if (date > referenceDateYmd) return;
    let actMap = dayActivitySources.get(date);
    if (!actMap) {
      actMap = new Map();
      dayActivitySources.set(date, actMap);
    }
    let list = actMap.get(activityId);
    if (!list) {
      list = [];
      actMap.set(activityId, list);
    }
    list.push(ref);
  };

  for (const rec of Object.values(store.records)) {
    if (rec.warnings?.length) {
      warnings.push(...rec.warnings);
    }
    if (rec.publishedDate <= referenceDateYmd && !isExcluded(rec.guid, "published", rec.publishedDate)) {
      publishedGuids.add(rec.guid);
      publishedCountByDate.set(
        rec.publishedDate,
        (publishedCountByDate.get(rec.publishedDate) ?? 0) + 1,
      );
      addSource(rec.publishedDate, "published", {
        guid: rec.guid,
        link: rec.link,
        title: rec.title,
        publishedAtIso: rec.publishedAtIso,
        activityId: "published",
      });
    }

    for (const [actId, dates] of Object.entries(rec.activities)) {
      if (!activityById.has(actId)) continue;
      for (const date of dates) {
        if (date > referenceDateYmd) continue;
        if (isExcluded(rec.guid, actId, date)) continue;
        postCountByActivity.get(actId)?.add(rec.guid);
        addSource(date, actId, {
          guid: rec.guid,
          link: rec.link,
          title: rec.title,
          publishedAtIso: rec.publishedAtIso,
          activityId: actId,
        });
      }
    }
  }

  // Apply manual override additions (completed past activities only)
  if (overrides?.add) {
    for (let idx = 0; idx < overrides.add.length; idx++) {
      const entry = overrides.add[idx];
      if (entry.activityId !== "published" && !activityById.has(entry.activityId)) {
        warnings.push(`Override add skipped: unknown activityId "${entry.activityId}"`);
        continue;
      }
      const overrideGuid = `override:${idx}:${entry.activityId}`;
      for (const date of entry.dates) {
        if (date > referenceDateYmd) {
          warnings.push(`Override add skipped future date: ${date}`);
          continue;
        }
        if (entry.activityId === "published") {
          publishedGuids.add(overrideGuid);
          publishedCountByDate.set(date, (publishedCountByDate.get(date) ?? 0) + 1);
        } else {
          postCountByActivity.get(entry.activityId)?.add(overrideGuid);
        }
        addSource(date, entry.activityId, {
          guid: overrideGuid,
          link: entry.link ?? "",
          publishedAtIso: `${date}T00:00:00.000Z`,
          activityId: entry.activityId,
        });
      }
    }
  }

  const priorityOrder = [...enabledActivities.map((a) => a.id), "published"];
  const uniqueDaysByActivity = new Map<string, Set<string>>();
  for (const id of priorityOrder) {
    uniqueDaysByActivity.set(id, new Set());
  }

  const days: Record<string, DaySummary> = {};
  let multiActivityDays = 0;

  for (const [date, actMap] of dayActivitySources.entries()) {
    const presentIds = priorityOrder.filter((id) => actMap.has(id));
    if (presentIds.length === 0) continue;

    for (const id of presentIds) {
      uniqueDaysByActivity.get(id)?.add(date);
    }
    if (presentIds.length > 1) {
      multiActivityDays++;
    }

    const primaryActivityId = presentIds[0];
    const primaryColor =
      primaryActivityId === "published"
        ? config.palette.published
        : (activityById.get(primaryActivityId)?.color ?? config.palette.published);

    // Pick deterministic representative link for primary activity (latest publishedAtIso, then guid)
    const primarySources = [...(actMap.get(primaryActivityId) ?? [])].sort((a, b) => {
      const tCmp = b.publishedAtIso.localeCompare(a.publishedAtIso);
      if (tCmp !== 0) return tCmp;
      return a.guid.localeCompare(b.guid);
    });
    const validSource = primarySources.find((s) =>
      isAllowedHttpsLink(s.link, config.allowedLinkHosts),
    );

    days[date] = {
      date,
      activities: presentIds,
      publishedCount: publishedCountByDate.get(date) ?? 0,
      primaryActivityId,
      primaryColor,
      primaryLink: validSource?.link ?? null,
      primaryTitle: validSource?.title ?? null,
      isUnknown: false,
      isFuture: false,
    };
  }

  const stats: ActivityStat[] = [
    ...enabledActivities.map((act) => ({
      id: act.id,
      label: act.label,
      color: act.color,
      uniqueDays: uniqueDaysByActivity.get(act.id)?.size ?? 0,
      postCount: postCountByActivity.get(act.id)?.size ?? 0,
    })),
    {
      id: "published",
      label: config.publishedLabel,
      color: config.palette.published,
      uniqueDays: uniqueDaysByActivity.get("published")?.size ?? 0,
      postCount: publishedGuids.size,
    },
  ];

  return {
    referenceDate: referenceDateYmd,
    days,
    stats,
    totalActiveDays: Object.keys(days).length,
    totalPublishedPosts: publishedGuids.size,
    multiActivityDays,
    warnings,
  };
}
