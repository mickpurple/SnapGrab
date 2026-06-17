// context menu item
chrome.contextMenus.create({
  id: "download-with-snapgrab",
  title: "Download with SnapGrab",
  contexts: ["image"],
});

// listen for clicks on context menu item
chrome.contextMenus.onClicked.addListener(function (info, tab) {
  if (info.menuItemId === "download-with-snapgrab") {
    chrome.storage.sync.get({ 
      downloadFolder: "SnapGrabbed", 
      filePrefix: "sg" 
    }, (data) => {
      let folder = data.downloadFolder;
      let prefix = data.filePrefix;
      let fileName = prefix + ".jpg";
      let fullPath = folder + "/" + fileName;

      chrome.downloads.download(
        {
          url: info.srcUrl,
          filename: fullPath,
          saveAs: false,
        },
        function (downloadId) {
          if (chrome.runtime.lastError) {
            console.error("Download failed: ", chrome.runtime.lastError);
          } else {
            console.log("Download started with ID: " + downloadId);
          }
        }
      );
    });
  }
});