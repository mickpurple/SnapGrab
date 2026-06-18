const DEFAULT_SETTINGS = {
  downloadFolder: "SnapGrabbed",
  filePrefix: "sg",
};

const DEFAULT_EDIT_OPTIONS = {
  targetWidth: null,
  targetHeight: null,
  fitMode: "contain",
  rotate: 0,
  flipH: false,
  flipV: false,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  grayscale: 0,
  format: "image/jpeg",
  quality: 0.92,
};

const MARKED_IMAGES_KEY = "markedImages";
const state = {
  images: [],
  selected: new Set(),
  dimensions: new Map(),
  activeImageId: null,
  syncingControls: false,
  saveTimer: null,
  isSyncingFromStorage: false,
};

const grid = document.getElementById("imageGrid");
const emptyState = document.getElementById("emptyState");
const summary = document.getElementById("summary");
const statusText = document.getElementById("status");
const activeImageName = document.getElementById("activeImageName");

const controls = {
  search: document.getElementById("search"),
  orientationFilter: document.getElementById("orientationFilter"),
  minWidth: document.getElementById("minWidth"),
  minHeight: document.getElementById("minHeight"),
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

function storageGet(area, defaults) {
  return new Promise((resolve) => chrome.storage[area].get(defaults, resolve));
}

function storageSet(area, values) {
  return new Promise((resolve) => chrome.storage[area].set(values, resolve));
}

function downloadFile(options) {
  return new Promise((resolve, reject) => {
    chrome.downloads.download(options, (downloadId) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(downloadId);
      }
    });
  });
}

function safePathPart(value, fallback) {
  const cleaned = String(value || "")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ");

  return cleaned || fallback;
}

function getExtension(mimeType) {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  return "jpg";
}

function normalizeEditOptions(edits = {}) {
  return {
    targetWidth: positiveNumberOrNull(edits.targetWidth),
    targetHeight: positiveNumberOrNull(edits.targetHeight),
    fitMode: ["contain", "cover", "stretch"].includes(edits.fitMode)
      ? edits.fitMode
      : DEFAULT_EDIT_OPTIONS.fitMode,
    rotate: [0, 90, 180, 270].includes(Number(edits.rotate)) ? Number(edits.rotate) : 0,
    flipH: Boolean(edits.flipH),
    flipV: Boolean(edits.flipV),
    brightness: boundedNumber(edits.brightness, 50, 150, DEFAULT_EDIT_OPTIONS.brightness),
    contrast: boundedNumber(edits.contrast, 50, 150, DEFAULT_EDIT_OPTIONS.contrast),
    saturation: boundedNumber(edits.saturation, 0, 200, DEFAULT_EDIT_OPTIONS.saturation),
    grayscale: boundedNumber(edits.grayscale, 0, 100, DEFAULT_EDIT_OPTIONS.grayscale),
    format: ["image/jpeg", "image/png", "image/webp"].includes(edits.format)
      ? edits.format
      : DEFAULT_EDIT_OPTIONS.format,
    quality: boundedNumber(edits.quality, 0.1, 1, DEFAULT_EDIT_OPTIONS.quality),
  };
}

function positiveNumberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function boundedNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function getImageEditOptions(image) {
  image.edits = normalizeEditOptions(image.edits);
  return image.edits;
}

function getActiveImage() {
  return state.images.find((image) => image.id === state.activeImageId) || null;
}

function getVisibleImages() {
  const search = controls.search.value.trim().toLowerCase();
  const orientation = controls.orientationFilter.value;
  const minWidth = Number(controls.minWidth.value) || 0;
  const minHeight = Number(controls.minHeight.value) || 0;

  return state.images.filter((image) => {
    const dimensions = state.dimensions.get(image.id);
    const haystack = `${image.url} ${image.pageUrl} ${image.pageTitle}`.toLowerCase();

    if (search && !haystack.includes(search)) return false;
    if (dimensions) {
      if (minWidth && dimensions.width < minWidth) return false;
      if (minHeight && dimensions.height < minHeight) return false;

      const imageOrientation =
        Math.abs(dimensions.width - dimensions.height) <= 2
          ? "square"
          : dimensions.width > dimensions.height
            ? "landscape"
            : "portrait";

      if (orientation !== "all" && imageOrientation !== orientation) return false;
    }

    return true;
  });
}

