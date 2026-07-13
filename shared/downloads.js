/**
 * Download a file and wait until Chrome finishes (or fails), then run cleanup.
 */
export function downloadFile(options) {
  return new Promise((resolve, reject) => {
    chrome.downloads.download(options, (downloadId) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(downloadId);
    });
  });
}

export function waitForDownload(downloadId, { timeoutMs = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      chrome.downloads.onChanged.removeListener(onChanged);
      clearTimeout(timer);
    };

    const finish = (result) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const fail = (error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };

    const onChanged = (delta) => {
      if (delta.id !== downloadId) return;

      if (delta.state?.current === "complete") {
        finish({ id: downloadId, state: "complete" });
      } else if (delta.state?.current === "interrupted") {
        fail(new Error(delta.error?.current || "Download interrupted"));
      }
    };

    const timer = setTimeout(() => {
      finish({ id: downloadId, state: "timeout" });
    }, timeoutMs);

    chrome.downloads.onChanged.addListener(onChanged);

    chrome.downloads.search({ id: downloadId }, (results) => {
      const item = results?.[0];
      if (!item) return;
      if (item.state === "complete") finish({ id: downloadId, state: "complete" });
      if (item.state === "interrupted") fail(new Error(item.error || "Download interrupted"));
    });
  });
}

export async function downloadAndWait(options) {
  const downloadId = await downloadFile(options);
  try {
    await waitForDownload(downloadId);
  } catch {
    // Still return the id; caller may continue.
  }
  return downloadId;
}

/**
 * Download an object URL and revoke it after the download settles.
 */
export async function downloadBlobUrl(objectUrl, filename) {
  try {
    await downloadAndWait({ url: objectUrl, filename, saveAs: false });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
