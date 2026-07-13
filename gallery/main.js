import { DEFAULT_EDIT_OPTIONS, DEFAULT_SETTINGS } from "../shared/constants.js";
import { formatBytes } from "../shared/compress.js";
import {
  createEditedImageBlob,
  hasCustomEdits,
  hasVisualEdits,
  normalizeEditOptions,
} from "../shared/edits.js";
import { downloadAndWait, downloadBlobUrl } from "../shared/downloads.js";
import {
  buildDownloadPath,
  buildExportFilename,
  extensionFromUrl,
  getExtension,
} from "../shared/path.js";
import {
  getLocalSettings,
  getMarkedImages,
  getSettings,
  normalizeCustomName,
  saveLocalSettings,
  saveSettings,
  setMarkedImages,
} from "../shared/storage.js";
import { getFilteredImages } from "./filters.js";
import {
  applyPreviewToCard,
  getImageEditOptions,
  renderGrid,
  updateSummary,
} from "./render.js";
import { state } from "./state.js";

const grid = document.getElementById("imageGrid");
const emptyState = document.getElementById("emptyState");
const summary = document.getElementById("summary");
const statusText = document.getElementById("status");
const failedList = document.getElementById("failedList");
const activeImageName = document.getElementById("activeImageName");
const qualityControl = document.getElementById("qualityControl");
const exportHint = document.getElementById("exportHint");
const fileNameInput = document.getElementById("fileNameInput");
const tagsInput = document.getElementById("tagsInput");
const downloadFolderInput = document.getElementById("downloadFolder");
const tinypngEnabledInput = document.getElementById("tinypngEnabled");
const tinypngApiKeyInput = document.getElementById("tinypngApiKey");
const settingsStatus = document.getElementById("settingsStatus");
const saveSettingsBtn = document.getElementById("saveSettings");

const controls = {
  search: document.getElementById("search"),
  orientationFilter: document.getElementById("orientationFilter"),
  minWidth: document.getElementById("minWidth"),
  minHeight: document.getElementById("minHeight"),
  tagFilter: document.getElementById("tagFilter"),
  sortBy: document.getElementById("sortBy"),
  targetWidth: document.getElementById("targetWidth"),
  targetHeight: document.getElementById("targetHeight"),
  fitMode: document.getElementById("fitMode"),
  rotate: document.getElementById("rotate"),
  flipH: document.getElementById("flipH"),
  flipV: document.getElementById("flipV"),
  brightness: document.getElementById("brightness"),
  contrast: document.getElementById("contrast"),
  saturation: document.getElementById("saturation"),
  grayscale: document.getElementById("grayscale"),
  format: document.getElementById("format"),
  quality: document.getElementById("quality"),
};

const editControlIds = [
  "targetWidth",
  "targetHeight",
  "fitMode",
  "rotate",
  "flipH",
  "flipV",
  "brightness",
  "contrast",
  "saturation",
  "grayscale",
  "format",
  "quality",
];

const handlers = {
  controls,
  onActivate: setActiveImage,
  onRemove: (ids) => confirmAndRemove(ids),
  onRename: renameImage,
  onNeedsRerender: () => scheduleRender(),
  onSummary: () => updateSummary(summary, controls),
};

let renderQueued = false;
let localSettingsCache = null;

function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    render();
  });
}

function setStatus(message, type = "") {
  statusText.textContent = message;
  statusText.className = type ? `status ${type}` : "status";
}

function getActiveImage() {
  return state.images.find((image) => image.id === state.activeImageId) || null;
}

function setActiveImage(id) {
  state.activeImageId = id;
  state.cardElements.forEach((card, cardId) => {
    const active = cardId === id;
    card.classList.toggle("active", active);
    card.setAttribute("aria-pressed", active ? "true" : "false");
  });
  syncControlsToActiveImage();
}

function setSettingsStatus(message, type = "") {
  if (!settingsStatus) return;
  settingsStatus.textContent = message;
  settingsStatus.className = type ? `status ${type}` : "status";
}

function syncTinypngUi() {
  const enabled = Boolean(tinypngEnabledInput?.checked);
  if (tinypngApiKeyInput) {
    tinypngApiKeyInput.disabled = !enabled;
  }
}