function updateSummary() {
  const visibleImages = getVisibleImages();
  const selectedVisibleCount = visibleImages.filter((image) => state.selected.has(image.id)).length;
  summary.textContent = `${visibleImages.length} visible, ${selectedVisibleCount} selected, ${state.images.length} marked total`;

  if (state.images.length === 0) {
    emptyState.textContent =
      "Add images from any page by right-clicking an image and choosing SnapGrab, then Add to marked list.";
    emptyState.hidden = false;
  } else if (visibleImages.length === 0) {
    emptyState.textContent = "No marked images match the current filters.";
    emptyState.hidden = false;
  } else {
    emptyState.hidden = true;
  }
}

function render() {
  const visibleImages = getVisibleImages();

  if (visibleImages.length && !visibleImages.some((image) => image.id === state.activeImageId)) {
    state.activeImageId = visibleImages[0].id;
  } else if (!visibleImages.length) {
    state.activeImageId = null;
  }

  grid.textContent = "";

  visibleImages.forEach((image) => {
    const card = document.createElement("article");
    card.className = image.id === state.activeImageId ? "image-card active" : "image-card";
    card.dataset.imageId = image.id;
    card.addEventListener("click", (event) => {
      if (event.target.closest("button, input, label")) return;
      setActiveImage(image.id);
    });

    const thumb = document.createElement("div");
    thumb.className = "thumb";

    const frame = document.createElement("div");
    frame.className = "preview-frame";

    const img = document.createElement("img");
    img.alt = image.pageTitle || "Marked image";
    img.loading = "eager";

    const canvas = document.createElement("canvas");
    canvas.className = "preview-canvas";

    const handleImageLoad = () => {
      const hadDimensions = state.dimensions.has(image.id);
      state.dimensions.set(image.id, {
        width: img.naturalWidth,
        height: img.naturalHeight,
      });

      if (!hadDimensions && hasDimensionFilters()) {
        render();
        return;
      }

      applyPreviewToCard(image);
      updateSummary();
    };

    img.addEventListener("load", handleImageLoad);
    img.addEventListener("error", () => {
      const metaNode = card.querySelector(".meta");
      if (metaNode) {
        metaNode.textContent = "Could not load preview";
      }
    });
    img.src = image.url;
    frame.append(img, canvas);
    thumb.appendChild(frame);

    const body = document.createElement("div");
    body.className = "card-body";

    const checkLabel = document.createElement("label");
    checkLabel.className = "check-row";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = state.selected.has(image.id);
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) {
        state.selected.add(image.id);
      } else {
        state.selected.delete(image.id);
      }
      updateSummary();
    });
    checkLabel.append(checkbox, document.createTextNode("Selected"));

    const title = document.createElement("div");
    title.className = "card-title";
    title.title = image.url;
    title.textContent = image.pageTitle || image.url;

    const meta = document.createElement("div");
    meta.className = "meta";
    meta.textContent = formatMeta(image);

    const actions = document.createElement("div");
    actions.className = "card-actions";

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => setActiveImage(image.id));

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "danger";
    removeButton.textContent = "Remove";
    removeButton.addEventListener("click", () => removeImages([image.id]));

    actions.append(editButton, removeButton);
    body.append(checkLabel, title, meta, actions);
    card.append(thumb, body);
    grid.appendChild(card);
    applyPreviewToCard(image);

    if (img.complete && img.naturalWidth) {
      handleImageLoad();
    }
  });

  syncControlsToActiveImage();
  updateSummary();
}

function formatMeta(image) {
  const dimensions = state.dimensions.get(image.id);
  const edits = getImageEditOptions(image);
  const sourceText = dimensions ? `${dimensions.width} x ${dimensions.height}` : "Loading size";
  const exportSize = dimensions ? getTargetSizeForEdits(dimensions.width, dimensions.height, edits) : null;
  const exportText = exportSize ? `Export ${exportSize.width} x ${exportSize.height}` : "Export original";
  const editedText = hasCustomEdits(edits) ? "Edited" : "Original";

  return `${sourceText} | ${exportText} | ${editedText}`;
}

