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

## Configure Gmail API (OAuth2) — Shareable Setup

No personal Google OAuth Client ID is hardcoded in `manifest.json`. When anyone opens **Auto Mail** for the first time, it prompts them to enter their own **Google OAuth 2.0 Client ID** (and optionally customize the pre-filled default Gemini API key and model):

1. In [Google Cloud Console](https://console.cloud.google.com/), enable **Gmail API**.
2. Configure the **OAuth consent screen** (add your Google account as a Test User).
3. Create an **OAuth 2.0 Client ID** of type **Web application**, add the **Redirect URI** shown inside the extension's setup screen (`https://<extension-id>.chromiumapp.org/`) to **Authorized redirect URIs**, and paste the Client ID into the extension setup form (or **Settings** anytime).

## Rebuild Package

```bash
./build.sh
```