function applySettingsToForm(settings, local) {
  if (downloadFolderInput) {
    downloadFolderInput.value = settings?.downloadFolder || DEFAULT_SETTINGS.downloadFolder;
  }
  if (tinypngEnabledInput) {
    tinypngEnabledInput.checked = Boolean(local?.tinypngEnabled);
  }
  if (tinypngApiKeyInput) {
    tinypngApiKeyInput.value = local?.tinypngApiKey || "";
  }
  syncTinypngUi();
}

function updateExportHintFromCache() {
  if (!exportHint) return;
  if (localSettingsCache?.tinypngEnabled && localSettingsCache?.tinypngApiKey) {
    exportHint.textContent =
      "WASM encode (MozJPEG / WebP / OxiPNG), then TinyPNG for extra compression.";
  } else if (localSettingsCache?.tinypngEnabled) {
    exportHint.textContent =
      "TinyPNG is on but no API key is set — add one in Settings (left). Local WASM encode still runs.";
  } else {
    exportHint.textContent =
      "Encodes with local WASM (MozJPEG / WebP / OxiPNG). Optional TinyPNG in Settings (left).";
  }
}

async function refreshExportHint() {
  try {
    localSettingsCache = await getLocalSettings();
  } catch {
    localSettingsCache = null;
  }
  updateExportHintFromCache();
}

async function loadSidebarSettings() {
  try {
    const [settings, local] = await Promise.all([getSettings(), getLocalSettings()]);
    localSettingsCache = local;
    applySettingsToForm(settings, local);
    updateExportHintFromCache();
  } catch (error) {
    setSettingsStatus(error.message || "Could not load settings.", "error");
  }
}

async function persistSidebarSettings() {
  const enabled = Boolean(tinypngEnabledInput?.checked);
  const apiKey = (tinypngApiKeyInput?.value || "").trim();
  const folder =
    (downloadFolderInput?.value || "").trim() || DEFAULT_SETTINGS.downloadFolder;

  if (enabled && !apiKey) {
    setSettingsStatus("Add a TinyPNG API key, or turn TinyPNG off.", "error");
    tinypngApiKeyInput?.focus();
    return false;
  }

  try {
    const [settings, local] = await Promise.all([
      saveSettings({ downloadFolder: folder }),
      saveLocalSettings({
        tinypngEnabled: enabled,
        tinypngApiKey: apiKey,
      }),
    ]);
    localSettingsCache = local;
    applySettingsToForm(settings, local);
    updateExportHintFromCache();
    setSettingsStatus(
      enabled ? "Settings saved. TinyPNG will run after local encode." : "Settings saved.",
      "success"
    );
    return true;
  } catch (error) {
    setSettingsStatus(error.message || "Could not save settings.", "error");
    return false;
  }
}

function syncControlsToActiveImage() {
  const activeImage = getActiveImage();
  const disabled = !activeImage;

  state.syncingControls = true;
  editControlIds.forEach((id) => {
    if (controls[id]) controls[id].disabled = disabled;
  });
  document.getElementById("resetActive").disabled = disabled;
  document.getElementById("downloadOriginal").disabled = disabled;
  document.getElementById("copyOriginal").disabled = disabled;
  const aspectPreset = document.getElementById("aspectPreset");
  if (aspectPreset) aspectPreset.disabled = disabled;
  if (fileNameInput) fileNameInput.disabled = disabled;
  if (tagsInput) tagsInput.disabled = disabled;

  if (!activeImage) {
    activeImageName.textContent = "Select an image";
    if (fileNameInput) fileNameInput.value = "";
    if (tagsInput) tagsInput.value = "";
    state.syncingControls = false;
    updateRangeLabels();
    updateQualityVisibility();
    return;
  }

  const edits = getImageEditOptions(activeImage);
  activeImageName.textContent =
    activeImage.customName || activeImage.pageTitle || activeImage.url;
  activeImageName.title = activeImage.url;
  controls.targetWidth.value = edits.targetWidth || "";
  controls.targetHeight.value = edits.targetHeight || "";
  controls.fitMode.value = edits.fitMode;
  controls.rotate.value = String(edits.rotate);
  controls.flipH.checked = edits.flipH;
  controls.flipV.checked = edits.flipV;
  controls.brightness.value = String(edits.brightness);
  controls.contrast.value = String(edits.contrast);
  controls.saturation.value = String(edits.saturation);
  controls.grayscale.value = String(edits.grayscale);
  controls.format.value = edits.format;
  controls.quality.value = String(Math.round(edits.quality * 100));
  if (fileNameInput) fileNameInput.value = activeImage.customName || "";
  if (tagsInput) tagsInput.value = (activeImage.tags || []).join(", ");

  updateRangeLabels();
  updateQualityVisibility();
  state.syncingControls = false;
}

