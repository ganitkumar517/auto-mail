'use strict';

(function () {
  const KEYS = {
    RESUME: 'autoMailResume',
    SETTINGS: 'autoMailSettings',
    PENDING_CAPTURE: 'autoMailPendingCapture',
    SENDER_INFO: 'autoMailSenderInfo',
    WEB_AUTH_TOKEN: 'autoMailWebAuthToken',
  };

  function getArea(key) {
    return new Promise((resolve, reject) => {
      chrome.storage.local.get([key], (result) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve(result[key] ?? null);
      });
    });
  }

  function setArea(key, value) {
    return new Promise((resolve, reject) => {
      chrome.storage.local.set({ [key]: value }, () => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve();
      });
    });
  }

  function removeArea(key) {
    return new Promise((resolve, reject) => {
      chrome.storage.local.remove([key], () => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve();
      });
    });
  }

  async function getResume() {
    return getArea(KEYS.RESUME);
  }

  async function saveResume(resume) {
    await setArea(KEYS.RESUME, resume);
  }

  async function clearResume() {
    await removeArea(KEYS.RESUME);
  }

  async function getSettings() {
    const saved = (await getArea(KEYS.SETTINGS)) || {};
    const defaults = globalThis.AJA_CONFIG || {};
    const apiKey = saved.apiKey ? saved.apiKey : (defaults.apiKey ?? '');
    const model = saved.model ? saved.model : (defaults.model ?? 'gemini-3-flash');
    const oauthClientId = String(saved.oauthClientId ?? '').trim();
    return {
      apiKey,
      model,
      oauthClientId,
      setupDone: Boolean(saved.setupDone && oauthClientId),
    };
  }

  async function saveSettings(settings) {
    const current = await getSettings();
    const defaults = globalThis.AJA_CONFIG || {};
    const rawApiKey = settings.apiKey !== undefined ? String(settings.apiKey).trim() : current.apiKey;
    const rawModel = settings.model !== undefined ? String(settings.model).trim() : current.model;
    const rawClientId =
      settings.oauthClientId !== undefined ? String(settings.oauthClientId).trim() : current.oauthClientId;

    const merged = {
      apiKey: rawApiKey || defaults.apiKey || '',
      model: rawModel || defaults.model || 'gemini-3-flash',
      oauthClientId: rawClientId,
      setupDone: Boolean(rawClientId),
    };
    await setArea(KEYS.SETTINGS, merged);
    return merged;
  }

  async function getPendingCapture() {
    return getArea(KEYS.PENDING_CAPTURE);
  }

  async function setPendingCapture(capture) {
    await setArea(KEYS.PENDING_CAPTURE, capture);
  }

  async function clearPendingCapture() {
    await removeArea(KEYS.PENDING_CAPTURE);
  }

  async function getSenderInfo() {
    return getArea(KEYS.SENDER_INFO);
  }

  async function setSenderInfo(info) {
    if (!info) {
      await removeArea(KEYS.SENDER_INFO);
      return;
    }
    await setArea(KEYS.SENDER_INFO, info);
  }

  async function getWebAuthToken() {
    const tokenObj = await getArea(KEYS.WEB_AUTH_TOKEN);
    if (!tokenObj || !tokenObj.accessToken) return null;
    if (tokenObj.expiresAt && Date.now() >= tokenObj.expiresAt - 60000) {
      await removeArea(KEYS.WEB_AUTH_TOKEN);
      return null;
    }
    return tokenObj.accessToken;
  }

  async function setWebAuthToken(accessToken, expiresInSec) {
    if (!accessToken) {
      await removeArea(KEYS.WEB_AUTH_TOKEN);
      return;
    }
    const expiresAt = expiresInSec ? Date.now() + Number(expiresInSec) * 1000 : Date.now() + 3300 * 1000;
    await setArea(KEYS.WEB_AUTH_TOKEN, { accessToken, expiresAt });
  }

  globalThis.AutoMailStorage = {
    KEYS,
    getResume,
    saveResume,
    clearResume,
    getSettings,
    saveSettings,
    getPendingCapture,
    setPendingCapture,
    clearPendingCapture,
    getSenderInfo,
    setSenderInfo,
    getWebAuthToken,
    setWebAuthToken,
  };
})();
