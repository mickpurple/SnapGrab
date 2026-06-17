// Load the current folder setting on popup open
chrome.storage.sync.get({ downloadFolder: "SnapGrabbed", filePrefix: "sg" }, (data) => {
    document.getElementById("folder").value = data.downloadFolder;
    document.getElementById("prefix").value = data.filePrefix;
  });
  
  // Save the new folder setting when the user clicks the button
  document.getElementById("save").addEventListener("click", () => {
    let folder = document.getElementById("folder").value;
    let prefix = document.getElementById("prefix").value;
    chrome.storage.sync.set({ downloadFolder: folder, filePrefix: prefix }, () => {});
  });
  