function updateQualityVisibility() {
  const hasActive = Boolean(getActiveImage());
  const isPng = controls.format.value === "image/png";
  if (qualityControl) qualityControl.hidden = isPng;
  if (controls.quality) controls.quality.disabled = isPng || !hasActive;
  if (controls.format) controls.format.disabled = !hasActive;
}

function updateRangeLabels() {
  ["brightness", "contrast", "saturation", "grayscale", "quality"].forEach((id) => {
    const el = document.getElementById(`${id}Value`);
    if (el) el.textContent = `${controls[id].value}%`;
  });
}

function readEditsFromControls() {
  return normalizeEditOptions({
    targetWidth: controls.targetWidth.value,
    targetHeight: controls.targetHeight.value,
    fitMode: controls.fitMode.value,
    rotate: controls.rotate.value,
    flipH: controls.flipH.checked,
    flipV: controls.flipV.checked,
    brightness: controls.brightness.value,
    contrast: controls.contrast.value,
    saturation: controls.saturation.value,
    grayscale: controls.grayscale.value,
    format: controls.format.value,
    quality: Number(controls.quality.value) / 100,
  });
}

function updateActiveImageEdits() {
  if (state.syncingControls) return;

  const activeImage = getActiveImage();
  if (!activeImage) return;

  activeImage.edits = readEditsFromControls();

  updateRangeLabels();
  updateQualityVisibility();
  applyPreviewToCard(activeImage);
  queueSaveImages();
}

/**
 * Rename a marked image. `commit` rewrites focused fields to the sanitized name.
 */
function renameImage(imageId, rawValue, { commit = false } = {}) {
  const image = state.images.find((img) => img.id === imageId);
  if (!image) return;

  image.customName = normalizeCustomName(rawValue);

  const display = image.customName || image.pageTitle || image.url;

  if (imageId === state.activeImageId) {
    activeImageName.textContent = display;
    if (fileNameInput && document.activeElement !== fileNameInput) {
      fileNameInput.value = image.customName;
    } else if (fileNameInput && commit && document.activeElement === fileNameInput) {
      fileNameInput.value = image.customName;
    }
  }

  const card = state.cardElements.get(imageId);
  const titleEl = card?.querySelector('[data-role="title"]');
  if (titleEl && document.activeElement !== titleEl) {
    titleEl.value = image.customName;
  } else if (titleEl && commit && document.activeElement === titleEl) {
    titleEl.value = image.customName;
  }
  if (card) {
    card.setAttribute("aria-label", display);
  }

  queueSaveImages();
}

function updateActiveFileName({ commit = false } = {}) {
  if (state.syncingControls) return;
  const activeImage = getActiveImage();
  if (!activeImage || !fileNameInput) return;
  renameImage(activeImage.id, fileNameInput.value, { commit });
}

function updateActiveTags() {
  if (state.syncingControls) return;
  const activeImage = getActiveImage();
  if (!activeImage || !tagsInput) return;

  activeImage.tags = tagsInput.value
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 12);

  applyPreviewToCard(activeImage);
  queueSaveImages();
}

function render() {
  renderGrid(grid, emptyState, controls, handlers);
  syncControlsToActiveImage();
  updateSummary(summary, controls);
}

