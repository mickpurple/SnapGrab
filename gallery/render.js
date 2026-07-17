import {
  getPreviewFrameSize,
  getTargetSizeForEdits,
  hasVisualEdits,
  normalizeEditOptions,
  renderPreviewCanvas,
} from "../shared/edits.js";
import { getExtension } from "../shared/path.js";
import { hasDimensionFilters, getFilteredImages } from "./filters.js";
import { state } from "./state.js";

function cssEscape(value) {
  if (window.CSS && CSS.escape) return CSS.escape(value);
  return String(value).replace(/"/g, '\\"');
}

export function getImageEditOptions(image) {
  image.edits = normalizeEditOptions(image.edits);
  return image.edits;
}

export function formatMeta(image) {
  const dimensions = state.dimensions.get(image.id);
  const edits = getImageEditOptions(image);

  if (state.loadErrors.has(image.id)) {
    return "Could not load preview";
  }

  const sourceText = dimensions ? `${dimensions.width} × ${dimensions.height}` : "Loading size…";
  const exportSize = dimensions
    ? getTargetSizeForEdits(dimensions.width, dimensions.height, edits)
    : null;
  const exportText = exportSize
    ? `Export ${exportSize.width} × ${exportSize.height}`
    : "Export";
  const formatLabel = getExtension(edits.format).toUpperCase();
  const qualityLabel = edits.format === "image/png" ? "PNG" : `${Math.round(edits.quality * 100)}%`;
  const editedText = hasVisualEdits(edits) ? "Edited" : "No edits";

  return `${sourceText} · ${exportText} · ${formatLabel} ${qualityLabel} · ${editedText}`;
}

export function createCardShell(image, handlers) {
  const card = document.createElement("article");
  card.className = "image-card";
  card.dataset.imageId = image.id;
  card.tabIndex = 0;
  card.setAttribute("role", "button");
  card.setAttribute("aria-pressed", "false");
  card.setAttribute("aria-label", image.customName || image.pageTitle || image.url);

  card.addEventListener("click", (event) => {
    if (event.target.closest("button, input, label, a")) return;
    handlers.onActivate(image.id);
  });

  card.addEventListener("keydown", (event) => {
    if (event.target !== card) return;
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      handlers.onActivate(image.id);
    }
    if (event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      handlers.onToggleSelect?.(image.id);
    }
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      event.stopPropagation();
      handlers.onRemove([image.id]);
    }
  });

  const thumb = document.createElement("div");
  thumb.className = "thumb";

  const editedBadge = document.createElement("span");
  editedBadge.className = "edited-badge";
  editedBadge.dataset.role = "edited-badge";
  editedBadge.textContent = "Edited";
  editedBadge.hidden = true;

  const frame = document.createElement("div");
  frame.className = "preview-frame";

  const img = document.createElement("img");
  img.alt = image.pageTitle || "Marked image";
  img.loading = "lazy";
  img.decoding = "async";
  img.referrerPolicy = "no-referrer";

  const canvas = document.createElement("canvas");
  canvas.className = "preview-canvas";
  canvas.hidden = true;

  const broken = document.createElement("div");
  broken.className = "broken-placeholder";
  broken.hidden = true;
  broken.innerHTML = `<span>Preview unavailable</span>`;
  const retryBtn = document.createElement("button");
  retryBtn.type = "button";
  retryBtn.textContent = "Retry";
  retryBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    state.loadErrors.delete(image.id);
    broken.hidden = true;
    img.src = "";
    img.src = image.url;
  });
  broken.appendChild(retryBtn);

  const handleImageLoad = () => {
    state.loadErrors.delete(image.id);
    card.classList.remove("broken");
    broken.hidden = true;

    const hadDimensions = state.dimensions.has(image.id);
    state.dimensions.set(image.id, {
      width: img.naturalWidth,
      height: img.naturalHeight,
    });

    if (!hadDimensions && hasDimensionFilters(handlers.controls)) {
      handlers.onNeedsRerender();
      return;
    }

    applyPreviewToCard(image);
    handlers.onSummary();
  };

  img.addEventListener("load", handleImageLoad);
  img.addEventListener("error", () => {
    state.loadErrors.add(image.id);
    card.classList.add("broken");
    broken.hidden = false;
    canvas.hidden = true;
    const metaNode = card.querySelector(".meta");
    if (metaNode) metaNode.textContent = "Could not load preview";
    handlers.onSummary();
  });

  img.src = image.url;
  frame.append(img, canvas);
  thumb.append(editedBadge, frame, broken);

  const body = document.createElement("div");
  body.className = "card-body";

  const checkLabel = document.createElement("label");
  checkLabel.className = "check-row";
  checkLabel.style.marginTop = "0";
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.className = "select-checkbox";
  checkbox.checked = state.selected.has(image.id);
  checkbox.addEventListener("change", () => {
    if (checkbox.checked) state.selected.add(image.id);
    else state.selected.delete(image.id);
    handlers.onSummary();
  });
  checkLabel.append(checkbox, document.createTextNode(" Selected"));

  const title = document.createElement("input");
  title.type = "text";
  title.className = "card-title";
  title.dataset.role = "title";
  title.value = image.customName || "";
  title.placeholder = image.pageTitle || "Default name";
  title.title = "Click to rename. Leave blank for the default download name.";
  title.setAttribute("aria-label", "File name");
  title.autocomplete = "off";
  title.spellcheck = false;

  let nameBeforeEdit = image.customName || "";
  title.addEventListener("focus", () => {
    nameBeforeEdit = image.customName || "";
    handlers.onActivate(image.id);
  });
  title.addEventListener("input", () => {
    handlers.onRename?.(image.id, title.value, { commit: false });
  });
  title.addEventListener("change", () => {
    handlers.onRename?.(image.id, title.value, { commit: true });
  });
  title.addEventListener("blur", () => {
    handlers.onRename?.(image.id, title.value, { commit: true });
  });
  title.addEventListener("keydown", (event) => {
    // Keep typing keys from bubbling to card shortcuts (Delete, arrows).
    event.stopPropagation();
    if (event.key === "Enter") {
      event.preventDefault();
      title.blur();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      title.value = nameBeforeEdit;
      handlers.onRename?.(image.id, nameBeforeEdit, { commit: true });
      title.blur();
    }
  });

  const meta = document.createElement("div");
  meta.className = "meta";
  meta.textContent = formatMeta(image);

  const tags = document.createElement("div");
  tags.className = "tags";
  tags.dataset.role = "tags";

  const actions = document.createElement("div");
  actions.className = "card-actions";

  const openBtn = document.createElement("button");
  openBtn.type = "button";
  openBtn.textContent = "Source";
  openBtn.title = "Open page where image was found";
  openBtn.addEventListener("click", () => {
    const url = image.pageUrl || image.url;
    if (url) chrome.tabs.create({ url });
  });

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "danger";
  removeButton.textContent = "Remove";
  removeButton.addEventListener("click", () => handlers.onRemove([image.id]));

  actions.append(openBtn, removeButton);
  body.append(checkLabel, title, meta, tags, actions);
  card.append(thumb, body);

  state.cardElements.set(image.id, card);
  updateCardTags(card, image);
  applyPreviewToCard(image);

  if (img.complete && img.naturalWidth) {
    handleImageLoad();
  }

  return card;
}

