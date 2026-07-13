/**
 * Local image encode with jSquash WASM codecs (MozJPEG, libwebp, OxiPNG).
 * Falls back to canvas.toBlob if WASM fails to load.
 * Optional TinyPNG post-process via shared/tinify.js.
 */

import { maybeTinify } from "./tinify.js";

let jpegInitPromise = null;
let webpInitPromise = null;
let pngInitPromise = null;
let oxipngInitPromise = null;

function qualityPercent(quality) {
  const q = Number(quality);
  if (!Number.isFinite(q)) return 80;
  return Math.round(Math.min(1, Math.max(0.1, q)) * 100);
}

/**
 * Human-readable byte size (e.g. 118 KB).
 */
export function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return "—";
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) {
    const kb = n / 1024;
    return kb < 10 ? `${kb.toFixed(1)} KB` : `${Math.round(kb)} KB`;
  }
  const mb = n / (1024 * 1024);
  return mb < 10 ? `${mb.toFixed(2)} MB` : `${Math.round(mb)} MB`;
}

export function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not create image file."));
      },
      type,
      quality
    );
  });
}

function canvasToImageData(canvas) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Could not read canvas pixels.");
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

async function ensureJpeg() {
  if (!jpegInitPromise) {
    jpegInitPromise = (async () => {
      const { init } = await import("../vendor/@jsquash/jpeg/encode.js");
      await init();
    })();
  }
  await jpegInitPromise;
}

async function ensureWebp() {
  if (!webpInitPromise) {
    webpInitPromise = (async () => {
      const { init } = await import("../vendor/@jsquash/webp/encode.js");
      await init();
    })();
  }
  await webpInitPromise;
}

async function ensurePng() {
  if (!pngInitPromise) {
    pngInitPromise = (async () => {
      const { init } = await import("../vendor/@jsquash/png/encode.js");
      await init();
    })();
  }
  await pngInitPromise;
}

async function ensureOxipng() {
  if (!oxipngInitPromise) {
    oxipngInitPromise = (async () => {
      const { init } = await import("../vendor/@jsquash/oxipng/optimise.js");
      await init();
    })();
  }
  await oxipngInitPromise;
}

async function encodeJpegWasm(imageData, quality) {
  await ensureJpeg();
  const encode = (await import("../vendor/@jsquash/jpeg/encode.js")).default;
  const buffer = await encode(imageData, {
    quality: qualityPercent(quality),
    progressive: true,
    optimize_coding: true,
  });
  return new Blob([buffer], { type: "image/jpeg" });
}

async function encodeWebpWasm(imageData, quality) {
  await ensureWebp();
  const encode = (await import("../vendor/@jsquash/webp/encode.js")).default;
  const buffer = await encode(imageData, {
    quality: qualityPercent(quality),
    method: 4,
  });
  return new Blob([buffer], { type: "image/webp" });
}

async function encodePngWasm(imageData) {
  // Prefer OxiPNG optimise_raw (accepts ImageData). Fall back to @jsquash/png.
  try {
    await ensureOxipng();
    const optimise = (await import("../vendor/@jsquash/oxipng/optimise.js")).default;
    const optimised = await optimise(imageData, {
      level: 2,
      interlace: false,
      optimiseAlpha: true,
    });
    return new Blob([optimised], { type: "image/png" });
  } catch (oxipngError) {
    console.warn("OxiPNG failed; falling back to PNG encoder.", oxipngError);
    await ensurePng();
    const encodePng = (await import("../vendor/@jsquash/png/encode.js")).default;
    const pngBuffer = await encodePng(imageData);
    return new Blob([pngBuffer], { type: "image/png" });
  }
}

/**
 * Encode canvas pixels with WASM codecs. Falls back to canvas.toBlob on failure.
 * @returns {Promise<{ blob: Blob, encoder: 'wasm' | 'canvas' }>}
 */
export async function encodeCanvas(canvas, { format, quality }) {
  const mime = format || "image/webp";

  try {
    const imageData = canvasToImageData(canvas);
    if (mime === "image/jpeg") {
      return { blob: await encodeJpegWasm(imageData, quality), encoder: "wasm" };
    }
    if (mime === "image/png") {
      return { blob: await encodePngWasm(imageData), encoder: "wasm" };
    }
    if (mime === "image/webp") {
      return { blob: await encodeWebpWasm(imageData, quality), encoder: "wasm" };
    }
  } catch (error) {
    console.warn("WASM encode failed; falling back to canvas.", error);
  }

  const blob = await canvasToBlob(canvas, mime, quality);
  return { blob, encoder: "canvas" };
}

/**
 * Local WASM encode, then optional TinyPNG when configured.
 * @returns {Promise<{ blob: Blob, bytes: number, tinified: boolean, encoder: string }>}
 */
export async function compressCanvas(canvas, encodeOptions, localSettings = null) {
  const encoded = await encodeCanvas(canvas, encodeOptions);
  const result = await maybeTinify(encoded.blob, localSettings);
  return {
    blob: result.blob,
    bytes: result.blob.size,
    tinified: result.tinified,
    encoder: encoded.encoder,
  };
}