async function loadImages({ preserveSelection = false } = {}) {
  const previousSelected = preserveSelection ? new Set(state.selected) : null;
  const previousActive = state.activeImageId;

  state.isSyncingFromStorage = true;
  state.images = await getMarkedImages();

  if (preserveSelection && previousSelected) {
    state.selected = new Set(
      [...previousSelected].filter((id) => state.images.some((img) => img.id === id))
    );
    state.images.forEach((image) => {
      if (!previousSelected.has(image.id) && !state.selected.has(image.id)) {
        const wasKnown = previousSelected.size > 0;
        if (!wasKnown) state.selected.add(image.id);
      }
    });
    if (state.images.some((img) => img.id === previousActive)) {
      state.activeImageId = previousActive;
    } else {
      state.activeImageId = state.images[0]?.id || null;
    }
  } else {
    state.selected = new Set(state.images.map((image) => image.id));
    state.activeImageId = state.images[0]?.id || null;
  }

  for (const id of [...state.dimensions.keys()]) {
    if (!state.images.some((img) => img.id === id)) {
      state.dimensions.delete(id);
      state.loadErrors.delete(id);
      state.cardElements.delete(id);
    }
  }

  state.isSyncingFromStorage = false;
  render();
}

async function saveImages() {
  state.suppressStorageReload = true;
  state.isSyncingFromStorage = true;
  try {
    await setMarkedImages(state.images);
  } finally {
    state.isSyncingFromStorage = false;
    setTimeout(() => {
      state.suppressStorageReload = false;
    }, 100);
  }
}

function queueSaveImages() {
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(saveImages, 250);
}

function showConfirmDialog({ title, message }) {
  return new Promise((resolve) => {
    const backdrop = document.createElement("div");
    backdrop.className = "dialog-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");

    const dialog = document.createElement("div");
    dialog.className = "dialog";

    const h3 = document.createElement("h3");
    h3.textContent = title;
    const p = document.createElement("p");
    p.textContent = message;

    const actions = document.createElement("div");
    actions.className = "dialog-actions";

    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "Cancel";

    const confirm = document.createElement("button");
    confirm.type = "button";
    confirm.className = "primary danger";
    confirm.textContent = "Remove";
    confirm.style.background = "var(--danger)";
    confirm.style.borderColor = "var(--danger)";
    confirm.style.color = "#fff";

    const close = (result) => {
      backdrop.remove();
      resolve(result);
    };

    cancel.addEventListener("click", () => close(false));
    confirm.addEventListener("click", () => close(true));
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) close(false);
    });
    backdrop.addEventListener("keydown", (event) => {
      if (event.key === "Escape") close(false);
    });

    actions.append(cancel, confirm);
    dialog.append(h3, p, actions);
    backdrop.appendChild(dialog);
    document.body.appendChild(backdrop);
    confirm.focus();
  });
}

async function confirmAndRemove(ids) {
  if (!ids.length) return;

  const unique = [...new Set(ids)];
  if (unique.length > 1) {
    const ok = await showConfirmDialog({
      title: "Remove selected images?",
      message: `Remove ${unique.length} images from your marked list? This cannot be undone.`,
    });
    if (!ok) return;
  } else if (unique.length === 1) {
    const ok = await showConfirmDialog({
      title: "Remove image?",
      message: "Remove this image from your marked list?",
    });
    if (!ok) return;
  }

  await removeImages(unique);
}

async function removeImages(ids) {
  const idSet = new Set(ids);
  state.images = state.images.filter((image) => !idSet.has(image.id));
  ids.forEach((id) => {
    state.selected.delete(id);
    state.dimensions.delete(id);
    state.loadErrors.delete(id);
    const card = state.cardElements.get(id);
    if (card) card.remove();
    state.cardElements.delete(id);
  });

  if (!state.images.some((image) => image.id === state.activeImageId)) {
    state.activeImageId = state.images[0]?.id || null;
  }

  await saveImages();
  render();
  setStatus(`Removed ${ids.length} image${ids.length === 1 ? "" : "s"}.`, "success");
}

function getCardImageElement(imageId) {
  const card = state.cardElements.get(imageId);
  return card?.querySelector("img") || null;
}