function hasCustomEdits(edits) {
  return (
    edits.targetWidth !== DEFAULT_EDIT_OPTIONS.targetWidth ||
    edits.targetHeight !== DEFAULT_EDIT_OPTIONS.targetHeight ||
    edits.fitMode !== DEFAULT_EDIT_OPTIONS.fitMode ||
    edits.rotate !== DEFAULT_EDIT_OPTIONS.rotate ||
    edits.flipH !== DEFAULT_EDIT_OPTIONS.flipH ||
    edits.flipV !== DEFAULT_EDIT_OPTIONS.flipV ||
    edits.brightness !== DEFAULT_EDIT_OPTIONS.brightness ||
    edits.contrast !== DEFAULT_EDIT_OPTIONS.contrast ||
    edits.saturation !== DEFAULT_EDIT_OPTIONS.saturation ||
    edits.grayscale !== DEFAULT_EDIT_OPTIONS.grayscale ||
    edits.format !== DEFAULT_EDIT_OPTIONS.format ||
    edits.quality !== DEFAULT_EDIT_OPTIONS.quality
  );
}

function hasDimensionFilters() {
  return (
    controls.orientationFilter.value !== "all" ||
    Boolean(Number(controls.minWidth.value)) ||
    Boolean(Number(controls.minHeight.value))
  );
}

function setActiveImage(id) {
  state.activeImageId = id;
  grid.querySelectorAll(".image-card").forEach((card) => {
    card.classList.toggle("active", card.dataset.imageId === id);
  });
  syncControlsToActiveImage();
}

function syncControlsToActiveImage() {
  const activeImage = getActiveImage();
  const disabled = !activeImage;

  state.syncingControls = true;
  editControlIds.forEach((id) => {
    controls[id].disabled = disabled;
  });
  document.getElementById("resetActive").disabled = disabled;

  if (!activeImage) {
    activeImageName.textContent = "Select an image";
    state.syncingControls = false;
    updateRangeLabels();
    return;
  }

  const edits = getImageEditOptions(activeImage);
  activeImageName.textContent = activeImage.pageTitle || activeImage.url;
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

  updateRangeLabels();
  state.syncingControls = false;
}

function updateActiveImageEdits() {
  if (state.syncingControls) return;

  const activeImage = getActiveImage();
  if (!activeImage) return;

  activeImage.edits = normalizeEditOptions({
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

  updateRangeLabels();
  applyPreviewToCard(activeImage);
  queueSaveImages();
}

function updateRangeLabels() {
  ["brightness", "contrast", "saturation", "grayscale", "quality"].forEach((id) => {
    document.getElementById(`${id}Value`).textContent = `${controls[id].value}%`;
  });
}

function applyPreviewToCard(image) {
  const card = grid.querySelector(`[data-image-id="${cssEscape(image.id)}"]`);
  if (!card) return;

  const dimensions = state.dimensions.get(image.id);
  const edits = getImageEditOptions(image);
  const frame = card.querySelector(".preview-frame");
  const img = card.querySelector("img");
  const canvas = card.querySelector(".preview-canvas");
  const meta = card.querySelector(".meta");

  if (frame) {
    const previewSize = getPreviewFrameSize(dimensions, edits);
    frame.style.setProperty("--preview-width", `${previewSize.width}%`);
    frame.style.setProperty("--preview-height", `${previewSize.height}%`);
  }

  if (img?.complete && img.naturalWidth && canvas) {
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
}

function cssEscape(value) {
  if (window.CSS && CSS.escape) return CSS.escape(value);
  return String(value).replace(/"/g, '\\"');
}

function getPreviewFrameSize(dimensions, edits) {
  const baseWidth = dimensions?.width || edits.targetWidth || 4;
  const baseHeight = dimensions?.height || edits.targetHeight || 3;
  const target = getTargetSizeForEdits(baseWidth, baseHeight, edits);
  const ratio = target.width / target.height;
  const containerRatio = 4 / 3;

  if (ratio >= containerRatio) {
    return {
      width: 100,
      height: Math.max(25, Math.min(100, (containerRatio / ratio) * 100)),
    };
  }

  return {
    width: Math.max(25, Math.min(100, (ratio / containerRatio) * 100)),
    height: 100,
  };
}

function renderPreviewCanvas(source, canvas, options) {
  const sourceWidth = source.naturalWidth || source.width;
  const sourceHeight = source.naturalHeight || source.height;
  const target = getTargetSizeForEdits(sourceWidth, sourceHeight, options);
  const scale = Math.min(1, 640 / Math.max(target.width, target.height));

  canvas.width = Math.max(1, Math.round(target.width * scale));
  canvas.height = Math.max(1, Math.round(target.height * scale));

  drawEditedImageToCanvas(source, sourceWidth, sourceHeight, canvas, options);
}

async function loadImages() {
  const data = await storageGet("local", { [MARKED_IMAGES_KEY]: [] });
  state.isSyncingFromStorage = true;
  state.images = data[MARKED_IMAGES_KEY].map((image) => ({
    ...image,
    edits: normalizeEditOptions(image.edits),
  }));
  state.selected = new Set(state.images.map((image) => image.id));
  state.activeImageId = state.images[0]?.id || null;
  state.isSyncingFromStorage = false;
  render();
}

async function saveImages() {
  state.isSyncingFromStorage = true;
  await storageSet("local", { [MARKED_IMAGES_KEY]: state.images });
  state.isSyncingFromStorage = false;
}

function queueSaveImages() {
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(saveImages, 250);
}

async function removeImages(ids) {
  const idSet = new Set(ids);
  state.images = state.images.filter((image) => !idSet.has(image.id));
  ids.forEach((id) => {
    state.selected.delete(id);
    state.dimensions.delete(id);
  });

  if (!state.images.some((image) => image.id === state.activeImageId)) {
    state.activeImageId = state.images[0]?.id || null;
  }

  await saveImages();
  render();
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("Could not create image file."));
        }
      },
      type,
      quality
    );
  });
}

