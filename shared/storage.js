import {
  DEFAULT_EDIT_OPTIONS,
  DEFAULT_LOCAL_SETTINGS,
  DEFAULT_SETTINGS,
  MARKED_IMAGES_KEY,
  MAX_MARKED_IMAGES,
} from "./constants.js";
import { normalizeEditOptions } from "./edits.js";
import { safePathPart } from "./path.js";

export function storageGet(area, defaults) {
  return chrome.storage[area].get(defaults);
}

export function storageSet(area, values) {
  return chrome.storage[area].set(values);
}

export async function getSettings() {
  const data = await storageGet("sync", DEFAULT_SETTINGS);
  return {
    downloadFolder:
      safePathPart(data.downloadFolder, DEFAULT_SETTINGS.downloadFolder) ||
      DEFAULT_SETTINGS.downloadFolder,
  };
}

export async function saveSettings({ downloadFolder }) {
  const settings = {
    downloadFolder:
      safePathPart(downloadFolder, DEFAULT_SETTINGS.downloadFolder) ||
      DEFAULT_SETTINGS.downloadFolder,
  };
  await storageSet("sync", settings);
  return settings;
}

/**
 * Device-local settings (API keys, TinyPNG toggle). Not synced across browsers.
 */
export async function getLocalSettings() {
  const data = await storageGet("local", DEFAULT_LOCAL_SETTINGS);
  return {
    tinypngEnabled: Boolean(data.tinypngEnabled),
    tinypngApiKey: typeof data.tinypngApiKey === "string" ? data.tinypngApiKey : "",
  };
}

export async function saveLocalSettings({ tinypngEnabled, tinypngApiKey } = {}) {
  const current = await getLocalSettings();
  const settings = {
    tinypngEnabled:
      tinypngEnabled !== undefined ? Boolean(tinypngEnabled) : current.tinypngEnabled,
    tinypngApiKey:
      tinypngApiKey !== undefined
        ? String(tinypngApiKey || "").trim()
        : current.tinypngApiKey,
  };
  await storageSet("local", settings);
  return settings;
}

/**
 * Sanitize a user-provided file name (no extension required).
 */
export function normalizeCustomName(value) {
  if (value == null) return "";
  const cleaned = String(value)
    .trim()
    .replace(/\.\.+/g, ".")
    .replace(/^[.\s]+/, "")
    .replace(/[\\/:*?"<>|\x00-\x1f]+/g, "-")
    .replace(/\s+/g, " ")
    .replace(/-+/g, "-")
    .trim();
  return cleaned.slice(0, 80);
}

export function normalizeMarkedImage(image) {
  return {
    id: image.id || crypto.randomUUID(),
    url: image.url,
    pageUrl: image.pageUrl || "",
    pageTitle: image.pageTitle || "",
    addedAt: image.addedAt || new Date().toISOString(),
    customName: normalizeCustomName(image.customName || ""),
    tags: Array.isArray(image.tags) ? image.tags.map(String).filter(Boolean) : [],
    edits: normalizeEditOptions(image.edits || DEFAULT_EDIT_OPTIONS),
  };
}

export async function getMarkedImages() {
  const data = await storageGet("local", { [MARKED_IMAGES_KEY]: [] });
  const list = Array.isArray(data[MARKED_IMAGES_KEY]) ? data[MARKED_IMAGES_KEY] : [];
  return list.map(normalizeMarkedImage);
}

export async function setMarkedImages(images) {
  const trimmed = images.slice(0, MAX_MARKED_IMAGES).map(normalizeMarkedImage);
  await storageSet("local", { [MARKED_IMAGES_KEY]: trimmed });
  return trimmed;
}

/**
 * Add or update a marked image, preserving edits when the URL already exists.
 */
export async function markImageRecord({ url, pageUrl = "", pageTitle = "" }) {
  if (!url) {
    throw new Error("Missing image URL");
  }

  const images = await getMarkedImages();
  const existingIndex = images.findIndex((image) => image.url === url);
  const now = new Date().toISOString();

  if (existingIndex >= 0) {
    const existing = images[existingIndex];
    const updated = {
      ...existing,
      url,
      pageUrl: pageUrl || existing.pageUrl,
      pageTitle: pageTitle || existing.pageTitle,
      addedAt: now,
      edits: existing.edits,
      tags: existing.tags || [],
      customName: existing.customName || "",
    };
    images.splice(existingIndex, 1);
    images.unshift(updated);
  } else {
    images.unshift(
      normalizeMarkedImage({
        id: crypto.randomUUID(),
        url,
        pageUrl,
        pageTitle,
        addedAt: now,
        edits: DEFAULT_EDIT_OPTIONS,
        tags: [],
        customName: "",
      })
    );
  }

  // Cap list size (newest first)
  const capped = images.slice(0, MAX_MARKED_IMAGES);
  await setMarkedImages(capped);

  return {
    images: capped,
    isNew: existingIndex < 0,
    count: capped.length,
  };
}

export async function updateBadgeCount(count) {
  const text = count > 0 ? String(Math.min(count, 999)) : "";
  try {
    await chrome.action.setBadgeBackgroundColor({ color: "#15803d" });
    if (chrome.action.setBadgeTextColor) {
      await chrome.action.setBadgeTextColor({ color: "#ffffff" });
    }
    await chrome.action.setBadgeText({ text });
  } catch {
    // Badge APIs may fail in some contexts; ignore.
  }
}

export async function refreshBadgeFromStorage() {
  const images = await getMarkedImages();
  await updateBadgeCount(images.length);
}