async function downloadSelectedImages() {
  const selectedImages = getFilteredImages(controls).filter((image) =>
    state.selected.has(image.id)
  );

  if (!selectedImages.length) {
    setStatus("No visible selected images to download.", "error");
    return;
  }

  const settings = await getSettings();
  const localSettings = await getLocalSettings();
  localSettingsCache = localSettings;

  let completed = 0;
  let totalBytes = 0;
  let tinifiedCount = 0;
  let wasmCount = 0;
  const failures = [];
  failedList.textContent = "";
  failedList.hidden = true;

  const downloadBtn = document.getElementById("downloadAll");
  downloadBtn.disabled = true;

  for (const image of selectedImages) {
    const options = getImageEditOptions(image);
    setStatus(`Encoding ${completed + failures.length + 1} of ${selectedImages.length}…`);

    try {
      const fallbackImg = getCardImageElement(image.id);
      const result = await createEditedImageBlob(
        image,
        options,
        fallbackImg,
        localSettings
      );
      const extension = getExtension(result.format);
      const objectUrl = URL.createObjectURL(result.blob);
      const filename = buildExportFilename(image, settings, extension);
      await downloadBlobUrl(objectUrl, filename);
      totalBytes += result.bytes;
      if (result.tinified) tinifiedCount += 1;
      if (result.encoder === "wasm") wasmCount += 1;
      completed += 1;
    } catch (error) {
      console.error("Failed to export image:", image.url, error);
      failures.push({ url: image.url, reason: error.message || "Unknown error" });
    }
  }

  downloadBtn.disabled = false;

  const details = [
    completed > 0 ? formatBytes(totalBytes) : null,
    wasmCount > 0 ? `${wasmCount} WASM` : null,
    tinifiedCount > 0 ? `${tinifiedCount} TinyPNG` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  if (failures.length) {
    failedList.hidden = false;
    failures.forEach((failure) => {
      const li = document.createElement("li");
      li.textContent = failure.url;
      li.title = failure.reason;
      failedList.appendChild(li);
    });
    setStatus(
      `Downloaded ${completed}${details ? ` (${details})` : ""}; ${failures.length} failed. Try “Download original” for blocked URLs.`,
      "error"
    );
  } else {
    setStatus(
      `Downloaded ${completed} image${completed === 1 ? "" : "s"}${details ? ` · ${details}` : ""}.`,
      "success"
    );
  }
}

async function downloadOriginalActive() {
  const activeImage = getActiveImage();
  if (!activeImage) return;

  const settings = await getSettings();
  try {
    setStatus("Downloading original…");
    const filename = buildDownloadPath(activeImage.url, settings, {
      extension: extensionFromUrl(activeImage.url),
      unique: activeImage.id.slice(0, 8),
      customName: activeImage.customName || "",
    });
    await downloadAndWait({ url: activeImage.url, filename, saveAs: false });
    setStatus("Original download started.", "success");
  } catch (error) {
    setStatus(error.message || "Could not download original.", "error");
  }
}

async function copyOriginalUrl() {
  const activeImage = getActiveImage();
  if (!activeImage) return;
  try {
    await navigator.clipboard.writeText(activeImage.url);
    setStatus("Image URL copied.", "success");
  } catch {
    setStatus("Could not copy URL.", "error");
  }
}

function bindControls() {
  const filterInputs = [
    controls.orientationFilter,
    controls.minWidth,
    controls.minHeight,
    controls.tagFilter,
    controls.sortBy,
  ];

  filterInputs.forEach((control) => {
    if (!control) return;
    control.addEventListener("input", scheduleRender);
    control.addEventListener("change", scheduleRender);
  });

  controls.search.addEventListener("input", () => {
    clearTimeout(state.searchDebounce);
    state.searchDebounce = setTimeout(scheduleRender, 150);
  });

  editControlIds.forEach((id) => {
    if (!controls[id]) return;
    controls[id].addEventListener("input", updateActiveImageEdits);
    controls[id].addEventListener("change", updateActiveImageEdits);
  });

  if (fileNameInput) {
    fileNameInput.addEventListener("input", () => updateActiveFileName({ commit: false }));
    fileNameInput.addEventListener("change", () => updateActiveFileName({ commit: true }));
    fileNameInput.addEventListener("blur", () => updateActiveFileName({ commit: true }));
  }

  if (tagsInput) {
    tagsInput.addEventListener("change", updateActiveTags);
    tagsInput.addEventListener("blur", updateActiveTags);
  }

  document.getElementById("resetActive").addEventListener("click", () => {
    const activeImage = getActiveImage();
    if (!activeImage) return;
    activeImage.edits = normalizeEditOptions();
    const preset = document.getElementById("aspectPreset");
    if (preset) preset.value = "";
    syncControlsToActiveImage();
    applyPreviewToCard(activeImage);
    queueSaveImages();
    setStatus("Edits reset for this image.", "success");
  });

  const aspectPreset = document.getElementById("aspectPreset");
  if (aspectPreset) {
    aspectPreset.addEventListener("change", () => {
      if (state.syncingControls || !getActiveImage()) return;
      const value = aspectPreset.value;
      if (!value) return;
      const [w, h] = value.split("x").map(Number);
      if (!w || !h) return;
      controls.targetWidth.value = String(w);
      controls.targetHeight.value = String(h);
      if (controls.fitMode.value === "stretch") {
        controls.fitMode.value = "cover";
      }
      updateActiveImageEdits();
    });
  }

  document.getElementById("reload").addEventListener("click", () =>
    loadImages({ preserveSelection: true })
  );
  document.getElementById("downloadAll").addEventListener("click", downloadSelectedImages);
  document.getElementById("downloadOriginal").addEventListener("click", downloadOriginalActive);
  document.getElementById("copyOriginal").addEventListener("click", copyOriginalUrl);

  document.getElementById("selectVisible").addEventListener("click", () => {
    getFilteredImages(controls).forEach((image) => state.selected.add(image.id));
    render();
  });

  document.getElementById("clearVisible").addEventListener("click", () => {
    getFilteredImages(controls).forEach((image) => state.selected.delete(image.id));
    render();
  });

  tinypngEnabledInput?.addEventListener("change", () => {
    syncTinypngUi();
    setSettingsStatus("");
  });

  saveSettingsBtn?.addEventListener("click", () => {
    persistSidebarSettings();
  });

  downloadFolderInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      persistSidebarSettings();
    }
  });

  tinypngApiKeyInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      persistSidebarSettings();
    }
  });

  document.getElementById("removeSelected").addEventListener("click", () => {
    const ids = getFilteredImages(controls)
      .filter((image) => state.selected.has(image.id))
      .map((image) => image.id);
    confirmAndRemove(ids);
  });

  document.addEventListener("keydown", (event) => {
    const tag = event.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

    const visible = getFilteredImages(controls);
    const index = visible.findIndex((image) => image.id === state.activeImageId);

    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      if (index >= 0 && index < visible.length - 1) {
        event.preventDefault();
        setActiveImage(visible[index + 1].id);
        state.cardElements.get(visible[index + 1].id)?.focus();
      }
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      if (index > 0) {
        event.preventDefault();
        setActiveImage(visible[index - 1].id);
        state.cardElements.get(visible[index - 1].id)?.focus();
      }
    }
    if ((event.key === "Delete" || event.key === "Backspace") && state.activeImageId) {
      event.preventDefault();
      confirmAndRemove([state.activeImageId]);
    }
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local") {
      if (changes.tinypngEnabled || changes.tinypngApiKey) {
        // Keep form + export hint in sync when options page (or another tab) saves.
        if (
          document.activeElement !== tinypngEnabledInput &&
          document.activeElement !== tinypngApiKeyInput
        ) {
          loadSidebarSettings();
        } else {
          refreshExportHint();
        }
      }
      if (changes.markedImages) {
        if (state.isSyncingFromStorage || state.suppressStorageReload) return;
        loadImages({ preserveSelection: true });
      }
    }
    if (areaName === "sync" && changes.downloadFolder) {
      if (document.activeElement !== downloadFolderInput) {
        loadSidebarSettings();
      }
    }
  });
}

bindControls();
loadSidebarSettings();
loadImages();

// Expose for debugging
window.__snapgrab = {
  state,
  hasCustomEdits,
  hasVisualEdits,
  DEFAULT_EDIT_OPTIONS,
};