export function updateCardTags(card, image) {
  const tagsEl = card.querySelector('[data-role="tags"]');
  if (!tagsEl) return;
  const tags = image.tags || [];
  const key = tags.join("\0");
  if (tagsEl.dataset.tagsKey === key) return;
  tagsEl.dataset.tagsKey = key;
  tagsEl.textContent = "";
  tags.forEach((tag) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tag";
    btn.dataset.tag = tag;
    btn.textContent = tag;
    btn.title = `Filter by tag “${tag}”`;
    tagsEl.appendChild(btn);
  });
}

export function applyPreviewToCard(image) {
  const card = state.cardElements.get(image.id) ||
    document.querySelector(`[data-image-id="${cssEscape(image.id)}"]`);
  if (!card) return;

  const dimensions = state.dimensions.get(image.id);
  const edits = getImageEditOptions(image);
  const frame = card.querySelector(".preview-frame");
  const img = card.querySelector("img");
  const canvas = card.querySelector(".preview-canvas");
  const meta = card.querySelector(".meta");
  const editedBadge = card.querySelector('[data-role="edited-badge"]');

  if (frame) {
    const previewSize = getPreviewFrameSize(dimensions, edits);
    frame.style.setProperty("--preview-width", `${previewSize.width}%`);
    frame.style.setProperty("--preview-height", `${previewSize.height}%`);
  }

  if (img?.complete && img.naturalWidth && canvas && !state.loadErrors.has(image.id)) {
    try {
      renderPreviewCanvas(img, canvas, edits);
      canvas.hidden = false;
      frame?.classList.remove("preview-fallback");
    } catch (error) {
      console.error("Failed to render live preview:", error);
      canvas.hidden = true;
      frame?.classList.add("preview-fallback");
      img.style.objectFit = edits.fitMode === "stretch" ? "fill" : edits.fitMode;
      img.style.filter = [
        `brightness(${edits.brightness}%)`,
        `contrast(${edits.contrast}%)`,
        `saturate(${edits.saturation}%)`,
        `grayscale(${edits.grayscale}%)`,
      ].join(" ");
      img.style.transform = `rotate(${edits.rotate}deg) scale(${edits.flipH ? -1 : 1}, ${edits.flipV ? -1 : 1})`;
    }
  }

  if (meta) meta.textContent = formatMeta(image);
  if (editedBadge) editedBadge.hidden = !hasVisualEdits(edits);
  updateCardTags(card, image);

  const titleEl = card.querySelector('[data-role="title"]');
  if (titleEl && document.activeElement !== titleEl) {
    titleEl.value = image.customName || "";
    titleEl.placeholder = image.pageTitle || "Default name";
  }

  card.setAttribute("aria-label", image.customName || image.pageTitle || image.url);

  const checkbox = card.querySelector(".select-checkbox");
  if (checkbox) checkbox.checked = state.selected.has(image.id);

  const isActive = image.id === state.activeImageId;
  card.classList.toggle("active", isActive);
  card.setAttribute("aria-pressed", isActive ? "true" : "false");
}