async function createEditedImageBlob(image, options) {
  const response = await fetch(image.url, { credentials: "include" });
  if (!response.ok) {
    throw new Error(`Fetch failed with ${response.status}`);
  }

  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);
  const sourceWidth = bitmap.width;
  const sourceHeight = bitmap.height;
  const target = getTargetSizeForEdits(sourceWidth, sourceHeight, options);
  const outputCanvas = document.createElement("canvas");
  outputCanvas.width = target.width;
  outputCanvas.height = target.height;

  drawEditedImageToCanvas(bitmap, sourceWidth, sourceHeight, outputCanvas, options);
  bitmap.close();
  return canvasToBlob(outputCanvas, options.format, options.quality);
}

function drawEditedImageToCanvas(source, sourceWidth, sourceHeight, outputCanvas, options) {
  const rotated = options.rotate === 90 || options.rotate === 270;
  const rotatedWidth = rotated ? sourceHeight : sourceWidth;
  const rotatedHeight = rotated ? sourceWidth : sourceHeight;
  const workingCanvas = document.createElement("canvas");
  workingCanvas.width = rotatedWidth;
  workingCanvas.height = rotatedHeight;
  const workingContext = workingCanvas.getContext("2d");
  const outputContext = outputCanvas.getContext("2d");

  workingContext.save();
  workingContext.translate(rotatedWidth / 2, rotatedHeight / 2);
  workingContext.rotate((options.rotate * Math.PI) / 180);
  workingContext.scale(options.flipH ? -1 : 1, options.flipV ? -1 : 1);
  workingContext.filter = [
    `brightness(${options.brightness}%)`,
    `contrast(${options.contrast}%)`,
    `saturate(${options.saturation}%)`,
    `grayscale(${options.grayscale}%)`,
  ].join(" ");
  workingContext.drawImage(source, -sourceWidth / 2, -sourceHeight / 2);
  workingContext.restore();

  outputContext.clearRect(0, 0, outputCanvas.width, outputCanvas.height);
  if (options.format !== "image/png") {
    outputContext.fillStyle = "#ffffff";
    outputContext.fillRect(0, 0, outputCanvas.width, outputCanvas.height);
  }

  drawFittedImage(outputContext, workingCanvas, outputCanvas.width, outputCanvas.height, options.fitMode);
}

