const DEFAULT_SETTINGS = {
  downloadFolder: "SnapGrabbed",
  filePrefix: "sg",
};

const folderInput = document.getElementById("folder");
const prefixInput = document.getElementById("prefix");
const statusText = document.getElementById("status");

chrome.storage.sync.get(DEFAULT_SETTINGS, (data) => {
  folderInput.value = data.downloadFolder;
  prefixInput.value = data.filePrefix;
});

document.getElementById("save").addEventListener("click", () => {
  const folder = folderInput.value.trim() || DEFAULT_SETTINGS.downloadFolder;
  const prefix = prefixInput.value.trim() || DEFAULT_SETTINGS.filePrefix;

  chrome.storage.sync.set({ downloadFolder: folder, filePrefix: prefix }, () => {
    statusText.textContent = "Settings saved.";
  });
});

document.getElementById("openGallery").addEventListener("click", () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("gallery.html") });
});
