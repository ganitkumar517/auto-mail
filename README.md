# Auto Mail — Chrome Extension

AI-powered job application email assistant built with Chrome Manifest V3, Gemini AI (`v1beta` REST API), and the Gmail API.

## Project Structure

- `manifest.json` — Extension manifest (MV3)
- `config.js` — Default Gemini API key & model (`AJA_CONFIG`)
- `background/service-worker.js` — Area capture & tab screenshot cropping
- `background/gemini.js` — Gemini REST client with automatic model fallback
- `content/content.js` & `content/content.css` — Drag-to-mark screen area overlay
- `popup/popup.html`, `popup/popup.css`, `popup/popup.js` — Extension sidebar drawer UI (`side_panel`)
- `lib/` — `aja.js`, `storage.js`, `resume-parser.js`, `gmail.js`
- `icons/` — `icon16.png`, `icon32.png`, `icon48.png`, `icon128.png`
- `dist/` — Clean build copy of the extension
- `auto-mail.zip` — Upload-ready extension package

## Load & Upload in Chrome

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select either the project root (`/Users/ganitkumar/Documents/ganit/auto-mail`) or `dist/`.
3. For Chrome Web Store upload, upload `auto-mail.zip`.

## Configure Gmail API (OAuth2)

This extension uses a Chrome Extension OAuth 2.0 Client ID via `chrome.identity.getAuthToken` configured in `manifest.json` (`oauth2.client_id`):

1. In [Google Cloud Console](https://console.cloud.google.com/), enable **Gmail API**.
2. Configure the **OAuth consent screen**.
3. Create an **OAuth 2.0 Client ID** of type **Chrome extension** using your Extension ID from `chrome://extensions`.
4. Set that Client ID under `oauth2.client_id` in `manifest.json` and rebuild with `./build.sh`.

## Rebuild Package

```bash
./build.sh
```
