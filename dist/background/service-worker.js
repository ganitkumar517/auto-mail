'use strict';

const PENDING_CAPTURE_KEY = 'autoMailPendingCapture';

function setupSidePanel() {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: true })
      .catch((err) => console.warn('[Background] setPanelBehavior error:', err));
  }
}

chrome.runtime.onInstalled.addListener(() => {
  setupSidePanel();
});

chrome.runtime.onStartup.addListener(() => {
  setupSidePanel();
});

setupSidePanel();

function isRestrictedUrl(url) {
  if (!url) return true;
  return (
    url.startsWith('chrome://') ||
    url.startsWith('chrome-extension://') ||
    url.startsWith('edge://') ||
    url.startsWith('about:') ||
    url.startsWith('view-source:') ||
    url.startsWith('https://chromewebstore.google.com') ||
    url.startsWith('https://chrome.google.com/webstore')
  );
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, chunk);
  }
  return btoa(binary);
}

async function cropVisibleTab(windowId, rect) {
  const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);

  const dpr = Number(rect.devicePixelRatio) || 1;
  const sx = Math.max(0, Math.min(bitmap.width - 1, Math.round(rect.x * dpr)));
  const sy = Math.max(0, Math.min(bitmap.height - 1, Math.round(rect.y * dpr)));
  const sw = Math.max(1, Math.min(bitmap.width - sx, Math.round(rect.width * dpr)));
  const sh = Math.max(1, Math.min(bitmap.height - sy, Math.round(rect.height * dpr)));

  const canvas = new OffscreenCanvas(sw, sh);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, sw, sh);
  bitmap.close();

  const croppedBlob = await canvas.convertToBlob({ type: 'image/png' });
  const buffer = await croppedBlob.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);

  return {
    dataUrl: `data:image/png;base64,${base64}`,
    base64,
    mimeType: 'image/png',
    width: sw,
    height: sh,
    capturedAt: Date.now(),
  };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) return false;

  if (message.type === 'START_AREA_CAPTURE') {
    (async () => {
      try {
        const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        const tab = tabs[0];
        if (!tab || !tab.id) {
          sendResponse({ ok: false, error: 'No active browser tab found.' });
          return;
        }
        if (isRestrictedUrl(tab.url)) {
          sendResponse({
            ok: false,
            error: 'Cannot capture restricted browser pages. Open a normal webpage first.',
          });
          return;
        }

        await chrome.scripting.insertCSS({
          target: { tabId: tab.id },
          files: ['content/content.css'],
        });
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['content/content.js'],
        });

        sendResponse({ ok: true, tabId: tab.id });
      } catch (error) {
        sendResponse({
          ok: false,
          error: error?.message || 'Failed to start area selection on this tab.',
        });
      }
    })();
    return true;
  }

  if (message.type === 'AREA_SELECTED') {
    (async () => {
      try {
        const windowId = sender.tab?.windowId;
        const capture = await cropVisibleTab(windowId, message.rect);
        await chrome.storage.local.set({ [PENDING_CAPTURE_KEY]: capture });
        chrome.runtime.sendMessage({ type: 'CAPTURE_COMPLETE', capture }).catch(() => {});
        sendResponse({ ok: true });
      } catch (error) {
        chrome.runtime
          .sendMessage({
            type: 'CAPTURE_ERROR',
            error: error?.message || 'Failed to capture the selected area.',
          })
          .catch(() => {});
        sendResponse({ ok: false, error: error?.message || 'Capture failed.' });
      }
    })();
    return true;
  }

  if (message.type === 'AREA_CANCELLED') {
    chrome.runtime.sendMessage({ type: 'CAPTURE_CANCELLED' }).catch(() => {});
    sendResponse({ ok: true });
    return false;
  }

  return false;
});
