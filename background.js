import {
  getMarkedImages,
  markImageRecord,
  refreshBadgeFromStorage,
  updateBadgeCount,
} from "./shared/storage.js";
import { openGalleryTab } from "./shared/tabs.js";

const MENU_ID = "snapgrab-mark-image";

function setupContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "Add to SnapGrab",
      contexts: ["image"],
    });
  });
}

async function handleMark(info, tab) {
  if (!info.srcUrl) return;

  try {
    const result = await markImageRecord({
      url: info.srcUrl,
      pageUrl: info.pageUrl || tab?.url || "",
      pageTitle: tab?.title || "",
    });

    await updateBadgeCount(result.count);

    const title = result.isNew ? "Added to SnapGrab" : "Already in SnapGrab (updated)";
    const message = result.isNew
      ? `${result.count} image${result.count === 1 ? "" : "s"} marked`
      : "Edits were kept. Moved to top of the list.";

    try {
      await chrome.notifications.create(`snapgrab-mark-${Date.now()}`, {
        type: "basic",
        iconUrl: chrome.runtime.getURL("images/icon-128.png"),
        title,
        message,
        silent: true,
      });
    } catch {
      // notifications may be blocked by the OS, badge still updates
    }
  } catch (error) {
    console.error("Failed to mark image:", error);
    try {
      await chrome.notifications.create(`snapgrab-mark-error-${Date.now()}`, {
        type: "basic",
        iconUrl: chrome.runtime.getURL("images/icon-128.png"),
        title: "Could not mark image",
        message: error?.message || "Something went wrong. Try again.",
        silent: false,
      });
    } catch {
      // ignore
    }
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  setupContextMenus();
  await refreshBadgeFromStorage();
});

chrome.runtime.onStartup.addListener(async () => {
  setupContextMenus();
  await refreshBadgeFromStorage();
});

// Ensure menus exist if the service worker wakes without install/startup.
setupContextMenus();
refreshBadgeFromStorage();

// Toolbar icon opens the gallery window
chrome.action.onClicked.addListener(() => {
  openGalleryTab().catch((error) => {
    console.error("Failed to open gallery:", error);
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_ID) {
    handleMark(info, tab);
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes.markedImages) {
    const next = changes.markedImages.newValue;
    const count = Array.isArray(next) ? next.length : 0;
    updateBadgeCount(count);
  }
});

// Keep badge accurate if something else mutates storage.
getMarkedImages().then((images) => updateBadgeCount(images.length));
