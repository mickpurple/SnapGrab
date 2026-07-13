import { DEFAULT_SETTINGS } from "./shared/constants.js";
import { getMarkedImages, getSettings, saveSettings } from "./shared/storage.js";

const folderInput = document.getElementById("folder");
const statusText = document.getElementById("status");
const countLabel = document.getElementById("countLabel");
const countPill = document.getElementById("countPill");

function setStatus(message, type = "success") {
  statusText.textContent = message;
  statusText.className = `status ${type}`;
}

async function loadSettings() {
  const settings = await getSettings();
  folderInput.value = settings.downloadFolder;
}

async function loadMarkedSummary() {
  const images = await getMarkedImages();
  const count = images.length;
  countLabel.textContent = String(count);
  countPill.textContent = String(Math.min(count, 999));
}

document.getElementById("save").addEventListener("click", async () => {
  try {
    await saveSettings({
      downloadFolder: folderInput.value.trim() || DEFAULT_SETTINGS.downloadFolder,
    });
    const settings = await getSettings();
    folderInput.value = settings.downloadFolder;
    setStatus("Settings saved.", "success");
  } catch (error) {
    setStatus(error.message || "Could not save settings.", "error");
  }
});

document.getElementById("openGallery").addEventListener("click", () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("gallery.html") });
});

document.getElementById("openOptions").addEventListener("click", () => {
  if (chrome.runtime.openOptionsPage) {
    chrome.runtime.openOptionsPage();
  } else {
    chrome.tabs.create({ url: chrome.runtime.getURL("options.html") });
  }
});

loadSettings();
loadMarkedSummary();

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes.markedImages) {
    loadMarkedSummary();
  }
  if (areaName === "sync") {
    loadSettings();
  }
});
