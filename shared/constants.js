export const DEFAULT_SETTINGS = {
  downloadFolder: "SnapGrabbed",
};

/** Device-local settings (API keys). Not synced across browsers. */
export const DEFAULT_LOCAL_SETTINGS = {
  tinypngEnabled: false,
  tinypngApiKey: "",
};

export const MARKED_IMAGES_KEY = "markedImages";
export const MAX_MARKED_IMAGES = 500;

export const DEFAULT_EDIT_OPTIONS = {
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
  format: "image/webp",
  quality: 0.8,
};

export const FIT_MODES = ["contain", "cover", "stretch"];
export const ROTATIONS = [0, 90, 180, 270];
export const FORMATS = ["image/jpeg", "image/png", "image/webp"];