/**
 * Incremental render: reuse card DOM nodes when possible.
 */
export function renderGrid(grid, emptyState, controls, handlers) {
  const visibleImages = getFilteredImages(controls);
  const visibleIds = new Set(visibleImages.map((i) => i.id));

  if (visibleImages.length && !visibleImages.some((image) => image.id === state.activeImageId)) {
    state.activeImageId = visibleImages[0].id;
  } else if (!visibleImages.length) {
    state.activeImageId = null;
  }

  // Remove cards no longer visible
  for (const [id, card] of state.cardElements) {
    if (!visibleIds.has(id)) {
      card.remove();
      state.cardElements.delete(id);
    }
  }

  visibleImages.forEach((image, index) => {
    let card = state.cardElements.get(image.id);
    if (!card) {
      card = createCardShell(image, handlers);
    } else {
      applyPreviewToCard(image);
    }

    const current = grid.children[index];
    if (current !== card) {
      grid.insertBefore(card, current || null);
    }
  });

  // Clean orphaned nodes
  [...grid.children].forEach((child) => {
    const id = child.dataset.imageId;
    if (!id || !visibleIds.has(id)) child.remove();
  });

  updateEmptyState(emptyState, visibleImages.length);
  return visibleImages;
}

export function updateEmptyState(emptyState, visibleCount) {
  const messageEl = emptyState.querySelector(".empty-message");
  const clearBtn = emptyState.querySelector("#emptyClearFilters");

  if (state.images.length === 0) {
    if (messageEl) {
      messageEl.innerHTML =
        'Add images from any page by right-clicking an image and choosing <strong>Add to SnapGrab</strong>.';
    } else {
      emptyState.textContent =
        "Add images from any page by right-clicking an image and choosing Add to SnapGrab.";
    }
    if (clearBtn) clearBtn.hidden = true;
    emptyState.hidden = false;
  } else if (visibleCount === 0) {
    if (messageEl) {
      messageEl.textContent = "No marked images match the current filters.";
    } else {
      emptyState.textContent = "No marked images match the current filters.";
    }
    if (clearBtn) clearBtn.hidden = false;
    emptyState.hidden = false;
  } else {
    emptyState.hidden = true;
  }
}

export function updateSummary(summaryEl, controls) {
  const visibleImages = getFilteredImages(controls);
  const selectedVisibleCount = visibleImages.filter((image) => state.selected.has(image.id)).length;
  const loadingCount = visibleImages.filter(
    (image) => !state.dimensions.has(image.id) && !state.loadErrors.has(image.id)
  ).length;

  let text = `${visibleImages.length} visible · ${selectedVisibleCount} selected · ${state.images.length} marked total`;
  if (loadingCount > 0) {
    text += ` · ${loadingCount} loading size`;
  }
  summaryEl.textContent = text;
  return visibleImages;
}

export { DEFAULT_EDIT_OPTIONS } from "../shared/constants.js";
