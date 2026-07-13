import { DEFAULT_SETTINGS } from "./shared/constants.js";
import {
  getLocalSettings,
  getSettings,
  saveLocalSettings,
  saveSettings,
} from "./shared/storage.js";

const folderInput = document.getElementById("folder");
const tinypngEnabledInput = document.getElementById("tinypngEnabled");
const tinypngApiKeyInput = document.getElementById("tinypngApiKey");
const statusText = document.getElementById("status");

function setStatus(message, type = "success") {
  statusText.textContent = message;
  statusText.className = `status ${type}`;
}

function syncTinypngUi() {
  const enabled = Boolean(tinypngEnabledInput?.checked);
  if (tinypngApiKeyInput) {
    tinypngApiKeyInput.disabled = !enabled;
  }
}

async function loadSettings() {
  const [settings, local] = await Promise.all([getSettings(), getLocalSettings()]);
  folderInput.value = settings.downloadFolder;
  if (tinypngEnabledInput) tinypngEnabledInput.checked = local.tinypngEnabled;
  if (tinypngApiKeyInput) tinypngApiKeyInput.value = local.tinypngApiKey || "";
  syncTinypngUi();
}

document.getElementById("save").addEventListener("click", async () => {
  try {
    const enabled = Boolean(tinypngEnabledInput?.checked);
    const apiKey = (tinypngApiKeyInput?.value || "").trim();

    if (enabled && !apiKey) {
      setStatus("Add a TinyPNG API key, or turn TinyPNG off.", "error");
      tinypngApiKeyInput?.focus();
      return;
    }

    const [settings] = await Promise.all([
      saveSettings({
        downloadFolder: folderInput.value.trim() || DEFAULT_SETTINGS.downloadFolder,
      }),
      saveLocalSettings({
        tinypngEnabled: enabled,
        tinypngApiKey: apiKey,
      }),
    ]);

    folderInput.value = settings.downloadFolder;
    setStatus(
      enabled ? "Settings saved. TinyPNG will run after local encode." : "Settings saved.",
      "success"
    );
  } catch (error) {
    setStatus(error.message || "Could not save settings.", "error");
  }
});

document.getElementById("openGallery").addEventListener("click", () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("gallery.html") });
});

tinypngEnabledInput?.addEventListener("change", syncTinypngUi);

loadSettings();
