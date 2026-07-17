/**
 * Open the marked-images gallery, focusing an existing tab when possible.
 * @returns {Promise<chrome.tabs.Tab>}
 */
export async function openGalleryTab() {
  const url = chrome.runtime.getURL("gallery.html");
  const existing = await chrome.tabs.query({ url });

  if (existing.length > 0) {
    const tab = existing[0];
    await chrome.tabs.update(tab.id, { active: true });
    if (tab.windowId != null) {
      try {
        await chrome.windows.update(tab.windowId, { focused: true });
      } catch {
        // Window focus can fail in some contexts; tab activation is enough.
      }
    }
    return tab;
  }

  return chrome.tabs.create({ url });
}