function getTargetSizeForEdits(width, height, options) {
  const rotated = options.rotate === 90 || options.rotate === 270;
  const baseWidth = rotated ? height : width;
  const baseHeight = rotated ? width : height;

  if (options.targetWidth && options.targetHeight) {
    return { width: options.targetWidth, height: options.targetHeight };
  }

  if (options.targetWidth) {
    return {
      width: options.targetWidth,
      height: Math.max(1, Math.round((baseHeight / baseWidth) * options.targetWidth)),
    };
  }

  if (options.targetHeight) {
    return {
      width: Math.max(1, Math.round((baseWidth / baseHeight) * options.targetHeight)),
      height: options.targetHeight,
    };
  }

  return { width: baseWidth, height: baseHeight };
}

function drawFittedImage(context, source, width, height, fitMode) {
  if (fitMode === "stretch") {
    context.drawImage(source, 0, 0, width, height);
    return;
  }

  const scale =
    fitMode === "cover"
      ? Math.max(width / source.width, height / source.height)
      : Math.min(width / source.width, height / source.height);
  const drawWidth = source.width * scale;
  const drawHeight = source.height * scale;
  const dx = (width - drawWidth) / 2;
  const dy = (height - drawHeight) / 2;

  context.drawImage(source, dx, dy, drawWidth, drawHeight);
}

async function downloadSelectedImages() {
  const selectedImages = getVisibleImages().filter((image) => state.selected.has(image.id));

  if (!selectedImages.length) {
    statusText.textContent = "No visible selected images to download.";
    return;
  }

  const settings = await storageGet("sync", DEFAULT_SETTINGS);
  const folder = safePathPart(settings.downloadFolder, DEFAULT_SETTINGS.downloadFolder);
  const prefix = safePathPart(settings.filePrefix, DEFAULT_SETTINGS.filePrefix);
  let completed = 0;
  let failed = 0;

  for (const image of selectedImages) {
    const options = getImageEditOptions(image);
    const extension = getExtension(options.format);
    statusText.textContent = `Preparing ${completed + failed + 1} of ${selectedImages.length}...`;

    try {
      const blob = await createEditedImageBlob(image, options);
      const objectUrl = URL.createObjectURL(blob);
      const filename = `${folder}/${prefix}-${String(completed + failed + 1).padStart(3, "0")}.${extension}`;

      await downloadFile({ url: objectUrl, filename, saveAs: false });
      setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
      completed += 1;
    } catch (error) {
      console.error("Failed to edit image:", image.url, error);
      failed += 1;
    }
  }

  statusText.textContent =
    failed > 0
      ? `Downloaded ${completed}; ${failed} could not be edited.`
      : `Downloaded ${completed} edited images.`;
}

function bindControls() {
  [
    controls.search,
    controls.orientationFilter,
    controls.minWidth,
    controls.minHeight,
  ].forEach((control) => {
    control.addEventListener("input", render);
    control.addEventListener("change", render);
  });

  editControlIds.forEach((id) => {
    controls[id].addEventListener("input", updateActiveImageEdits);
    controls[id].addEventListener("change", updateActiveImageEdits);
  });

  document.getElementById("resetActive").addEventListener("click", () => {
    const activeImage = getActiveImage();
    if (!activeImage) return;

    activeImage.edits = normalizeEditOptions();
    syncControlsToActiveImage();
    applyPreviewToCard(activeImage);
    queueSaveImages();
  });

  document.getElementById("reload").addEventListener("click", loadImages);
  document.getElementById("downloadAll").addEventListener("click", downloadSelectedImages);
  document.getElementById("selectVisible").addEventListener("click", () => {
    getVisibleImages().forEach((image) => state.selected.add(image.id));
    render();
  });
  document.getElementById("clearVisible").addEventListener("click", () => {
    getVisibleImages().forEach((image) => state.selected.delete(image.id));
    render();
  });
  document.getElementById("removeSelected").addEventListener("click", () => {
    removeImages([...state.selected]);
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local" || !changes[MARKED_IMAGES_KEY] || state.isSyncingFromStorage) {
      return;
    }

    loadImages();
  });
}

bindControls();
loadImages();
