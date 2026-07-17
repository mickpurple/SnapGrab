export const state = {
  images: [],
  selected: new Set(),
  dimensions: new Map(),
  loadErrors: new Set(),
  activeImageId: null,
  syncingControls: false,
  saveTimer: null,
  settingsSaveTimer: null,
  isSyncingFromStorage: false,
  /** When true, next storage change from our own write is ignored for full reload selection reset */
  suppressStorageReload: false,
  sortBy: "newest",
  cardElements: new Map(),
  searchDebounce: null,
  statusClearTimer: null,
  downloadCancelled: false,
  isDownloading: false,
};
