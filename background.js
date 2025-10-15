const FILENAME_PREFIX = "xshot";

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "xshot-capture") {
    return;
  }

  if (typeof sender.tab?.id !== "number" || typeof sender.tab.windowId !== "number") {
    sendResponse({ ok: false, error: "Missing tab context" });
    return true;
  }

  handleCaptureRequest(message, sender.tab.id, sender.tab.windowId)
    .then((payload) => sendResponse({ ok: true, ...payload }))
    .catch((error) => {
      console.error("XShot background capture failed", error);
      sendResponse({ ok: false, error: error.message || "Capture failed" });
    });

  return true;
});

async function handleCaptureRequest(message, tabId, windowId) {
  const { rect, devicePixelRatio } = message;
  if (!rect || !devicePixelRatio) {
    throw new Error("Invalid capture payload");
  }

  const captureDataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
  if (!captureDataUrl) {
    throw new Error("Unable to capture tab");
  }

  const baseBlob = await (await fetch(captureDataUrl)).blob();
  const bitmap = await createImageBitmap(baseBlob);

  const cropX = Math.max(0, Math.round(rect.x * devicePixelRatio));
  const cropY = Math.max(0, Math.round(rect.y * devicePixelRatio));
  const cropWidth = Math.min(bitmap.width - cropX, Math.round(rect.width * devicePixelRatio));
  const cropHeight = Math.min(bitmap.height - cropY, Math.round(rect.height * devicePixelRatio));

  if (cropWidth <= 0 || cropHeight <= 0) {
    throw new Error("Invalid crop dimensions");
  }

  const canvas = new OffscreenCanvas(cropWidth, cropHeight);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, cropX, cropY, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight);
  const croppedBlob = await canvas.convertToBlob({ type: "image/png" });

  const croppedDataUrl = await blobToDataUrl(croppedBlob);
  const filename = buildFileName();

  await chrome.downloads.download({
    url: croppedDataUrl,
    filename,
    conflictAction: "uniquify",
    saveAs: false
  });

  return { dataUrl: croppedDataUrl, filename };
}

function buildFileName() {
  const now = new Date();
  const timestamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
    "-",
    String(now.getHours()).padStart(2, "0"),
    String(now.getMinutes()).padStart(2, "0"),
    String(now.getSeconds()).padStart(2, "0"),
    "-",
    String(now.getMilliseconds()).padStart(3, "0")
  ].join("");
  return `${FILENAME_PREFIX}-${timestamp}.png`;
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result === "string") {
        resolve(result);
      } else {
        reject(new Error("Failed to encode blob"));
      }
    };
    reader.onerror = () => reject(reader.error || new Error("Read error"));
    reader.readAsDataURL(blob);
  });
}
