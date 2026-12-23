import fs from "node:fs";
import path from "node:path";
import type { OverridesFile, WidgetConfig } from "./types.js";

export function loadConfig(configPath?: string): WidgetConfig {
  const resolved = configPath
    ? path.resolve(configPath)
    : path.resolve(process.cwd(), "config/default.config.json");
  const raw = fs.readFileSync(resolved, "utf-8");
  const parsed = JSON.parse(raw) as WidgetConfig;

  if (!parsed.blogId || typeof parsed.blogId !== "string") {
    throw new Error("Invalid config: blogId is required");
  }
  if (!Array.isArray(parsed.activityTypes)) {
    throw new Error("Invalid config: activityTypes must be an array");
  }
  return parsed;
}

export function loadOverrides(overridesPath?: string): OverridesFile | null {
  const resolved = overridesPath
    ? path.resolve(overridesPath)
    : path.resolve(process.cwd(), "config/overrides.json");
  if (!fs.existsSync(resolved)) {
    return null;
  }
  const raw = fs.readFileSync(resolved, "utf-8");
  return JSON.parse(raw) as OverridesFile;
}
