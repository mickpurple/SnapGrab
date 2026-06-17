// load current settings
chrome.storage.sync.get(
  {
    downloadFolder: "SnapGrabbed",
    filePrefix: "sg_",
  },
  (data) => {
    document.getElementById("folder").value = data.downloadFolder;
    document.getElementById("prefix").value = data.filePrefix;
  }
);

// save settings
document.getElementById("save").addEventListener("click", () => {
  let folder = document.getElementById("folder").value;
  let prefix = document.getElementById("prefix").value;

  chrome.storage.sync.set({ downloadFolder: folder, filePrefix: prefix }, () => {
    console.log("settings saved.");
  });
});
