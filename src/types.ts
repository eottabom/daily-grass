export interface ActivityTypeConfig {
  id: string;
  label: string;
  categories: string[];
  dateLabels: string[];
  color: string;
  enabled: boolean;
  order: number;
}

export interface PaletteConfig {
  background: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  empty: string;
  unknownBorder: string;
  published: string;
}

export interface PeriodConfig {
  mode: "recent-weeks" | "year-vertical";
  weeks?: number;
  year?: number;
}

export interface WidgetConfig {
  blogId: string;
  blogUrl: string;
  title: string;
  timezone: string;
  locale: string;
  period: PeriodConfig;
  outputWidth: number;
  renderScale: number;
  palette: PaletteConfig;
  activityTypes: ActivityTypeConfig[];
  publishedLabel: string;
  allowedLinkHosts: string[];
  maxEmbedHtmlBytes: number;
  pagesBaseUrl: string;
}

export interface RssItem {
  guid: string;
  link: string;
  title?: string;
  pubDate: string;
  category: string;
  description: string;
}

export interface ActivityExtraction {
  activityId: string;
  dates: string[];
  status: "ok" | "missing" | "error";
  warning?: string;
}

export interface StoredRecord {
  guid: string;
  link: string;
  title?: string;
  publishedDate: string; // YYYY-MM-DD in configured timezone
  publishedAtIso: string;
  activities: Record<string, string[]>; // activityId -> YYYY-MM-DD[]
  warnings?: string[];
}

export interface RecordsStoreFile {
  version: 1;
  blogId: string;
  lastSuccessAt: string | null;
  earliestVerifiedDate: string | null;
  records: Record<string, StoredRecord>;
}

export interface OverrideAddEntry {
  activityId: string;
  dates: string[];
  link?: string;
}

export interface OverrideExcludeEntry {
  guid?: string;
  activityId?: string;
  dates?: string[];
}

export interface OverridesFile {
  description?: string;
  add?: OverrideAddEntry[];
  exclude?: OverrideExcludeEntry[];
}

export interface DaySourceRef {
  guid: string;
  link: string;
  title?: string;
  publishedAtIso: string;
  activityId: string;
}

export interface DaySummary {
  date: string; // YYYY-MM-DD
  activities: string[]; // unique activity IDs including "published"
  publishedCount: number;
  primaryActivityId: string | null;
  primaryColor: string;
  primaryLink: string | null;
  primaryTitle: string | null;
  isUnknown: boolean;
  isFuture: boolean;
}

export interface ActivityStat {
  id: string;
  label: string;
  color: string;
  uniqueDays: number;
  postCount: number;
}

export interface AggregatedData {
  referenceDate: string; // YYYY-MM-DD
  days: Record<string, DaySummary>;
  stats: ActivityStat[];
  totalActiveDays: number;
  totalPublishedPosts: number;
  multiActivityDays: number;
  warnings: string[];
}

export interface CellCoord {
  date: string;
  x: number;
  y: number;
  width: number;
  height: number;
  activityId: string | null;
  link: string | null;
  label: string;
}

export interface RenderResult {
  svg: string;
  width: number; // display width in CSS px
  height: number; // display height in CSS px
  cells: CellCoord[];
}
