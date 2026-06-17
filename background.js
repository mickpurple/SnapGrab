const DEFAULT_SETTINGS = {
  downloadFolder: "SnapGrabbed",
  filePrefix: "sg",
};

const MARKED_IMAGES_KEY = "markedImages";

function setupContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "snapgrab-image-menu",
      title: "SnapGrab",
      contexts: ["image"],
    });

    chrome.contextMenus.create({
      id: "download-with-snapgrab",
      parentId: "snapgrab-image-menu",
      title: "Download image",
      contexts: ["image"],
    });

    chrome.contextMenus.create({
      id: "mark-with-snapgrab",
      parentId: "snapgrab-image-menu",
      title: "Add to marked list",
      contexts: ["image"],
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

function extensionFromUrl(url) {
  try {
    const pathname = new URL(url).pathname;
    const match = pathname.match(/\.([a-z0-9]{2,5})$/i);
    return match ? match[1].toLowerCase() : "jpg";
  } catch (error) {
    return "jpg";
  }
}

function buildDownloadPath(url, settings) {
  const folder = safePathPart(settings.downloadFolder, DEFAULT_SETTINGS.downloadFolder);
  const prefix = safePathPart(settings.filePrefix, DEFAULT_SETTINGS.filePrefix);
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const ext = extensionFromUrl(url);

  return `${folder}/${prefix}-${timestamp}.${ext}`;
}

function downloadImage(url) {
  chrome.storage.sync.get(DEFAULT_SETTINGS, (settings) => {
    chrome.downloads.download(
      {
        url,
        filename: buildDownloadPath(url, settings),
        saveAs: false,
      },
      () => {
        if (chrome.runtime.lastError) {
          console.error("Download failed:", chrome.runtime.lastError.message);
        }
      }
    );
  });
}

function markImage(info, tab) {
  chrome.storage.local.get({ [MARKED_IMAGES_KEY]: [] }, (data) => {
    const markedImages = data[MARKED_IMAGES_KEY];
    const existingIndex = markedImages.findIndex((image) => image.url === info.srcUrl);
    const image = {
      id: existingIndex >= 0 ? markedImages[existingIndex].id : crypto.randomUUID(),
      url: info.srcUrl,
      pageUrl: info.pageUrl || tab?.url || "",
      pageTitle: tab?.title || "",
      addedAt: new Date().toISOString(),
    };

    if (existingIndex >= 0) {
      markedImages[existingIndex] = image;
    } else {
      markedImages.unshift(image);
    }

    chrome.storage.local.set({ [MARKED_IMAGES_KEY]: markedImages });
  });
}

chrome.runtime.onInstalled.addListener(setupContextMenus);
chrome.runtime.onStartup.addListener(setupContextMenus);

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!info.srcUrl) return;

  if (info.menuItemId === "download-with-snapgrab") {
    downloadImage(info.srcUrl);
  }

  if (info.menuItemId === "mark-with-snapgrab") {
    markImage(info, tab);
  }
});
