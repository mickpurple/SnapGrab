import { DEFAULT_SETTINGS } from "./constants.js";

const MAX_PATH_PART_LENGTH = 80;

/**
 * Sanitize a single path segment for chrome.downloads filename.
 */
export function safePathPart(value, fallback) {
  let cleaned = String(value || "")
    .trim()
    .replace(/\.\.+/g, ".")
    .replace(/^[.\s]+/, "")
    .replace(/[\\/:*?"<>|\x00-\x1f]+/g, "-")
    .replace(/\s+/g, " ")
    .replace(/-+/g, "-")
    .trim();

  if (cleaned.length > MAX_PATH_PART_LENGTH) {
    cleaned = cleaned.slice(0, MAX_PATH_PART_LENGTH).trim();
  }

  return cleaned || fallback;
}

export function extensionFromUrl(url) {
  try {
    const pathname = new URL(url).pathname;
    const match = pathname.match(/\.([a-z0-9]{2,5})$/i);
    return match ? match[1].toLowerCase() : "jpg";
  } catch {
    return "jpg";
  }
}

export function getExtension(mimeType) {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  return "jpg";
}

export function slugFromText(value, maxLength = 40) {
  const slug = String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "");

  return slug || "image";
}

export function shortHash(value, length = 6) {
  let hash = 0;
  const text = String(value || "");
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return hash.toString(16).padStart(length, "0").slice(0, length);
}

/**
 * Strip a trailing extension from a base name if it matches the export ext.
 */
function baseNameWithoutExt(name, extension) {
  const cleaned = safePathPart(name, "");
  if (!cleaned) return "";
  const extPattern = new RegExp(`\\.${String(extension).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
  return cleaned.replace(extPattern, "") || cleaned;
}

/**
 * Unique filename for a direct/original download.
 * Uses customName when set; otherwise a default timestamp-based name.
 */
export function buildDownloadPath(url, settings, extras = {}) {
  const folder = safePathPart(settings.downloadFolder, DEFAULT_SETTINGS.downloadFolder);
  const ext = extras.extension || extensionFromUrl(url);
  const custom = extras.customName ? baseNameWithoutExt(extras.customName, ext) : "";

  if (custom) {
    return `${folder}/${custom}.${ext}`;
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const unique = extras.unique || shortHash(`${url}-${timestamp}-${Math.random()}`, 4);

  return `${folder}/${timestamp}-${unique}.${ext}`;
}

/**
 * Batch export filename. Uses image.customName when set; otherwise a default name.
 * Pass `usedNames` (Set) across a batch to avoid colliding filenames within that run.
 */
export function buildExportFilename(image, settings, extension, usedNames = null) {
  const folder = safePathPart(settings.downloadFolder, DEFAULT_SETTINGS.downloadFolder);
  const custom = image.customName ? baseNameWithoutExt(image.customName, extension) : "";

  let base;
  if (custom) {
    base = custom;
  } else {
    const titleSlug = slugFromText(image.pageTitle || image.url, 32);
    const hash = shortHash(image.url || image.id);
    base = `${titleSlug}-${hash}`;
  }

  let candidate = `${base}.${extension}`;
  if (usedNames) {
    let n = 2;
    while (usedNames.has(candidate.toLowerCase())) {
      candidate = `${base}-${n}.${extension}`;
      n += 1;
    }
    usedNames.add(candidate.toLowerCase());
  }

  return `${folder}/${candidate}`;
}
