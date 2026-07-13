import {
  DEFAULT_EDIT_OPTIONS,
  FIT_MODES,
  FORMATS,
  ROTATIONS,
} from "./constants.js";
import { compressCanvas } from "./compress.js";

export function positiveNumberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

export function boundedNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

export function normalizeEditOptions(edits = {}) {
  return {
    targetWidth: positiveNumberOrNull(edits.targetWidth),
    targetHeight: positiveNumberOrNull(edits.targetHeight),
    fitMode: FIT_MODES.includes(edits.fitMode) ? edits.fitMode : DEFAULT_EDIT_OPTIONS.fitMode,
    rotate: ROTATIONS.includes(Number(edits.rotate)) ? Number(edits.rotate) : 0,
    flipH: Boolean(edits.flipH),
    flipV: Boolean(edits.flipV),
    brightness: boundedNumber(edits.brightness, 50, 150, DEFAULT_EDIT_OPTIONS.brightness),
    contrast: boundedNumber(edits.contrast, 50, 150, DEFAULT_EDIT_OPTIONS.contrast),
    saturation: boundedNumber(edits.saturation, 0, 200, DEFAULT_EDIT_OPTIONS.saturation),
    grayscale: boundedNumber(edits.grayscale, 0, 100, DEFAULT_EDIT_OPTIONS.grayscale),
    format: FORMATS.includes(edits.format) ? edits.format : DEFAULT_EDIT_OPTIONS.format,
    quality: boundedNumber(edits.quality, 0.1, 1, DEFAULT_EDIT_OPTIONS.quality),
  };
}

/**
 * Visual transforms only (resize / rotate / flip / filters).
 * Format and quality do not count.
 */
export function hasVisualEdits(edits) {
  const normalized = normalizeEditOptions(edits);
  return (
    normalized.targetWidth !== DEFAULT_EDIT_OPTIONS.targetWidth ||
    normalized.targetHeight !== DEFAULT_EDIT_OPTIONS.targetHeight ||
    normalized.fitMode !== DEFAULT_EDIT_OPTIONS.fitMode ||
    normalized.rotate !== DEFAULT_EDIT_OPTIONS.rotate ||
    normalized.flipH !== DEFAULT_EDIT_OPTIONS.flipH ||
    normalized.flipV !== DEFAULT_EDIT_OPTIONS.flipV ||
    normalized.brightness !== DEFAULT_EDIT_OPTIONS.brightness ||
    normalized.contrast !== DEFAULT_EDIT_OPTIONS.contrast ||
    normalized.saturation !== DEFAULT_EDIT_OPTIONS.saturation ||
    normalized.grayscale !== DEFAULT_EDIT_OPTIONS.grayscale
  );
}

/**
 * Any non-default option including export settings.
 */
export function hasCustomEdits(edits) {
  const normalized = normalizeEditOptions(edits);
  return (
    hasVisualEdits(normalized) ||
    normalized.format !== DEFAULT_EDIT_OPTIONS.format ||
    normalized.quality !== DEFAULT_EDIT_OPTIONS.quality
  );
}

export function getTargetSizeForEdits(width, height, options) {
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

export function drawFittedImage(context, source, width, height, fitMode) {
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

export function drawEditedImageToCanvas(source, sourceWidth, sourceHeight, outputCanvas, options) {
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

export function renderPreviewCanvas(source, canvas, options) {
  const sourceWidth = source.naturalWidth || source.width;
  const sourceHeight = source.naturalHeight || source.height;
  const target = getTargetSizeForEdits(sourceWidth, sourceHeight, options);
  const scale = Math.min(1, 640 / Math.max(target.width, target.height));

  canvas.width = Math.max(1, Math.round(target.width * scale));
  canvas.height = Math.max(1, Math.round(target.height * scale));

  drawEditedImageToCanvas(source, sourceWidth, sourceHeight, canvas, options);
}

export function getPreviewFrameSize(dimensions, edits) {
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

export { canvasToBlob } from "./compress.js";

/**
 * Build edited image blob via canvas edits + WASM encode (+ optional TinyPNG).
 * @returns {Promise<{ blob: Blob, bytes: number, tinified: boolean, encoder: string, format: string }>}
 */
export async function createEditedImageBlob(
  image,
  options,
  fallbackImageElement = null,
  localSettings = null
) {
  let source;
  let sourceWidth;
  let sourceHeight;
  let shouldClose = false;

  try {
    const response = await fetch(image.url, { credentials: "include", mode: "cors" });
    if (!response.ok) {
      throw new Error(`Fetch failed with ${response.status}`);
    }
    const blob = await response.blob();
    source = await createImageBitmap(blob);
    sourceWidth = source.width;
    sourceHeight = source.height;
    shouldClose = true;
  } catch (fetchError) {
    if (
      fallbackImageElement &&
      fallbackImageElement.complete &&
      fallbackImageElement.naturalWidth
    ) {
      source = fallbackImageElement;
      sourceWidth = fallbackImageElement.naturalWidth;
      sourceHeight = fallbackImageElement.naturalHeight;
    } else {
      throw fetchError;
    }
  }

  try {
    const encodeOptions = normalizeEditOptions(options);
    const target = getTargetSizeForEdits(sourceWidth, sourceHeight, encodeOptions);
    const outputCanvas = document.createElement("canvas");
    outputCanvas.width = target.width;
    outputCanvas.height = target.height;
    drawEditedImageToCanvas(source, sourceWidth, sourceHeight, outputCanvas, encodeOptions);
    const compressed = await compressCanvas(
      outputCanvas,
      {
        format: encodeOptions.format,
        quality: encodeOptions.quality,
      },
      localSettings
    );
    return {
      blob: compressed.blob,
      bytes: compressed.bytes,
      tinified: compressed.tinified,
      encoder: compressed.encoder,
      format: encodeOptions.format,
    };
  } finally {
    if (shouldClose && source && typeof source.close === "function") {
      source.close();
    }
  }
}
